import { beforeEach, describe, expect, it } from "vitest";
import { sectionAnalytics } from "@/lib/server/analytics";
import { updateSection } from "@/lib/server/sections";
import { classMath, forgetClass } from "@/lib/server/valuation";
import { classPoint } from "@/lib/math-lab";
import { flat, makeWorld, type World } from "./helpers/world";

let w: World, teacherId: string, sectionId: string, ids: string[];
beforeEach(async () => {
  w = await makeWorld([{ symbol: "ACME", sector: "Technology", bars: flat(100) }]);
  teacherId = await w.teacher();
  sectionId = await w.section(teacherId);
  ids = [];
  for (let i = 0; i < 4; i++) {
    ids.push(await w.student(sectionId));
    await w.order(ids[i], { dollarsCents: 100_000 * (i + 1) });
  }
  await w.order(ids[0], { symbol: "SPY", dollarsCents: 200_000 });
});
const fifth = async () => { const id = await w.student(sectionId); await w.order(id, { dollarsCents: 1_000_000 }); forgetClass(sectionId); return id; };

describe("class data for the student Math page", () => {
  it("is off until the teacher shares it, and closes at once", async () => {
    await fifth();
    expect(await classMath(ids[0])).toEqual({ state: "off" });
    await updateSection(teacherId, sectionId, { shareMath: true });
    expect((await classMath(ids[0])).state).toBe("ready");
    await updateSection(teacherId, sectionId, { shareMath: false });
    expect(await classMath(ids[0])).toEqual({ state: "off" });
  });

  it("stays closed until five students have traded", async () => {
    await updateSection(teacherId, sectionId, { shareMath: true });
    await w.student(sectionId); // Joined, but no trade yet.
    expect(await classMath(ids[0])).toEqual({ state: "few" });
    await fifth();
    expect((await classMath(ids[0])).state).toBe("ready");
  });

  it("gives the numbers and order on the teacher's board, and nothing that says who", async () => {
    const last = await fifth(), watcher = await w.student(sectionId);
    await updateSection(teacherId, sectionId, { shareMath: true });
    const board = (await sectionAnalytics(teacherId, sectionId)).students.filter((s) => s.tradeCount > 0).sort((a, b) => (a.id < b.id ? -1 : 1));
    for (const id of [...ids, last]) {
      const mine = await classMath(id);
      if (mine.state !== "ready") throw new Error("Expected class data");
      expect(mine.points).toEqual(board.map(classPoint));
      expect(mine.me).toBe(board.findIndex((s) => s.id === id));
      for (const p of mine.points) expect(Object.keys(p).sort()).toEqual(["biggest", "cash", "crypto", "fund", "owned", "spread", "trades"]);
      const sent = JSON.stringify(mine);
      for (const s of board) for (const secret of [s.id, s.name, s.alias]) expect(sent).not.toContain(secret);
    }
    expect(await classMath(watcher)).toMatchObject({ state: "ready", me: null });
    const first = board.findIndex((s) => s.id === ids[0]);
    // $1,000 in ACME, $2,000 in a fund and $7,000 in cash.
    expect((await classMath(watcher) as { points: unknown[] }).points[first]).toMatchObject({ owned: 2, trades: 2, biggest: 20, cash: 70, fund: true, crypto: false });
  });

  it("never mixes classes", async () => {
    await fifth();
    await updateSection(teacherId, sectionId, { shareMath: true });
    const other = await w.section(teacherId, { name: "Period 2", shareMath: true });
    expect(await classMath(await w.student(other))).toEqual({ state: "few" });
  });
});
