// @vitest-environment node

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const dbMock = vi.hoisted(() => ({
  listReportUsers: vi.fn(),
  hasMonthlyReport: vi.fn(),
  markMonthlyReportSent: vi.fn(),
}));

const pgMock = vi.hoisted(() => ({ getDatabase: vi.fn() }));
const emailMock = vi.hoisted(() => ({ sendMonthlyReport: vi.fn() }));

vi.mock("../db", () => ({ default: dbMock }));
vi.mock("../pg", () => pgMock);
vi.mock("../email", () => emailMock);

import { buildMonthlyReport, monthWindow, runMonthlyReports } from "../reporting";

const sessionRows = [
  {
    id: "s1",
    started_at: "2026-01-10T10:00:00.000Z",
    completed_at: "2026-01-10T11:00:00.000Z",
  },
  {
    id: "s2",
    started_at: "2026-01-11T12:00:00.000Z",
    completed_at: "2026-01-11T13:00:00.000Z",
  },
];

const setRows = [
  { session_id: "s1", reps: 10, weight: 100, weight_unit: "lbs", category: "strength", equipment: "barbell", name: "Squat" },
  { session_id: "s2", reps: 5, weight: 20, weight_unit: "kg", category: "strength", equipment: "dumbbell", name: "Curl" },
  { session_id: "s2", reps: 0, weight: 999, weight_unit: "kg", category: "cardio", equipment: null, name: "Run" },
];

const dayRows = [
  { completed_at: "2026-01-20T10:00:00.000Z" },
  { completed_at: "2026-01-30T10:00:00.000Z" },
  { completed_at: "2026-01-31T10:00:00.000Z" },
];

const weighInRows = [
  { weight: 80, unit: "kg", logged_at: "2026-01-01T08:00:00.000Z" },
  { weight: 176, unit: "lbs", logged_at: "2026-01-31T08:00:00.000Z" },
];

interface FakeData {
  sessions?: (Omit<typeof sessionRows[number], "started_at" | "completed_at"> & {
    started_at: string | null;
    completed_at: string | null;
  })[];
  sets?: (Omit<typeof setRows[number], "weight_unit"> & { weight_unit: string | null })[];
  days?: { completed_at: string | null }[];
  weighIns?: (Omit<typeof weighInRows[number], "unit"> & { unit: string | null })[];
  user?: { bodyweight: number | null; bodyweight_unit: string | null } | null;
  weighInsFail?: boolean;
}

const installDb = (data: FakeData = {}) => {
  const sessions = data.sessions ?? [];
  const sets = data.sets ?? [];
  const days = data.days ?? [];
  const weighIns = data.weighIns ?? [];
  pgMock.getDatabase.mockReturnValue({
    prepare: (sql: string) => {
      const stmt = {
        bind: () => stmt,
        all: async () => {
          if (sql.includes("workout_session_sets")) return { results: sets, success: true, meta: { changes: 0 } };
          if (sql.includes("SELECT s.id, s.started_at")) return { results: sessions, success: true, meta: { changes: 0 } };
          if (sql.includes("SELECT s.completed_at FROM workout_sessions")) {
            return { results: days, success: true, meta: { changes: 0 } };
          }
          if (sql.includes("FROM bodyweight_log")) {
            if (data.weighInsFail) throw new Error("bodyweight_log unavailable");
            return { results: weighIns, success: true, meta: { changes: 0 } };
          }
          throw new Error(`unexpected query: ${sql}`);
        },
        first: async () => data.user ?? null,
        run: async () => ({ results: [], success: true, meta: { changes: 1 } }),
      };
      return stmt;
    },
  });
};

