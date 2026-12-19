import fs from "node:fs";
import path from "node:path";
import type { PGlite } from "@electric-sql/pglite";
import type { PoolClient } from "pg";

export type Row = Record<string, unknown>;
export interface Queryable {
  query<R = Row>(sql: string, params?: unknown[]): Promise<R[]>;
}
export interface Db extends Queryable {
  /** Runs several statements with no parameters. */
  exec(sql: string): Promise<void>;
  /** Commits when `fn` resolves, rolls back when it throws. Use only `tx` inside. */
  transaction<T>(fn: (tx: Queryable & Pick<Db, "exec">) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

export function pgliteAdapter(client: PGlite, onClose?: () => void): Db {
  return {
    query: async <R,>(sql: string, params?: unknown[]) => (await client.query<R>(sql, params)).rows,
    exec: async (sql) => { await client.exec(sql); },
    transaction: (fn) => client.transaction((tx) => fn({
      query: async <R,>(sql: string, params?: unknown[]) => (await tx.query<R>(sql, params)).rows,
      exec: async (sql) => { await tx.exec(sql); },
    })),
    close: async () => { await client.close(); onClose?.(); },
  };
}

async function openPostgres(url: string): Promise<Db> {
  const { Pool } = await import("pg");
  const pool = new Pool({ connectionString: url, max: Number(process.env.DATABASE_POOL_MAX) || 10 });
  pool.on("error", (e) => console.error("[db] idle connection error", (e as { code?: string }).code ?? e.name));
  const over = (c: Pick<PoolClient, "query">) => ({
    query: async <R,>(sql: string, params?: unknown[]) => (await c.query(sql, params)).rows as R[],
    exec: async (sql: string) => { await c.query(sql); },
  });
  return {
    ...over(pool as unknown as Pick<PoolClient, "query">),
    async transaction(fn) {
      const client = await pool.connect();
      let broken: Error | undefined;
      try {
        await client.query("BEGIN");
        const result = await fn(over(client));
        await client.query("COMMIT");
        return result;
      } catch (e) {
        await client.query("ROLLBACK").catch((err: Error) => { broken = err; });
        throw e;
      } finally {
        client.release(broken);
      }
    },
    close: () => pool.end(),
  };
}

/** PGlite allows one process per folder. A second one could corrupt it, so refuse early. */
function lockFolder(dir: string): () => void {
  const file = `${dir}.lock`;
  if (fs.existsSync(file)) {
    const pid = Number(fs.readFileSync(file, "utf8"));
    let alive = false;
    if (pid && pid !== process.pid) {
      try { process.kill(pid, 0); alive = true; } catch (e) { alive = (e as NodeJS.ErrnoException).code === "EPERM"; }
    }
    if (alive) {
      throw new Error(`The database in ${dir} is in use by process ${pid}. Stop that process (often the dev server), ` +
        `or set DATA_DIR to another folder. If nothing is running, delete ${file}.`);
    }
  }
  fs.writeFileSync(file, String(process.pid));
  const release = () => { try { if (fs.readFileSync(file, "utf8") === String(process.pid)) fs.unlinkSync(file); } catch { /* already gone */ } };
  process.once("exit", release);
  return release;
}

export async function openDatabase(url: string | undefined, folder: () => string): Promise<Db> {
  if (url) return openPostgres(url);
  const dir = folder();
  fs.mkdirSync(path.dirname(dir), { recursive: true });
  const release = lockFolder(dir);
  const { PGlite } = await import("@electric-sql/pglite");
  return pgliteAdapter(await PGlite.create(dir), release);
}
