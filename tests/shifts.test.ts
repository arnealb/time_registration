import { describe, expect, it } from "vitest";
import { buildShifts, deviations, type EventType, type LogEvent } from "@/lib/shifts";
import { brusselsToUtc, dayOf, formatDuration, mondayOf, timeOf } from "@/lib/time";

let n = 0;
const at = (type: EventType, day: string, time: string, extra: Partial<LogEvent> = {}): LogEvent => {
  const occurred_at = brusselsToUtc(day, time).toISOString();
  return { id: String(++n), employee_id: "a", type, occurred_at, recorded_at: occurred_at, voided: false, superseded: false, ...extra };
};
const HOUR = 3_600_000;
const D = "2026-12-01";
const later = brusselsToUtc("2026-12-05", "12:00").getTime();

describe("time", () => {
  it("handles summer, winter and the clock changes", () => {
    expect(brusselsToUtc("2026-07-01", "09:00").toISOString()).toBe("2026-07-01T07:00:00.000Z");
    expect(brusselsToUtc("2026-12-01", "09:00").toISOString()).toBe("2026-12-01T08:00:00.000Z");
    expect(brusselsToUtc("2026-10-25", "02:30").toISOString()).toBe("2026-10-25T00:30:00.000Z");
    expect(() => brusselsToUtc("2026-03-29", "02:30")).toThrow();
    expect(dayOf("2026-12-01T23:30:00Z")).toBe("2026-12-02");
    expect(timeOf("2026-12-01T23:30:00Z")).toBe("00:30");
  });
  it("finds Monday and formats durations", () => {
    expect(mondayOf("2026-12-27")).toBe("2026-12-21");
    expect(formatDuration(7.5 * HOUR)).toBe("7u30");
    expect(formatDuration(59.8 * 60_000)).toBe("1u00");
  });
});

describe("shifts", () => {
  it("subtracts breaks", () => {
    const { shifts } = buildShifts([at("start", D, "09:00"), at("break_start", D, "12:00"), at("break_end", D, "12:30"), at("stop", D, "18:00")], later);
    expect(shifts).toHaveLength(1);
    expect(shifts[0]).toMatchObject({ status: "done", workedMs: 8.5 * HOUR, breakMs: 0.5 * HOUR, issues: [] });
  });
  it("ignores voided and superseded events", () => {
    const { shifts } = buildShifts([at("start", D, "09:00", { superseded: true }), at("start", D, "08:00"), at("stop", D, "10:00", { voided: true }), at("stop", D, "12:00")], later);
    expect(shifts.map((s) => s.workedMs)).toEqual([4 * HOUR]);
  });
  it("flags a forgotten clock-out and counts nothing for it", () => {
    const { shifts } = buildShifts([at("start", D, "09:00"), at("start", "2026-12-02", "09:00"), at("stop", "2026-12-02", "17:00")], later);
    expect(shifts.map((s) => [s.status, s.workedMs])).toEqual([["forgotten", 0], ["done", 8 * HOUR]]);
  });
  it("shows a running shift and a running break", () => {
    const now = brusselsToUtc(D, "13:00").getTime();
    expect(buildShifts([at("start", D, "09:00")], now).shifts[0]).toMatchObject({ status: "working", workedMs: 4 * HOUR });
    expect(buildShifts([at("start", D, "09:00"), at("break_start", D, "12:00")], now).shifts[0]).toMatchObject({ status: "break", workedMs: 3 * HOUR, breakMs: HOUR });
  });
  it("keeps employees apart and reports events without a shift", () => {
    const { shifts, orphans } = buildShifts([at("start", D, "09:00"), at("stop", D, "10:00", { employee_id: "b" }), at("stop", D, "11:00")], later);
    expect(shifts.map((s) => s.workedMs)).toEqual([2 * HOUR]);
    expect(orphans).toHaveLength(1);
  });
  it("counts real hours across the clock change", () => {
    const { shifts } = buildShifts([at("start", "2026-10-24", "22:00"), at("stop", "2026-10-25", "06:00")], later);
    expect(shifts[0]).toMatchObject({ day: "2026-10-24", workedMs: 9 * HOUR });
  });
});

describe("roster", () => {
  const roster = [
    { weekday: 2, valid_from: "2026-01-01", planned_start: "09:00:00", planned_end: "18:00:00" },
    { weekday: 2, valid_from: "2026-12-08", planned_start: null, planned_end: null },
  ];
  it("reports differences using the version valid on that day", () => {
    const { shifts } = buildShifts([at("start", D, "09:20"), at("stop", D, "18:03")], later);
    expect(deviations(roster, D, shifts, later)).toEqual(["20 min later begonnen"]);
    expect(deviations(roster, D, [], later)).toEqual(["Gepland, niet geregistreerd"]);
    expect(deviations(roster, "2026-12-08", [], later)).toEqual([]);
  });
});
