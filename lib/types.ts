// Shared API contract. The server returns exactly these shapes; the UI consumes them.
// Money is always integer US cents (`...Cents`). Prices are USD decimals. Returns are
// fractions (0.05 = +5%). Dates are ISO strings. Share quantities are decimals (6 dp).

export type AssetClass = "stock" | "etf" | "fund" | "crypto";
export const ASSET_CLASSES: AssetClass[] = ["stock", "etf", "fund", "crypto"];
export const STARTING_CASH_CENTS = 1_000_000;

// ---------- session & preferences ----------
export type ThemeId = "light" | "dark" | "midnight" | "chalkboard" | "sunrise" | "contrast";
export type AccentId = "blue" | "violet" | "teal" | "orange" | "pink";
export type Density = "comfortable" | "compact";
export type WidgetId =
  | "value" | "chart" | "holdings" | "allocation" | "watchlist" | "activity" | "leaderboard" | "movers";
export interface DashboardWidget { id: WidgetId; visible: boolean; size: "half" | "full" }
export interface Preferences {
  theme: ThemeId | "system";
  accent: AccentId;
  density: Density;
  /** Null until a student picks one. Then it follows them to any device. Teacher pages are in English. */
  language: "en" | "es" | null;
  /** Teacher only: replace names with aliases, for projecting. */
  hideNames: boolean;
  widgets: DashboardWidget[]; // array order = display order
}
export const DEFAULT_PREFERENCES: Preferences = {
  theme: "system", accent: "blue", density: "comfortable", language: null, hideNames: false,
  widgets: [
    { id: "value", visible: true, size: "full" },
    { id: "chart", visible: true, size: "full" },
    { id: "holdings", visible: true, size: "full" },
    { id: "allocation", visible: true, size: "half" },
    { id: "watchlist", visible: true, size: "half" },
    { id: "leaderboard", visible: true, size: "half" },
    { id: "movers", visible: true, size: "half" },
    { id: "activity", visible: false, size: "full" },
  ],
};
export type Session =
  | { role: "teacher"; id: string; name: string; preferences: Preferences }
  | { role: "student"; id: string; name: string; alias: string; section: StudentSection; preferences: Preferences };
export interface StudentSection {
  name: string; allowedAssets: AssetClass[]; requireReason: boolean; showLeaderboard: boolean; tradingOpen: boolean;
  /** The last day of a class that is over. Null while it is going. */ endedOn: string | null;
}

// ---------- market ----------
export interface SearchResult { symbol: string; name: string; assetClass: AssetClass; exchange: string; sector: string | null;
  /** Why this came up, when the name alone doesn't say: "Owns YouTube". */
  note?: string;
}
export interface Quote {
  symbol: string; name: string; assetClass: AssetClass; exchange: string;
  price: number; changeUsd: number; changePct: number; asOf: string;
  /** True when an order placed now fills immediately. */
  marketOpen: boolean;
  nativeCurrency: string;
  /** The company was bought or closed, so it can only be sold, at this last price. */ gone?: boolean;
}
export type Range = "1D" | "1W" | "1M" | "3M" | "1Y" | "5Y";
export interface PricePoint { t: string; price: number }
/** How one investment did over the past year. `since` is set when it hasn't traded for a whole year. */
export interface PastYear { symbol: string; changePct: number; since: string | null; points: number[] }
export interface AssetDetail {
  quote: Quote; range: Range; points: PricePoint[];
  dayLow: number | null; dayHigh: number | null; yearLow: number | null; yearHigh: number | null;
  volume: number | null; sector: string | null; industry: string | null;
}
export interface Movers { gainers: Quote[]; losers: Quote[]; active: Quote[] }

// ---------- trading ----------
export type Side = "buy" | "sell";
export type OrderStatus = "filled" | "pending" | "cancelled" | "rejected";
/** Exactly one of dollarsCents / quantity / sellAll. sellAll only with side "sell". */
export interface OrderRequest {
  symbol: string; side: Side; dollarsCents?: number; quantity?: number; sellAll?: boolean; reason?: string;
  /** Client-generated UUID; a repeat returns the original order (double-click safe). */
  clientId: string;
}
export interface Order {
  id: string; symbol: string; name: string; assetClass: AssetClass; side: Side; status: OrderStatus;
  requestedDollarsCents: number | null; requestedQuantity: number | null;
  quantity: number | null; price: number | null; totalCents: number | null;
  /** Sells only: gain or loss against average cost. */
  realizedCents: number | null;
  reason: string | null; statusNote: string | null; placedAt: string; filledAt: string | null;
}
export interface Holding {
  symbol: string; name: string; assetClass: AssetClass; sector: string | null; quantity: number; price: number;
  valueCents: number; costCents: number; gainCents: number; gainPct: number; dayChangeCents: number; dayChangePct: number;
  weight: number; // share of total account value
  /** It no longer trades, so its price is the last one there was. */ gone?: boolean;
}
export interface Portfolio {
  totalCents: number; cashCents: number; /** Cash not reserved by pending buys. */ buyingPowerCents: number;
  investedCents: number; startingCents: number; gainCents: number; gainPct: number; dayChangeCents: number; dayChangePct: number;
  dividendsCents: number; holdings: Holding[]; pendingOrders: Order[]; pricesAsOf: string; pricesStale: boolean;
  /** The last day of an archived class. The results stay as they were that day. Null while the class is going. */ endedOn: string | null;
}
export interface HistoryPoint { date: string; valueCents: number; /** $10,000 in SPY over the same days. */ benchmarkCents: number }
export interface LeaderboardRow { rank: number; alias: string; gainPct: number; isMe: boolean }

