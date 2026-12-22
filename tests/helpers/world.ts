import { PGlite } from "@electric-sql/pglite";
import fs from "node:fs";
import crypto, { randomUUID } from "node:crypto";
import { inject } from "vitest";
import { Client } from "pg";
import type { Order, OrderRequest, SectionInput } from "@/lib/types";
import { insertStudent } from "@/lib/server/auth";
import { deriveKeys, hashSecret } from "@/lib/server/crypto";
import { openDatabase, pgliteAdapter, type Db } from "@/lib/server/db";
import { FakeMarket, type FakeAsset } from "@/lib/server/market/fake";
import { MarketService } from "@/lib/server/market/service";
import { placeOrder } from "@/lib/server/orders";
import { setRuntime } from "@/lib/server/runtime";
import { createSection } from "@/lib/server/sections";

export const PIN = "482915";
/** 9:30 and 16:00 in New York on a winter day. */
export const open = (day: string) => Date.parse(`${day}T14:30:00Z`);
export const close = (day: string) => Date.parse(`${day}T21:00:00Z`);

/** The week of Monday 2026-02-02, then the following Monday and Tuesday. */
export const DAYS = ["2026-02-02", "2026-02-03", "2026-02-04", "2026-02-05", "2026-02-06", "2026-02-09", "2026-02-10"];
export const bars = (prices: [open: number, close: number][], days = DAYS) =>
  prices.map(([o, c], i) => ({ start: open(days[i]), end: close(days[i]), open: o, close: c }));
export const flat = (price: number, days = DAYS) => bars(days.map(() => [price, price]), days);

export interface World {
  db: Db; feed: FakeMarket; market: MarketService; now: () => number; setTime(ms: number): void;
  teacher(): Promise<string>;
  section(teacherId: string, input?: SectionInput): Promise<string>;
  student(sectionId: string, name?: string): Promise<string>;
  /** Teacher, section and student in one go. */
  classroom(input?: SectionInput): Promise<{ teacherId: string; sectionId: string; studentId: string }>;
  order(studentId: string, o: Partial<OrderRequest>): Promise<Order>;
}

let pinHash: Promise<string> | undefined;

async function emptyDatabase(): Promise<Db> {
  const server = inject("postgres");
  if (!server) return pgliteAdapter(await PGlite.create({ loadDataDir: new Blob([fs.readFileSync(inject("migratedDb"))]) }));
  const name = `obtest_${crypto.randomBytes(8).toString("hex")}`, admin = new Client({ connectionString: server });
  await admin.connect();
  // Copies of one template can't be made at the same moment, so take turns.
  await admin.query("SELECT pg_advisory_lock(20261222)");
  await admin.query(`CREATE DATABASE ${name} TEMPLATE obtest_template`);
  await admin.end();
  const url = new URL(server);
  url.pathname = `/${name}`;
  return openDatabase(url.href, () => "");
}

export async function makeWorld(assets: FakeAsset[] = []): Promise<World> {
  const db = await emptyDatabase();
  let time = open("2026-02-02") + 60_000;
  const now = () => time;
  const feed = new FakeMarket(now).add({ symbol: "SPY", type: "ETF", bars: flat(500) });
  assets.forEach((a) => feed.add(a));
  const market = new MarketService(feed, db, now);
  setRuntime({ db, market, now }, deriveKeys(crypto.randomBytes(32)));
  const world: World = {
    db, feed, market, now,
    setTime: (ms) => { time = ms; },
    async teacher() {
      const [row] = await db.query<{ id: string }>(
        "INSERT INTO teachers (name, email, password_hash, created_at) VALUES ('T', $1, 'x', $2) RETURNING id", [`${randomUUID()}@example.test`, new Date(time)]);
      return row.id;
    },
    section: async (teacherId, input) => (await createSection(teacherId, { name: "Period 1", ...input })).id,
    student: async (sectionId, name = `Student ${crypto.randomBytes(6).toString("base64url").replace(/[^a-z]/gi, "x")}`) =>
      insertStudent(db, { sectionId, name, pinHash: await (pinHash ??= hashSecret(PIN)), createdAt: time }),
    async classroom(input) {
      const teacherId = await world.teacher();
      const sectionId = await world.section(teacherId, input);
      return { teacherId, sectionId, studentId: await world.student(sectionId) };
    },
    order: (studentId, o) => placeOrder(studentId, { symbol: "ACME", side: "buy", clientId: randomUUID(), ...o }),
  };
  return world;
}
