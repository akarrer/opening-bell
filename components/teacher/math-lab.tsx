"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useMemo } from "react";
import { Card, Segmented } from "@/components/ui";
import { ClassData, type BoardPoint } from "@/components/math/class-data";
import type { Question } from "@/components/math/data";
import { Functions } from "@/components/math/functions";
import { plainName } from "@/components/shared/text";
import { classPoint, MIN_GROUP } from "@/lib/math-lab";
import type { Analytics, Section } from "@/lib/types";

/** Made to be shown on the board: no names or nicknames anywhere, and nothing links to a student. */
export function MathLab({ data, section }: { data: Analytics; section: Section }) {
  const router = useRouter();
  const pathname = usePathname();
  const unit = useSearchParams().get("unit") === "6" ? "6" : "5";
  const held = useMemo(() => data.topHoldings.map((h) => ({ symbol: h.symbol, name: plainName(h) })), [data.topHoldings]);
  return (
    <div className="grid grid-cols-1 gap-gap">
      <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3">
        <Segmented label="Unit" value={unit} onChange={(u) => router.replace(`${pathname}?tab=math${u === "6" ? "&unit=6" : ""}`, { scroll: false })}
          options={[{ value: "5", label: "Unit 5: Functions" }, { value: "6", label: "Unit 6: Data" }]} className="max-sm:w-full" />
        <p className="text-ink-2">Safe to show the class. There are no names or nicknames here.</p>
      </div>
      {unit === "5" ? <Functions held={held} board /> : <WholeClass data={data} />}
      <p className="max-w-prose text-ink-2">
        Students have their own Math page.{" "}
        {section.shareMath ? "They can use this class's data there, without returns." : "They can't use this class's data there yet."}{" "}
        <Link href={`${pathname}?tab=settings`} className="text-accent underline underline-offset-4">Change this in Settings</Link>
      </p>
    </div>
  );
}

const RESULTS: Record<string, Question<BoardPoint>> = {
  up: { label: "Account is up", yes: "Account is up", no: "Not up", test: (p) => p.gain > 0 },
  ahead: { label: "Ahead of the S&P 500", yes: "Ahead of S&P 500", no: "Not ahead", test: (p) => p.ahead },
};

function WholeClass({ data }: { data: Analytics }) {
  const points = useMemo(() => data.students.filter((s) => s.tradeCount > 0).sort((a, b) => (a.id < b.id ? -1 : 1))
    .map((s) => ({ ...classPoint(s), gain: s.gainPct * 100, ahead: s.beatBenchmark === true })), [data.students]);
  if (points.length < MIN_GROUP) {
    return (
      <Card title="Your class as a data set">
        <p className="max-w-prose text-ink-2">These charts show up when {MIN_GROUP} students have traded. So far {points.length === 1 ? "1 has" : `${points.length} have`}. With fewer, people could guess whose point is whose.</p>
      </Card>
    );
  }
  return <ClassData board points={points} more={RESULTS} />;
}
