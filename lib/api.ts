import type * as T from "./types";

export class ApiRequestError extends Error {
  constructor(public status: number, public code: string, message: string, public field?: string) { super(message); }
}

async function call<R>(method: string, path: string, body?: unknown, signal?: AbortSignal): Promise<R> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method, signal, credentials: "same-origin", cache: "no-store",
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError") throw e;
    throw new ApiRequestError(0, "offline", "Can't reach Opening Bell. Check your connection and try again.");
  }
  if (res.status === 204) return undefined as R;
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const err = (data as T.ApiError | null)?.error;
    throw new ApiRequestError(res.status, err?.code ?? "unknown", err?.message ?? "Something went wrong. Try again.", err?.field);
  }
  return data as R;
}
const get = <R>(p: string, signal?: AbortSignal) => call<R>("GET", p, undefined, signal);
const e = encodeURIComponent;
const days = (r?: T.DateRange | null) => (r ? `?from=${e(r.from)}&to=${e(r.to)}` : "");

export const api = {
  // session
  me: () => get<T.Session>("/me"), // 401 when signed out
  savePreferences: (p: Partial<T.Preferences>) => call<T.Preferences>("PUT", "/me/preferences", p),
  logout: () => call<void>("POST", "/auth/logout"),
  teacherSignup: (b: { name: string; email: string; password: string; inviteCode?: string }) => call<T.Session>("POST", "/auth/teacher/signup", b),
  teacherLogin: (b: { email: string; password: string }) => call<T.Session>("POST", "/auth/teacher/login", b),
  checkCode: (code: string) => get<{ sectionName: string; joinOpen: boolean }>(`/join/${e(code)}`), // 404 for unknown code
  studentJoin: (b: { code: string; name: string; pin: string }) => call<T.Session>("POST", "/auth/student/join", b),
  studentLogin: (b: { code: string; name: string; pin: string }) => call<T.Session>("POST", "/auth/student/login", b),
  // market (signed in only)
  search: (q: string, signal?: AbortSignal) => get<T.SearchResult[]>(`/market/search?q=${e(q)}`, signal),
  quotes: (symbols: string[]) => get<T.Quote[]>(`/market/quotes?symbols=${symbols.map(e).join(",")}`),
  asset: (symbol: string, range: T.Range, signal?: AbortSignal) => get<T.AssetDetail>(`/market/asset/${e(symbol)}?range=${range}`, signal),
  movers: () => get<T.Movers>("/market/movers"),
  // student
  portfolio: () => get<T.Portfolio>("/student/portfolio"),
  history: () => get<T.HistoryPoint[]>("/student/history"),
  orders: () => get<T.Order[]>("/student/orders"),
  placeOrder: (b: T.OrderRequest) => call<T.Order>("POST", "/student/orders", b),
  cancelOrder: (id: string) => call<T.Order>("DELETE", `/student/orders/${id}`),
  leaderboard: () => get<T.LeaderboardRow[]>("/student/leaderboard"),
  classMath: () => get<T.ClassMath>("/student/math"),
  watchlist: () => get<T.Quote[]>("/student/watchlist"),
  watchedYears: () => get<T.PastYear[]>("/student/watched-years"),
  watch: (symbol: string) => call<void>("PUT", `/student/watchlist/${e(symbol)}`),
  unwatch: (symbol: string) => call<void>("DELETE", `/student/watchlist/${e(symbol)}`),
  // teacher
  sections: () => get<T.Section[]>("/teacher/sections"),
  createSection: (b: T.SectionInput & { name: string }) => call<T.Section>("POST", "/teacher/sections", b),
  updateSection: (id: string, b: T.SectionInput) => call<T.Section>("PATCH", `/teacher/sections/${id}`, b),
  rotateCode: (id: string) => call<T.Section>("POST", `/teacher/sections/${id}/rotate-code`),
  deleteSection: (id: string) => call<void>("DELETE", `/teacher/sections/${id}`), // erases its students' records
  sectionAnalytics: (id: string, range?: T.DateRange | null) => get<T.Analytics>(`/teacher/sections/${id}/analytics${days(range)}`),
  overallAnalytics: (range?: T.DateRange | null) => get<T.Analytics>(`/teacher/analytics${days(range)}`),
  classResults: () => get<T.ClassResult[]>("/teacher/compare"),
  student: (id: string) => get<T.StudentDetail>(`/teacher/students/${id}`),
  updateStudent: (id: string, b: { name?: string; sectionId?: string; pin?: string }) => call<void>("PATCH", `/teacher/students/${id}`, b),
  deleteStudent: (id: string) => call<void>("DELETE", `/teacher/students/${id}`),
  audit: () => get<T.AuditEntry[]>("/teacher/audit"),
  deleteTeacherAccount: (password: string) => call<void>("POST", "/teacher/delete-account", { password }),
  // plain links (browser download)
  exportSectionUrl: (id: string, identified: boolean) => `/api/teacher/sections/${id}/export?identified=${identified ? 1 : 0}`,
  exportAllUrl: (identified: boolean) => `/api/teacher/export?identified=${identified ? 1 : 0}`,
  exportStudentUrl: (id: string) => `/api/teacher/students/${id}/export`,
};
