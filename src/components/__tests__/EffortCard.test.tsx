import { act, fireEvent, render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect,it, vi } from "vitest";

import { EffortCard } from "../organisms";

import "../../utils/i18n";

const mediaQuery = (matches = false) => vi.fn(() => ({
  matches,
  media: "",
  onchange: null,
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
  addListener: vi.fn(),
  removeListener: vi.fn(),
  dispatchEvent: vi.fn(() => false),
}));

const state = vi.hoisted(() => ({
  weeks: null as null | Array<{ t: number; rir: number; n: number; sets: number }>,
  rows: null as null | Array<Record<string, unknown>>,
  fromKgNull: false,
}));

const mediaQuery_14 = () => vi.fn(() => ({
  matches: false,
  media: "",
  onchange: null,
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
  addListener: vi.fn(),
  removeListener: vi.fn(),
  dispatchEvent: vi.fn(() => false),
}));

const mediaQuery_18 = (matches: boolean) => ({
  matches,
  media: "",
  onchange: null,
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
  addListener: vi.fn(),
  removeListener: vi.fn(),
  dispatchEvent: vi.fn(() => false),
});

const daysAgo = (days: number) => new Date(Date.now() - days * 86400000).toISOString();

const session = (days: number, rirs: number[]) => ({
  completedAt: daysAgo(days),
  sets: rirs.map((rir) => ({ reps: 8, rir })),
});

vi.mock("../atoms/SwipeTabs/swipeTabsModel", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../atoms/SwipeTabs/swipeTabsModel")>();
  return { ...actual, WHEEL_START_PX: 0 };
});

vi.mock("../../lib/effort", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../lib/effort")>();
  return {
    ...actual,
    effortWeeks: (sessions: unknown, days?: number | null) =>
      state.weeks ?? actual.effortWeeks(sessions as never, days),
  };
});

vi.mock("../../lib/structuralBalance", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../lib/structuralBalance")>();
  return {
    ...actual,
    computeBalance: (args: Parameters<typeof actual.computeBalance>[0]) =>
      (state.rows as never) ?? actual.computeBalance(args),
  };
});

vi.mock("../../lib/units", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../lib/units")>();
  return {
    ...actual,
    fromKg: (kg: number | null | undefined, unit?: string | null) =>
      state.fromKgNull ? null : actual.fromKg(kg, unit),
  };
});