/** One student in the class data set. No id, name, nickname or return, so it can't be matched to the ranks. */
export interface ClassPoint {
  owned: number; trades: number; spread: number;
  /** Whole percents of the account. */ biggest: number; cash: number;
  crypto: boolean; fund: boolean;
}
export type ClassMath =
  | { state: "off" | "few" }
  /** `me` is the student's own place in the list, or null before their first trade. */
  | { state: "ready"; points: ClassPoint[]; me: number | null };

// ---------- teacher ----------
export interface Section {
  id: string; name: string; period: string | null; joinCode: string; joinOpen: boolean; tradingOpen: boolean;
  allowedAssets: AssetClass[]; requireReason: boolean; showLeaderboard: boolean; /** Students can use the class data on the Math page. */ shareMath: boolean; studentCount: number; createdAt: string; archived: boolean;
  /** The last day that counts, YYYY-MM-DD. Only for an archived class. */ endsOn: string | null;
}
export type SectionInput = Partial<Pick<Section,
  "name" | "period" | "joinOpen" | "tradingOpen" | "allowedAssets" | "requireReason" | "showLeaderboard" | "shareMath" | "archived">> & { endsOn?: string };
export type FlagId = "big_loss" | "not_started" | "inactive" | "concentrated" | "high_turnover" | "mostly_cash";
export interface StudentRow {
  id: string; name: string; alias: string; sectionId: string; sectionName: string;
  totalCents: number; gainPct: number; cashPct: number; holdingsCount: number; tradeCount: number;
  /** 0-100: 100 * (1 - HHI) over invested positions, looking at each ETF/fund as diversified. */
  diversification: number; topHolding: { symbol: string; weight: number } | null;
  volatility: number | null; maxDrawdown: number | null; lastTradeAt: string | null; flags: FlagId[];
  /** Kinds of investment owned now. */ owns: AssetClass[];
  /** Null until the student has traded or while the S&P 500 has no price. */ beatBenchmark: boolean | null;
}
export interface StudentDetail { student: StudentRow; portfolio: Portfolio; history: HistoryPoint[]; orders: Order[] }
/** Calendar days, YYYY-MM-DD, both included. */
export interface DateRange { from: string; to: string }
export interface Bucket { label: string; from: number | null; to: number | null; count: number }
export interface Stats { mean: number; median: number; q1: number; q3: number; min: number; max: number; stdDev: number }
/** Same shape for one section and for all sections together. */
export interface Analytics {
  scope: { kind: "section" | "all"; id: string | null; name: string };
  /** The days these results cover, both included. Holdings and flags are as of `to`. `custom` is false for all dates. */
  range: DateRange & { custom: boolean; /** The day the first student joined. */ first: string; /** The last day there are results for: today, or the last day of an archived class. */ today: string; /** The class is archived and these are its final results. */ ended: boolean };
  studentCount: number; tradedCount: number; /** Students with an order that has not filled yet. */ waitingCount: number; activeThisWeek: number; tradeCount: number; totalValueCents: number;
  returns: Stats | null; benchmarkReturn: number | null; beatBenchmarkCount: number;
  returnBuckets: Bucket[];
  medianHistory: { date: string; median: number; q1: number; q3: number; benchmark: number }[];
  allocation: { key: AssetClass | "cash"; valueCents: number; weight: number }[];
  sectors: { sector: string; valueCents: number; weight: number }[];
  topHoldings: { symbol: string; name: string; assetClass: AssetClass; holders: number; valueCents: number }[];
  tradesByDay: { date: string; buys: number; sells: number }[];
  diversificationVsReturn: { studentId: string; alias: string; sectionId: string; diversification: number; gainPct: number }[];
  flags: { id: FlagId; count: number }[];
  /** Only for kind "all". */
  sections: { id: string; name: string; studentCount: number; participation: number; returns: Stats | null; avgTrades: number; avgDiversification: number; /** Middle return on each day. */ history: { date: string; median: number }[] }[];
  students: StudentRow[];
}
/** One class from its first day to its last (or to today), next to the S&P 500 over the same days. */
export interface ClassResult {
  id: string; name: string; from: string; to: string; ended: boolean; studentCount: number; tradedCount: number;
  returns: Stats | null; benchmarkReturn: number | null; beatBenchmarkCount: number; avgTrades: number;
}
export interface AuditEntry { id: string; at: string; action: string; detail: string }

// ---------- errors ----------
/** Every non-2xx JSON body. `message` is written for the person using the app. `field` names the bad input. */
export interface ApiError { error: { code: string; message: string; field?: string } }
