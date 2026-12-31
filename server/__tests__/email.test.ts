// @vitest-environment node

import { afterEach, describe, expect, it, vi } from "vitest";

import { monthLabel, paletteForTheme, sendMonthlyReport } from "../email";
import type {  MonthlyReport } from "../email";

const baseReport: MonthlyReport = {
  yearMonth: "2026-01",
  sessions: 5,
  trainedDays: 4,
  totalSets: 60,
  totalReps: 720,
  volumeKg: 12345,
  totalMinutes: 300,
  kcal: 2200,
  streak: 3,
  weightStart: 80,
  weightEnd: 79,
  weightDelta: -1,
  weightUnit: "kg",
};

const baseInput = {
  apiKey: "re_test_key",
  from: "reports@example.com",
  to: "user@example.com",
  name: "Alice <script>",
  language: "en",
  theme: "rose",
  yearMonth: "2026-01",
  report: baseReport,
};

describe("server email report", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("returns known theme palettes and falls back to dark", () => {
    expect(paletteForTheme("dark").accent).toBe("#8fb6ff");
    expect(paletteForTheme("LIGHT").accent).toBe("#b05018");
    expect(paletteForTheme("forest").accent).toBe("#8fe3b4");
    expect(paletteForTheme("violet").accent).toBe("#5f45b5");
    expect(paletteForTheme("rose").accent).toBe("#f78fa7");
    expect(paletteForTheme("iron").accent).toBe("#c0335e");
    expect(paletteForTheme("unknown")).toEqual(paletteForTheme("dark"));
    expect(paletteForTheme(null)).toEqual(paletteForTheme("dark"));
  });

  it("formats month labels for each language with English fallback", () => {
    expect(monthLabel("2026-01", "en")).toBe("January 2026");
    expect(monthLabel("2026-01", "zh")).toContain("2026");
    expect(monthLabel("2026-01", "es")).toContain("2026");
    expect(monthLabel("2026-01", "unknown")).toBe("January 2026");
    expect(monthLabel("2026-01", undefined)).toBe("January 2026");
  });

  it("sends a themed HTML email with escaped user text", async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    await sendMonthlyReport(baseInput);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.resend.com/emails");
    expect(init.method).toBe("POST");
    expect(init.headers).toEqual({
      Authorization: "Bearer re_test_key",
      "Content-Type": "application/json",
    });
    const body = JSON.parse(String(init.body)) as { from: string; to: string; subject: string; html: string };
    expect(body.from).toBe("reports@example.com");
    expect(body.to).toBe("user@example.com");
    expect(body.subject).toBe("Your January 2026 workout report");
    expect(body.html).toContain("Hi Alice &lt;script&gt;,");
    expect(body.html).toContain("#f78fa7");
    expect(body.html).toContain("-1 kg");
    expect(body.html).toContain("12,345 kg");
    expect(body.html).not.toContain("No workouts logged");
  });

  it("includes the empty-month note and dash when there is no weight change", async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    await sendMonthlyReport({
      ...baseInput,
      language: "zh",
      theme: "forest",
      report: {
        ...baseReport,
        sessions: 0,
        weightDelta: null,
        weightStart: null,
        weightEnd: null,
      },
    });

    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    const body = JSON.parse(String(init.body)) as { subject: string; html: string };
    expect(body.subject).toContain("2026");
    expect(body.html).toContain("本月还没有训练记录");
    expect(body.html).toContain("—");
    expect(body.html).toContain("#8fe3b4");
  });

  it("marks a positive weight change with a plus sign", async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    await sendMonthlyReport({
      ...baseInput,
      report: { ...baseReport, weightDelta: 2 },
    });

    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    const body = JSON.parse(String(init.body)) as { html: string };
    expect(body.html).toContain("+2 kg");
  });

  it("leaves an undefined greeting name empty instead of rendering a placeholder", async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    await sendMonthlyReport({
      ...baseInput,
      name: undefined as unknown as string,
    });

    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    const body = JSON.parse(String(init.body)) as { html: string };
    expect(body.html).toContain("Hi ,");
    expect(body.html).not.toContain("{{name}}");
  });

  it("throws when the Resend API rejects the request", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("nope", { status: 500 })));
    await expect(sendMonthlyReport(baseInput)).rejects.toThrow("Resend request failed (500)");
  });
});
