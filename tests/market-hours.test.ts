import { describe, expect, it } from "vitest";
import { clockTime, dateShort, dateTime } from "@/lib/format";
import { atTime, closeOf, closesEarly, isToday, marketStatus, sessionOn, tradedToday, usualClose, whenWords } from "@/lib/market-hours";

const at = (iso: string) => marketStatus(Date.parse(iso));
const opens = (iso: string) => new Date(at(iso).opens).toISOString();

describe("market hours", () => {
  it("opens at 9:30 AM New York time in winter and summer", () => {
    expect(opens("2026-12-19T22:00:00Z")).toBe("2026-12-21T14:30:00.000Z"); // Saturday -> Monday, 7:30 AM in Denver
    expect(opens("2026-07-08T05:00:00Z")).toBe("2026-07-08T13:30:00.000Z");
    expect(opens("2026-03-07T12:00:00Z")).toBe("2026-03-09T13:30:00.000Z"); // clocks change that Sunday
  });
  it("calls a change today's only once the market has opened that day", () => {
    const traded = (iso: string) => tradedToday(Date.parse(iso));
    expect(traded("2026-12-19T18:00:00Z")).toBe(false); // Saturday
    expect(traded("2026-12-21T14:29:00Z")).toBe(false); // Monday, before the bell
    expect(traded("2026-12-21T14:31:00Z")).toBe(true);
    expect(traded("2026-12-21T22:00:00Z")).toBe(true); // Monday, after the close
    expect(traded("2026-12-25T18:00:00Z")).toBe(false); // Christmas
  });
  it("knows open from closed, to the minute", () => {
    expect(at("2026-12-21T14:29:59Z").open).toBe(false);
    expect(at("2026-12-21T14:30:00Z").open).toBe(true);
    expect(at("2026-12-21T20:59:59Z").open).toBe(true);
    expect(opens("2026-12-21T21:00:00Z")).toBe("2026-12-22T14:30:00.000Z");
  });
  it("warns about days that end early, and still knows the usual close", () => {
    const eve = at("2026-12-23T22:00:00Z"), normal = at("2026-12-21T15:00:00Z");
    expect([closesEarly(eve), closesEarly(normal)]).toEqual([true, false]);
    expect(atTime(eve.closes, "en")).toBe("at 11:00\u00a0AM");
    expect(clockTime(usualClose(eve))).toBe("2:00\u00a0PM");
    expect(usualClose(normal)).toBe(normal.closes);
  });
  it("says every time in Mountain Time, whatever the device's clock is set to", () => {
    const ms = Date.parse("2026-12-21T14:30:00Z"), sundayNight = Date.parse("2026-12-21T06:30:00Z"); // 11:30 PM Sunday in Denver
    const was = process.env.TZ;
    try {
      for (const zone of ["America/New_York", "America/Los_Angeles", "Asia/Tokyo", "UTC"]) {
        process.env.TZ = zone;
        expect(clockTime(ms), zone).toBe("7:30\u00a0AM");
        expect(whenWords(ms, sundayNight, "en"), zone).toBe("tomorrow at 7:30\u00a0AM");
        expect(whenWords(ms, sundayNight, "es"), zone).toBe("mañana a las 7:30\u00a0AM");
        expect(whenWords(Date.parse("2026-12-24T18:00:00Z"), ms, "en"), zone).toBe("Thursday at 11:00\u00a0AM");
        expect(dateShort(new Date(sundayNight).toISOString()), zone).toContain("Dec 20");
        expect(dateTime("2026-07-08T13:30:00Z"), zone).toContain("7:30\u00a0AM"); // summer time too
      }
    } finally { process.env.TZ = was; }
  });
  it("skips the exchange's 2026 and 2027 holidays", () => {
    for (const day of ["2026-01-01", "2026-01-19", "2026-02-16", "2026-04-03", "2026-05-25", "2026-06-19", "2026-07-03", "2026-09-07", "2026-11-26", "2026-12-25",
      "2027-01-01", "2027-01-18", "2027-02-15", "2027-03-26", "2027-05-31", "2027-06-18", "2027-07-05", "2027-09-06", "2027-11-25", "2027-12-24"]) {
      const [y, m, d] = day.split("-").map(Number);
      expect(sessionOn(y, m, d), day).toBeNull();
    }
    expect(sessionOn(2027, 12, 31)).not.toBeNull(); // New Year's 2028 is a Saturday
  });
  it("knows when a past day closed, even next to a short one", () => {
    const closed = (iso: string) => new Date(closeOf(Date.parse(iso))).toISOString();
    expect(closed("2026-12-23T14:30:00Z")).toBe("2026-12-23T21:00:00.000Z"); // the day before a short day
    expect(closed("2026-12-24T14:30:00Z")).toBe("2026-12-24T18:00:00.000Z");
    expect(closed("2026-07-08T13:30:00Z")).toBe("2026-07-08T20:00:00.000Z"); // summer time
  });
  it("knows whether the next opening is today, by the Mountain Time calendar", () => {
    const today = (iso: string) => isToday(at(iso).opens, Date.parse(iso));
    expect(today("2026-12-24T06:30:00Z")).toBe(false); // 11:30 PM in Denver the night before
    expect(today("2026-12-24T08:00:00Z")).toBe(true); // 1:00 AM in Denver
  });
  it("closes early on Christmas Eve and after Thanksgiving", () => {
    expect(new Date(sessionOn(2026, 12, 24)!.closes).toISOString()).toBe("2026-12-24T18:00:00.000Z");
    expect(new Date(sessionOn(2026, 11, 27)!.closes).toISOString()).toBe("2026-11-27T18:00:00.000Z");
  });
});
