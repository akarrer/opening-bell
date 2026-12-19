import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

/** Separate keys for separate jobs, all derived from DATA_KEY. */
export interface Keys { encryption: Buffer; index: Buffer }

const holder = globalThis as typeof globalThis & { __openingBellKeys?: Keys };
export const setKeys = (keys: Keys) => { holder.__openingBellKeys = keys; };
function keys(): Keys {
  if (!holder.__openingBellKeys) throw new Error("Encryption keys are not loaded");
  return holder.__openingBellKeys;
}

export function deriveKeys(master: Buffer): Keys {
  const derive = (info: string) => Buffer.from(crypto.hkdfSync("sha256", master, "opening-bell", info, 32));
  return { encryption: derive("encryption-v1"), index: derive("blind-index-v1") };
}

function parseMaster(text: string): Buffer {
  const value = text.trim();
  const key = /^[0-9a-f]{64}$/i.test(value) ? Buffer.from(value, "hex") : Buffer.from(value, "base64");
  if (key.length !== 32) throw new Error("DATA_KEY must be 32 random bytes, written as base64 or hex. See .env.example.");
  return key;
}

export function loadKeys(opts: { production: boolean; ensureDataDir: () => string }): Keys {
  if (process.env.DATA_KEY) return deriveKeys(parseMaster(process.env.DATA_KEY));
  if (opts.production) throw new Error("DATA_KEY is required in production. See .env.example.");
  const file = path.join(opts.ensureDataDir(), "data-key");
  if (!fs.existsSync(file)) {
    try {
      fs.writeFileSync(file, crypto.randomBytes(32).toString("base64"), { mode: 0o600, flag: "wx" });
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== "EEXIST") throw e;
    }
  }
  return deriveKeys(parseMaster(fs.readFileSync(file, "utf8")));
}

/** AES-256-GCM. `context` ties the text to its row, so ciphertext can't be copied to another. */
export function encrypt(text: string, context: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", keys().encryption, iv);
  cipher.setAAD(Buffer.from(context));
  const body = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);
  return ["v1", iv.toString("base64url"), cipher.getAuthTag().toString("base64url"), body.toString("base64url")].join(".");
}

export function decrypt(sealed: string, context: string): string {
  const [version, iv, tag, body] = sealed.split(".");
  if (version !== "v1") throw new Error("Unknown ciphertext version");
  const decipher = crypto.createDecipheriv("aes-256-gcm", keys().encryption, Buffer.from(iv, "base64url"), { authTagLength: 16 });
  decipher.setAAD(Buffer.from(context));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(body, "base64url")), decipher.final()]).toString("utf8");
}

/** Keyed hash for finding a value without storing it. */
export const blindIndex = (purpose: string, value: string) =>
  crypto.createHmac("sha256", keys().index).update(`${purpose}\0${value}`).digest("base64url");

export const randomToken = () => crypto.randomBytes(32).toString("base64url");
export const hashToken = (token: string) => crypto.createHash("sha256").update(token).digest("base64url");

const SCRYPT = { N: 16384, r: 8, p: 1 };
const scrypt = (secret: string, salt: Buffer, o: typeof SCRYPT) =>
  new Promise<Buffer>((resolve, reject) =>
    crypto.scrypt(secret, salt, 32, o, (e, key) => (e ? reject(e) : resolve(key))));

export async function hashSecret(secret: string): Promise<string> {
  const salt = crypto.randomBytes(16);
  const key = await scrypt(secret.normalize("NFKC"), salt, SCRYPT);
  return ["scrypt", SCRYPT.N, SCRYPT.r, SCRYPT.p, salt.toString("base64url"), key.toString("base64url")].join("$");
}

let decoy: Promise<string> | undefined;
/** With no stored hash it still does the work, so timing doesn't reveal whether an account exists. */
export async function verifySecret(secret: string, stored: string | null): Promise<boolean> {
  const target = stored ?? (await (decoy ??= hashSecret(randomToken())));
  const [, N, r, p, salt, key] = target.split("$");
  const expected = Buffer.from(key, "base64url");
  const actual = await scrypt(secret.normalize("NFKC"), Buffer.from(salt, "base64url"), { N: Number(N), r: Number(r), p: Number(p) });
  return crypto.timingSafeEqual(actual, expected) && stored !== null;
}

export function safeEqual(a: string, b: string): boolean {
  const hash = (s: string) => crypto.createHash("sha256").update(s).digest();
  return crypto.timingSafeEqual(hash(a), hash(b));
}