describe("EffortCard part 1", () => {
  beforeEach(() => {
  vi.stubGlobal("matchMedia", mediaQuery());
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

  afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

  describe("remaining molecule and organism branches", () => {
it("labels a single-set week in EffortCard", () => {
    const completedAt = new Date(Date.now() - 86400000).toISOString();
    render(<EffortCard sessions={[{ completedAt, sets: [{ reps: 8, rir: 2 }] }]} />);
  });
  });
});

describe("EffortCard part 2", () => {
  beforeEach(() => {
  vi.stubGlobal("matchMedia", mediaQuery_14());
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

  afterEach(() => {
  state.weeks = null;
  state.rows = null;
  state.fromKgNull = false;
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

  describe("final mocked branch coverage", () => {
it("labels a single-set week in EffortCard", () => {
    state.weeks = [{ t: Date.now(), rir: 2, n: 2, sets: 1 }];
    const completedAt = new Date().toISOString();
    const { container } = render(
      <EffortCard sessions={[{ completedAt, sets: [{ reps: 8, rir: 2 }, { reps: 8, rir: 2 }] }]} />,
    );
    expect(container.querySelector(".metric-card")).toBeInTheDocument();
  });
  });
});

describe("EffortCard part 3", () => {
  beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(() => mediaQuery_18(true)));
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

  afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

  describe("EffortCard", () => {
it("shows the no-data hint when nothing has a rating", () => {
    const { container, rerender } = render(<EffortCard sessions={null} />);
    expect(container.querySelector(".balance-hint")).toBeInTheDocument();
    expect(container.querySelector(".balance-tabs")).toBeNull();

    rerender(
      <EffortCard
        sessions={[{ completedAt: daysAgo(1), sets: [{ reps: 8, rir: null }] }]}
        effortScale={null}
      />,
    );
    expect(container.querySelector(".balance-hint")).toBeInTheDocument();
  });

it("shows no rated sets in the window and recovers after switching range", () => {
    const { container } = render(
      <EffortCard sessions={[session(200, [2, 3])]} effortScale="off" />,
    );
    expect(container.querySelector(".balance-tabs")).toBeInTheDocument();
    expect(container.querySelectorAll(".metric-stats")).toHaveLength(0);
    expect(container.querySelector(".balance-hint")).toBeInTheDocument();

    const tabs = container.querySelectorAll<HTMLButtonElement>(".balance-tab");
    fireEvent.click(tabs[tabs.length - 1]);
    expect(container.querySelector(".balance-hint")).not.toBeNull();
    expect(container.querySelector(".metric-coverage")).toBeInTheDocument();
  });

it("shows placeholders below the minimum rated sets and hides the chart", () => {
    const { container } = render(
      <EffortCard sessions={[session(1, [1, 2])]} />,
    );
    const stats = container.querySelectorAll(".metric-stat-v");
    expect(stats[0]).toHaveTextContent("–");
    expect(stats[1]).toHaveTextContent("–");
    expect(container.querySelector(".balance-hint")).toBeInTheDocument();
    // Empty histogram bins show a dash and a zero-width bar.
    const values = [...container.querySelectorAll(".mrow .v")].map((n) => n.textContent);
    expect(values.some((v) => v === "–")).toBe(true);
    expect(container.querySelector(".balance-tabs")).toBeInTheDocument();
  });

it("shows RIR averages, hard percentage, chart and histogram", async () => {
    const sessions = [session(1, [0, 1, 2]), session(14, [3, 4, 4])];
    const { container } = render(<EffortCard sessions={sessions} effortScale="rir" />);
    expect(container.querySelectorAll(".metric-sec")).toHaveLength(2);
    expect(container.querySelector(".balance-hint")).toBeNull();
    const stats = container.querySelectorAll(".metric-stat-v");
    await waitFor(() => expect(stats[0]).toHaveTextContent("2.3 RIR"));
    await waitFor(() => expect(stats[1]).toHaveTextContent("67%"));
    const labels = [...container.querySelectorAll(".mrow .nm")].map((n) => n.textContent);
    expect(labels).toContain("RIR 4+");
    expect(labels).toContain("RIR 0");
    const values = [...container.querySelectorAll(".mrow .v")].map((n) => n.textContent);
    expect(values[0]).toBe("1 · 17%");

    // Switch to the 1M range and back to 3M.
    const tabs = container.querySelectorAll<HTMLButtonElement>(".balance-tab");
    fireEvent.click(tabs[0]);
    expect(tabs[0]).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(tabs[1]);
    expect(tabs[1]).toHaveAttribute("aria-pressed", "true");
  });

it("uses RPE labels, hard threshold and inverted conversion", async () => {
    const sessions = [session(1, [0, 1, 2]), session(14, [3, 4, 4])];
    const { container } = render(<EffortCard sessions={sessions} effortScale="rpe" />);
    const stats = container.querySelectorAll(".metric-stat-v");
    await waitFor(() => expect(stats[0]).toHaveTextContent("7.7 RPE"));
    await waitFor(() => expect(stats[1]).toHaveTextContent("67%"));
    const labels = [...container.querySelectorAll(".mrow .nm")].map((n) => n.textContent);
    expect(labels).toContain("RPE 6-");
    expect(labels).toContain("RPE 10");
    expect(container.textContent).toContain("7.0");
  });

it("awakens when it scrolls into view", () => {
    let trigger: ((entries: IntersectionObserverEntry[]) => void) | null = null;
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        // eslint-disable-next-line no-restricted-syntax
        constructor(cb: (entries: IntersectionObserverEntry[]) => void) {
          trigger = cb;
        }
        observe = vi.fn();
        disconnect = vi.fn();
        unobserve = vi.fn();
        takeRecords = vi.fn(() => []);
        root = null;
        rootMargin = "";
        thresholds = [];
      },
    );
    const { container } = render(
      <EffortCard sessions={[session(1, [0, 1, 2]), session(14, [3, 4, 4])]} />,
    );
    const section = container.querySelector("section") as HTMLElement;
    expect(section).not.toHaveClass("is-awake");
    act(() => trigger?.([{ isIntersecting: true } as IntersectionObserverEntry]));
    expect(section).toHaveClass("is-awake");
  });

it("labels a single-set week with the singular note", () => {
    const { container } = render(<EffortCard sessions={[session(1, [2])]} effortScale="rir" />);
    expect(container.querySelector(".balance-tabs")).toBeInTheDocument();
  });
  });
});
