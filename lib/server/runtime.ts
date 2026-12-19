import fs from "node:fs";
import path from "node:path";
import { openDatabase, type Db } from "./db";
import { migrate } from "./db/migrations";
import { loadKeys, setKeys, type Keys } from "./crypto";
import { MarketService } from "./market/service";
import { YahooProvider } from "./market/yahoo";

export interface Runtime { db: Db; market: MarketService; now: () => number }

/** Lives on globalThis so dev hot reloads and separate route bundles share one database. */
const store = globalThis as typeof globalThis & { __openingBell?: Promise<Runtime> };

export const isProduction = () => process.env.NODE_ENV === "production";
export const dataDir = () => path.resolve(/* turbopackIgnore: true */ process.env.DATA_DIR || ".data");

/** Creates the data folder with its own .gitignore, so keys and records are never committed. */
export function ensureDataDir(): string {
  const dir = dataDir();
  fs.mkdirSync(dir, { recursive: true });
  const ignore = path.join(dir, ".gitignore");
  if (!fs.existsSync(ignore)) fs.writeFileSync(ignore, "*\n");
  return dir;
}

async function start(): Promise<Runtime> {
  setKeys(loadKeys({ production: isProduction(), ensureDataDir }));
  const db = await openDatabase(process.env.DATABASE_URL, () => path.join(ensureDataDir(), "db"));
  await migrate(db);
  const now = () => Date.now();
  return { db, now, market: new MarketService(new YahooProvider(), db, now) };
}

export function runtime(): Promise<Runtime> {
  if (!store.__openingBell) {
    const starting = start();
    store.__openingBell = starting;
    starting.catch(() => { if (store.__openingBell === starting) store.__openingBell = undefined; });
  }
  return store.__openingBell;
}

/** Swap in a test or script runtime. */
export function setRuntime(value: Runtime, keys?: Keys) {
  if (keys) setKeys(keys);
  store.__openingBell = Promise.resolve(value);
}
