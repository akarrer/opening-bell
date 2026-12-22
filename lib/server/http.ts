import { z } from "zod";
import { blindIndex } from "./crypto";
import { AppError, badInput, notFound } from "./errors";
import { countAttempt, type Limit } from "./rate-limit";
import { runtime } from "./runtime";

interface Call<P> { req: Request; url: URL; params: P }
type Handler<P> = (call: Call<P>) => Promise<unknown>;

export const json = (data: unknown, init?: ResponseInit) =>
  Response.json(data, { ...init, headers: { "Cache-Control": "no-store", ...init?.headers } });

/**
 * Wraps a route: checks where the request came from, turns errors into the shared ApiError
 * shape, and never logs bodies, names or messages that could hold them.
 */
export function route<P = Record<string, never>>(handler: Handler<P>) {
  return async (req: Request, context: { params: Promise<P> }): Promise<Response> => {
    try {
      if (req.method !== "GET" && req.method !== "HEAD") requireSameOrigin(req);
      await runtime(); // loads keys and the database before any handler needs them
      const result = await handler({ req, url: new URL(req.url), params: await context.params });
      if (result instanceof Response) return result;
      return result === undefined ? new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } }) : json(result);
    } catch (e) {
      if (e instanceof AppError) {
        return json({ error: { code: e.code, message: e.message, ...(e.field ? { field: e.field } : {}) } }, { status: e.status });
      }
      logUnexpected(req, e);
      return json({ error: { code: "server_error", message: "Something went wrong on our side. Try again in a moment." } }, { status: 500 });
    }
  };
}

/** Error text can quote data (a duplicate name, say), so only setup problems print their message. */
function logUnexpected(req: Request, e: unknown) {
  const error = e as Error & { code?: string };
  const where = new URL(req.url).pathname.replace(/[0-9a-f-]{36}/g, ":id").replace(/^\/api\/join\/.*/, "/api/join/:code");
  const frames = (error?.stack ?? "").split("\n").filter((line) => /^\s+at /.test(line)).slice(0, 6).join("\n");
  const setup = /DATA_KEY|DATA_DIR/.test(error?.message ?? "") ? error.message : "";
  console.error(`[api] ${req.method} ${where} failed: ${error?.name ?? "unknown"} ${error?.code ?? ""} ${setup}\n${frames}`);
}

/** Blocks other websites from acting as a signed-in user (CSRF). */
function requireSameOrigin(req: Request) {
  const origin = req.headers.get("origin");
  const allowed = process.env.APP_ORIGIN
    ? [process.env.APP_ORIGIN.replace(/\/$/, "")]
    : [req.headers.get("x-forwarded-host"), req.headers.get("host")].flatMap((h) => (h ? [`http://${h}`, `https://${h}`] : []));
  const ok = origin ? allowed.includes(origin) : req.headers.get("sec-fetch-site") === "same-origin";
  if (!ok) throw new AppError(403, "wrong_origin", "This request came from another website, so we blocked it.");
}

/** For downloads that open from a link: don't let another site trigger them. */
export function refuseCrossSite(req: Request) {
  const site = req.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") throw new AppError(403, "wrong_origin", "Open this download from Opening Bell.");
}

const MAX_BODY = 20_000;

export async function readBody<S extends z.ZodType>(req: Request, schema: S): Promise<z.output<S>> {
  if (!req.headers.get("content-type")?.includes("application/json")) throw badInput("We couldn't read that request.");
  const text = await req.text();
  if (text.length > MAX_BODY) throw new AppError(413, "too_big", "That's too much text. Try something shorter.");
  let body: unknown;
  try { body = JSON.parse(text); } catch { throw badInput("We couldn't read that request."); }
  return check(schema, body);
}

/** Our own messages end with a period. Anything else came from the library and isn't friendly. */
export function check<S extends z.ZodType>(schema: S, value: unknown): z.output<S> {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  const issue = result.error.issues[0];
  const field = typeof issue.path[0] === "string" ? issue.path[0] : undefined;
  throw badInput(issue.message.endsWith(".") ? issue.message : "Something there isn't right. Check it and try again.", field);
}

/** An id from the URL. Anything that isn't one simply doesn't exist. */
export function idParam(value: string, what: string): string {
  if (!z.uuid().safeParse(value).success) throw notFound(what);
  return value;
}

/**
 * Limits by network address. Only a keyed hash is stored, and only until the window ends.
 * The last X-Forwarded-For entry is the one added by the nearest proxy, so callers can't fake it. A host with more than
 * one proxy in front puts its own address last, and everyone would share a limit. There, set CLIENT_ADDRESS_HEADER to
 * the header the host always overwrites with the visitor's address.
 */
export async function limitByAddress(req: Request, name: string, limit: Limit) {
  const named = process.env.CLIENT_ADDRESS_HEADER;
  const address = (named && req.headers.get(named)?.trim()) || req.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim() || req.headers.get("x-real-ip") || "unknown";
  await countAttempt(`${name}:${blindIndex("ip", address)}`, limit, "Too many tries from this network. Wait a few minutes, then try again.");
}

export function download(body: string, filename: string, type: string): Response {
  return new Response(body, { headers: {
    "Content-Type": `${type}; charset=utf-8`, "Content-Disposition": `attachment; filename="${filename}"`, "Cache-Control": "no-store",
  } });
}
