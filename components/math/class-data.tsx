"use client";

import { useMemo } from "react";
import { Card } from "@/components/ui";
import { useLang } from "@/lib/hooks/lang";
import type { Phrase } from "@/lib/i18n";
import { letter, tidy } from "@/lib/math-lab";
import type { ClassPoint } from "@/lib/types";
import { Fit, PairPicker, percentOf, TwoWayTable, usePair, type Question } from "./data";
import { Ask } from "./parts";

/** Returns are only on the teacher's board. On students' screens they could be matched to the ranks, and so to a nickname. */
export interface BoardPoint extends ClassPoint { gain: number; ahead: boolean }

interface Measure<P> { label: Phrase; one: Phrase; many: Phrase; format(n: number): string; of(p: P): number }
const MEASURES: Record<string, Measure<ClassPoint>> = {
  owned: { label: "Investments owned", of: (p) => p.owned, format: tidy, one: "1 more investment", many: "investments" },
  trades: { label: "Trades made", of: (p) => p.trades, format: tidy, one: "1 more trade", many: "trades" },
  spread: { label: "Spread-out score", of: (p) => p.spread, format: tidy, one: "1 more point of spread-out score", many: "points" },
  biggest: { label: "Biggest holding, % of account", of: (p) => p.biggest, format: percentOf, one: "1 more percentage point in the biggest holding", many: "percentage points" },
  cash: { label: "Cash, % of account", of: (p) => p.cash, format: percentOf, one: "1 more percentage point in cash", many: "percentage points" },
};
const BOARD_MEASURES: Record<string, Measure<BoardPoint>> = {
  ...MEASURES,
  gain: { label: "Return, %", of: (p) => p.gain, format: percentOf, one: "1 more percentage point of return", many: "percentage points" },
};

type Props = { board: true; points: BoardPoint[]; more: Record<string, Question<BoardPoint>>; me?: undefined } | { board?: undefined; more?: undefined; points: ClassPoint[]; me: number | null };

/** The class as a data set. Points have letters, in the same order on the board and on students' screens. */
export function ClassData({ board, points, more, me }: Props) {
  const { t } = useLang();
  const measures = (board ? BOARD_MEASURES : MEASURES) as Record<string, Measure<ClassPoint>>;
  const pair = usePair<string>("owned", "cash");
  const x = measures[pair.a], y = measures[pair.b];
  const say = (m: Measure<ClassPoint>) => ({ label: t(m.label), inText: t(m.label).toLowerCase(), one: t(m.one), many: t(m.many), format: m.format });
  const questions = useMemo(() => {
    const sorted = points.map((p) => p.trades).sort((a, b) => a - b), usual = sorted[Math.floor((sorted.length - 1) / 2)];
    const q: Record<string, Question<ClassPoint>> = {
      trades: { label: t("Made more than {count} trades", { count: usual }), yes: t("More than {count} trades", { count: usual }), no: t("{count} or fewer", { count: usual }), test: (p) => p.trades > usual },
      spread: { label: t("Spread-out score of 50 or more"), yes: t("Score 50 or more"), no: t("Score under 50"), test: (p) => p.spread >= 50 },
      crypto: { label: t("Owns crypto"), yes: t("Owns crypto"), no: t("No crypto"), test: (p) => p.crypto },
      funds: { label: t("Owns an ETF or mutual fund"), yes: t("Owns a fund"), no: t("No fund"), test: (p) => p.fund },
      cash: { label: t("Keeps half or more in cash"), yes: t("Half or more in cash"), no: t("Less than half in cash"), test: (p) => p.cash >= 50 },
    };
    return { ...q, ...(more as Record<string, Question<ClassPoint>> | undefined) };
  }, [points, more, t]);
  return (
    <>
      <Card title={t("Scatter plot: does this predict that?")} description={board ? "Lessons 1 to 8" : t("Each point is one student in your class. There are no names or nicknames.")}>
        <PairPicker labels={[t("Across (x)"), t("Up (y)")]} pair={pair} options={Object.entries(measures).map(([value, m]) => ({ value, label: t(m.label) }))} />
        {!board && [pair.a, pair.b].includes("spread") && <p className="mb-5 max-w-prose text-ink-2">{t("The spread-out score goes from 0 to 100. It's higher when the money is split among more investments, or in funds.")}</p>}
        <Fit key={`${pair.a}:${pair.b}`} x={say(x)} y={say(y)} mine={me == null ? undefined : String(me)}
          points={points.map((p, i) => ({ id: String(i), label: t(i === me ? "Point {letter} (you)" : "Point {letter}", { letter: letter(i) }), x: x.of(p), y: y.of(p) }))} />
        <Ask board={board} questions={[
          "Pick one point. What do its two numbers tell you about that student's account?",
          "Is there an association? Is it positive or negative? Is it linear?",
          "Do you see any clusters or outliers? What could explain them?",
          "Does changing x cause y to change, or do they just go together?",
        ]} />
      </Card>
      <TwoWayTable items={points} questions={questions} start={board ? ["funds", "up"] : ["funds", "cash"]} heading={t("Students")} count={(n) => t(n === 1 ? "1 student" : "{count} students", { count: n })} board={board} extra="How many students are in each group? Would a few more students change your answer?" />
    </>
  );
}