describe("server reporting", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("computes the previous UTC month window", () => {
    expect(monthWindow(Date.UTC(2026, 0, 1, 1))).toEqual({
      start: "2025-12-01T00:00:00.000Z",
      end: "2026-01-01T00:00:00.000Z",
      yearMonth: "2025-12",
    });
    expect(monthWindow(Date.UTC(2024, 2, 15))).toEqual({
      start: "2024-02-01T00:00:00.000Z",
      end: "2024-03-01T00:00:00.000Z",
      yearMonth: "2024-02",
    });
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-03-01T05:00:00.000Z"));
    expect(monthWindow()).toEqual({
      start: "2026-02-01T00:00:00.000Z",
      end: "2026-03-01T00:00:00.000Z",
      yearMonth: "2026-02",
    });
  });

  it("builds a monthly report from sessions, sets, weigh-ins and streak", async () => {
    installDb({
      sessions: sessionRows,
      sets: setRows,
      days: dayRows,
      weighIns: weighInRows,
      user: { bodyweight: 80, bodyweight_unit: "kg" },
    });

    const report = await buildMonthlyReport("user-1", {
      start: "2026-01-01T00:00:00.000Z",
      end: "2026-02-01T00:00:00.000Z",
      yearMonth: "2026-01",
    });

    expect(report).toMatchObject({
      yearMonth: "2026-01",
      sessions: 2,
      trainedDays: 2,
      totalSets: 3,
      totalReps: 15,
      volumeKg: 554,
      totalMinutes: 120,
      streak: 2,
      weightStart: 176.4,
      weightEnd: 176,
      weightDelta: -0.4,
      weightUnit: "lbs",
    });
    expect(report.kcal).toBeGreaterThan(0);
  });

  it("falls back to empty weights and kg when optional data is missing", async () => {
    installDb({ weighInsFail: true, user: null });

    const report = await buildMonthlyReport("user-1", {
      start: "2026-01-01T00:00:00.000Z",
      end: "2026-02-01T00:00:00.000Z",
      yearMonth: "2026-01",
    });

    expect(report).toEqual({
      yearMonth: "2026-01",
      sessions: 0,
      trainedDays: 0,
      totalSets: 0,
      totalReps: 0,
      volumeKg: 0,
      totalMinutes: 0,
      kcal: 0,
      streak: 0,
      weightStart: null,
      weightEnd: null,
      weightDelta: null,
      weightUnit: "kg",
    });
  });

  it("handles sessions without timestamps, missing units and kilograms", async () => {
    installDb({
      sessions: [
        { id: "s1", started_at: null, completed_at: null },
        {
          id: "s2",
          started_at: "2026-01-10T10:00:00.000Z",
          completed_at: "2026-01-10T11:00:00.000Z",
        },
      ],
      sets: [
        { session_id: "s1", reps: 5, weight: 100, weight_unit: null, category: "strength", equipment: "barbell", name: "Squat" },
        { session_id: "s2", reps: 5, weight: 20, weight_unit: "kg", category: "strength", equipment: "dumbbell", name: "Curl" },
      ],
      days: [
        { completed_at: null },
        { completed_at: "2026-01" },
        { completed_at: "2026-01-31T10:00:00.000Z" },
      ],
      weighIns: [
        { weight: 80, unit: "kg", logged_at: "2026-01-01T08:00:00.000Z" },
        { weight: 81, unit: "kg", logged_at: "2026-01-31T08:00:00.000Z" },
      ],
      user: { bodyweight: 80, bodyweight_unit: null },
    });

    const report = await buildMonthlyReport("user-1", {
      start: "2026-01-01T00:00:00.000Z",
      end: "2026-02-01T00:00:00.000Z",
      yearMonth: "2026-01",
    });

    expect(report).toMatchObject({
      sessions: 2,
      trainedDays: 1,
      totalSets: 2,
      totalReps: 10,
      volumeKg: 600,
      totalMinutes: 60,
      streak: 1,
      weightStart: 80,
      weightEnd: 81,
      weightDelta: 1,
      weightUnit: "kg",
    });
    expect(typeof report.kcal).toBe("number");
  });

  it("skips the job when disabled or unconfigured", async () => {
    await expect(runMonthlyReports({ MONTHLY_REPORTS: "OFF" })).resolves.toEqual({ skipped: "disabled" });
    await expect(runMonthlyReports({})).resolves.toEqual({ skipped: "unconfigured" });
    await expect(
      runMonthlyReports({ MONTHLY_REPORTS: "on", RESEND_API_KEY: "key" }),
    ).resolves.toEqual({ skipped: "unconfigured" });
    expect(dbMock.listReportUsers).not.toHaveBeenCalled();
  });

  it("sends reports once per user and counts failures", async () => {
    dbMock.listReportUsers.mockResolvedValue([
      { id: "u1", email: "u1@example.com", name: "Alice", language: "en", theme: "rose" },
      { id: "u2", email: "", name: "No Email", language: "en", theme: "dark" },
      { id: "u3", email: "u3@example.com", name: "Already Sent", language: "en", theme: "dark" },
      { id: "u4", email: "u4@example.com", name: "Boom", language: "zh", theme: "forest" },
    ]);
    dbMock.hasMonthlyReport.mockImplementation(async (id: string) => id === "u3");
    dbMock.markMonthlyReportSent.mockResolvedValue(undefined);
    emailMock.sendMonthlyReport.mockImplementation(async ({ to }: { to: string }) => {
      if (to === "u4@example.com") throw new Error("smtp down");
    });
    installDb();

    const result = await runMonthlyReports(
      { MONTHLY_REPORTS: "on", RESEND_API_KEY: "key", REPORT_FROM_EMAIL: "reports@example.com" },
      Date.UTC(2026, 0, 1),
    );

    expect(result).toEqual({ sent: 1, failed: 1 });
    expect(emailMock.sendMonthlyReport).toHaveBeenCalledTimes(2);
    expect(emailMock.sendMonthlyReport).toHaveBeenCalledWith(
      expect.objectContaining({
        apiKey: "key",
        from: "reports@example.com",
        to: "u1@example.com",
        name: "Alice",
        language: "en",
        theme: "rose",
        yearMonth: "2025-12",
      }),
    );
    expect(dbMock.markMonthlyReportSent).toHaveBeenCalledTimes(1);
    expect(dbMock.markMonthlyReportSent).toHaveBeenCalledWith("u1", "2025-12");
    expect(console.error).toHaveBeenCalled();
  });

  it("uses the default name and language when the user has none", async () => {
    dbMock.listReportUsers.mockResolvedValue([
      { id: "u1", email: "u1@example.com", name: "", language: "", theme: "rose" },
    ]);
    dbMock.hasMonthlyReport.mockResolvedValue(false);
    dbMock.markMonthlyReportSent.mockResolvedValue(undefined);
    emailMock.sendMonthlyReport.mockResolvedValue(undefined);
    installDb();

    const result = await runMonthlyReports(
      { MONTHLY_REPORTS: "on", RESEND_API_KEY: "key", REPORT_FROM_EMAIL: "reports@example.com" },
      Date.UTC(2026, 0, 1),
    );

    expect(result).toEqual({ sent: 1, failed: 0 });
    expect(emailMock.sendMonthlyReport).toHaveBeenCalledWith(
      expect.objectContaining({ name: "there", language: "en" }),
    );
  });
});
