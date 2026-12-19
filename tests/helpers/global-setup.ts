import { PGlite } from "@electric-sql/pglite";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { TestProject } from "vitest/node";
import { pgliteAdapter } from "../../lib/server/db";
import { migrate } from "../../lib/server/db/migrations";

declare module "vitest" { export interface ProvidedContext { migratedDb: string } }

/** Migrates one empty database and lets every test file start from a copy of it. */
export default async function setup(project: TestProject) {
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
