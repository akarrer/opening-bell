import { PGlite } from "@electric-sql/pglite";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { TestProject } from "vitest/node";
import { Client } from "pg";
import { openDatabase, pgliteAdapter } from "../../lib/server/db";
import { migrate } from "../../lib/server/db/migrations";

declare module "vitest" { export interface ProvidedContext { migratedDb: string; postgres: string } }

/** Migrates one empty database and lets every test file start from a copy of it. */
export default async function setup(project: TestProject) {
  const server = process.env.TEST_POSTGRES_URL;
  project.provide("postgres", server ?? "");
  if (server) return setupPostgres(server, project);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "opening-bell-tests-"));
  const client = await PGlite.create();
  const db = pgliteAdapter(client);
  await Promise.all([migrate(db), migrate(db)]); // two servers starting at once
  const file = path.join(dir, "migrated.tar");
  fs.writeFileSync(file, Buffer.from(await (await client.dumpDataDir("none")).arrayBuffer()));
  await client.close();
  project.provide("migratedDb", file);
  return () => fs.rmSync(dir, { recursive: true, force: true });
}

/** The same, on a real Postgres server: every world gets its own database, copied from a migrated one. Local servers only. */
async function setupPostgres(server: string, project: TestProject) {
  if (!["localhost", "127.0.0.1"].includes(new URL(server).hostname)) throw new Error("TEST_POSTGRES_URL must be a local server.");
  project.provide("migratedDb", "");
  const admin = new Client({ connectionString: server });
  await admin.connect();
  const clean = async () => {
    const { rows } = await admin.query<{ datname: string }>("SELECT datname FROM pg_database WHERE datname LIKE 'obtest\\_%'");
    for (const { datname } of rows) await admin.query(`DROP DATABASE "${datname}" WITH (FORCE)`);
  };
  await clean();
  await admin.query("CREATE DATABASE obtest_template");
  const url = new URL(server);
  url.pathname = "/obtest_template";
  const [a, b] = await Promise.all([openDatabase(url.href, () => ""), openDatabase(url.href, () => "")]);
  await Promise.all([migrate(a), migrate(b)]); // two servers starting at once
  await Promise.all([a.close(), b.close()]);
  return async () => { await clean(); await admin.end(); };
}
