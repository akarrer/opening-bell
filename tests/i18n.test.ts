import { readdirSync, readFileSync, statSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import { parseDollars, parseShares } from "@/components/student/order-math";
import { LineChart } from "@/components/charts/line-chart";
import { orderTitle, pendingWhen } from "@/components/shared/portfolio-parts";
import { dateShort, dateTime, wentWords } from "@/lib/format";
import { fromHeader, say, sayMessage } from "@/lib/i18n";
import { ES } from "@/lib/i18n/es";
import { ES_MESSAGES } from "@/lib/i18n/es-server";
import { atWord, howLong, whenWords } from "@/lib/market-hours";
import type { Order } from "@/lib/types";

const holes = (s: string) => [...s.matchAll(/\{\w+\}/g)].map((m) => m[0]).sort();
const files = (path: string): string[] => (statSync(path).isFile() ? [path] : readdirSync(path).flatMap((f) => files(`${path}/${f}`)));

/** Sentences only a teacher can get back from the server. Teacher pages are in English. */
const TEACHER_ONLY = /teacher accounts|invite code|email|password|Give the class a name|Pick at least one kind|Pick a class|Open this download|characters|Each widget/;

describe("Spanish", () => {
  it("keeps every hole, and leaves none empty", () => {
    for (const [en, es] of [...Object.entries(ES), ...Object.entries(ES_MESSAGES)]) {
      expect(es.trim(), en).not.toBe("");
      expect(holes(es), en).toEqual(holes(en));
    }
  });

  it("covers every message a student can get from the server", () => {
    const sources = ["auth", "errors", "http", "inputs", "orders", "accounts", "rate-limit", "sessions", "valuation", "watchlist", "market/service", "market/symbols"]
      .map((f) => `lib/server/${f}.ts`).concat(files("app/api/student"), files("app/api/market"), files("app/api/auth/student"), files("app/api/join"), "lib/api.ts", "lib/hooks/session.tsx");
    const missing: string[] = [];
    let checked = 0;
    for (const file of sources) {
      const code = readFileSync(file, "utf8").replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, "");
      for (const m of code.matchAll(/"((?:[^"\\\n]|\\.)*\.)"|`([^`\n]*\.)`/g)) {
        const raw = m[1] ?? m[2];
        if (!/^[A-Z].* /.test(raw) || TEACHER_ONLY.test(raw)) continue;
        checked++;
        const text = raw.replace(/minute\$\{[^}]*\}/, "minutes").replace(/\$\{[^}]*\}s\./, "students.").replace(/\$\{[^}]*\}/g, "X1");
        // "We couldn't find that X1." is built from a few nouns, checked below.
        if (text === "We couldn't find that X1.") continue;
        if (sayMessage("es", text) === text) missing.push(`${file}: ${text}`);
      }
    }
    for (const what of ["account", "class", "order"]) expect(sayMessage("es", `We couldn't find that ${what}.`)).toMatch(/^No encontramos/);
    expect(missing).toEqual([]);
    expect(checked).toBeGreaterThan(50);
  });

  it("leaves no sentence in a student file outside the translation", () => {
    const left: string[] = [];
    // Names, sample values, errors for developers, and wording only teachers see.
    const FINE = /: (placeholder="(ABC234|0)"|PIN|Aa|Opening Bell|Fidelity index|(Student|Teacher) session expected|.*\bthis account next to.*|Account value compared with the S&P 500)$|lib\/hooks\/session\.tsx: Something went wrong\. Try again\.$/;
    const TEACHER_FILES = /teacher|login|styleguide|\/api\/|shared\/reading|spread-charts/;
    const SHOWN = /^(label|title|hint|body|placeholder|description|caption|aria-label|ariaLabel|what|heading|deltaLabel|emptyText|alt)$/;
    const TRANSLATES = /^(t|tx|text|own|say|titled)$/;
    const source = [...files("components"), ...files("app"), "lib/hooks/session.tsx"].filter((f) => f.endsWith(".tsx") && !TEACHER_FILES.test(f));
    for (const file of source) {
      const tree = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
      const visit = (n: ts.Node) => {
        if (ts.isJsxText(n) && /[A-Za-z]{2}/.test(n.text)) left.push(`${file}: ${n.text.trim()}`);
        if (ts.isJsxAttribute(n) && n.initializer && ts.isStringLiteral(n.initializer) && SHOWN.test(n.name.getText())) left.push(`${file}: ${n.getText()}`);
        if (ts.isStringLiteral(n) && /^[A-Z][a-z']+ [a-z]/.test(n.text) && !(n.text in ES)) left.push(`${file}: ${n.text}`);
        if (ts.isCallExpression(n) && TRANSLATES.test(n.expression.getText())) return n.arguments.forEach((a) => { if (!ts.isStringLiteral(a)) visit(a); });
        ts.forEachChild(n, visit);
      };
      visit(tree);
    }
    expect(source.length).toBeGreaterThan(30);
    expect(left.filter((l) => !FINE.test(l))).toEqual(["components/charts/bars.tsx: Nothing to show yet."]); // BarList is for teachers.
  });

  it("covers every note on a search result", () => {
    const list = readFileSync("lib/server/market/familiar.ts", "utf8").split("const LIST = `")[1].split("`;")[0];
    const notes = [...list.matchAll(/>([^,\n|]+)/g)].map((m) => m[1]);
    expect(notes.length).toBeGreaterThan(60);
    expect(notes.filter((n) => sayMessage("es", n) === n)).toEqual([]);
  });

  it("fills messages from the server, using the closest pattern", () => {
    expect(sayMessage("es", "That costs $600.00. You have $500.00 to spend.")).toBe("Eso cuesta $600.00. Tienes $500.00 para gastar.");
    expect(sayMessage("es", "Your class isn't trading single stocks right now.")).toBe("Tu clase no puede comprar acciones de una sola empresa ahora.");
    expect(sayMessage("es", "Owns part of Pokémon")).toBe("Dueña de una parte de Pokémon");
    expect(sayMessage("es", "Makes the iPhone")).toBe("Hace el iPhone");
    expect(sayMessage("es", "Something nobody translated")).toBe("Something nobody translated");
    expect(sayMessage("en", "Makes the iPhone")).toBe("Makes the iPhone");
  });

  it("reads English words out of keys that need two Spanish ones", () => {
    expect(say("en", "Filled|many")).toBe("Filled");
    expect(say("es", "Filled|many")).toBe("Completadas");
  });

  it("writes times, dates and changes in words", () => {
    const now = new Date(2026, 11, 19, 12).getTime(), monday = new Date(2026, 11, 21, 7, 30).getTime(), one = new Date(2026, 11, 20, 13).getTime();
    const plain = (s: string) => s.replace(/\s/g, " ");
    expect(plain(whenWords(monday, now, "es"))).toBe("el lunes a las 7:30 AM");
    expect(plain(whenWords(monday, now, "en"))).toBe("Monday at 7:30 AM");
    expect(plain(whenWords(one, now, "es"))).toBe("mañana a la 1:00 PM");
    expect(atWord(new Date(2026, 11, 20, 11).getTime(), "es")).toBe("a las");
    expect(howLong(40.5 * 3_600_000, "es")).toBe("1 día y 16 horas");
    expect(dateShort("2020-01-05", "es")).toBe("5 ene 2020");
    expect(plain(dateTime(new Date(2020, 0, 5, 9, 30).toISOString(), "es"))).toBe("5 ene 2020, 9:30 AM");
    expect(wentWords(-0.0752, "es")).toBe("bajó 7.52%");
  });

  it("never takes a place in a list for a language", () => {
    const points = [{ x: "2020-01-05", y: 1 }, { x: "2020-01-06", y: 2 }];
    expect(() => renderToStaticMarkup(createElement(LineChart, { series: [{ id: "a", label: "A", points }], yFormat: String, xFormat: dateShort, ariaLabel: "Test" }))).not.toThrow();
  });

  it("titles orders", () => {
    const order = { symbol: "NKE", name: "NIKE, Inc.", assetClass: "stock", side: "buy", status: "filled", quantity: 1, requestedDollarsCents: null, requestedQuantity: null } as Order;
    expect(orderTitle(order, "es")).toBe("Compraste 1 acción de NIKE");
    expect(orderTitle({ ...order, side: "sell", status: "pending" }, "es")).toBe("Vender todas las acciones de NIKE");
    expect(orderTitle({ ...order, side: "sell", status: "pending" }, "en")).toBe("Sell all shares of NIKE");
    expect(pendingWhen({ assetClass: "crypto", symbol: "BTC-USD" }, "es")).toBe("Se completa al próximo precio que recibamos");
  });

  it("follows the browser until the student picks", () => {
    expect(fromHeader("es-MX,es;q=0.9,en;q=0.8")).toBe("es");
    expect(fromHeader("en-US,en;q=0.9,es;q=0.8")).toBe("en");
    expect(fromHeader("vi,es;q=0.5,en;q=0.4")).toBe("es");
    expect(fromHeader("vi")).toBe("en");
    expect(fromHeader(null)).toBe("en");
  });
});

describe("amounts typed with commas", () => {
  it("reads a decimal comma as a decimal, never as a bigger amount", () => {
    expect(parseDollars("25,50")).toBe(2550);
    expect(parseDollars("1.234,50")).toBe(123450);
    expect(parseShares("0,125")).toBe(0.125);
    expect(parseShares("2,5")).toBe(2.5);
  });
  it("still groups thousands", () => {
    expect(parseDollars("1,000")).toBe(100000);
    expect(parseDollars("$1,234.5")).toBe(123450);
    expect(parseDollars("10,000.25")).toBe(1000025);
    expect(parseDollars("1 000")).toBe(100000);
    expect(parseDollars("1,")).toBe(100);
  });
  it("refuses what it can't be sure of", () => {
    for (const text of ["1,2345", "1,23,4", "12,34,567", "1.5.2", "abc", ""]) expect(parseDollars(text), text).toBeNull();
  });
});
