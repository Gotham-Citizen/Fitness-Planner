import { render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { RankBadge } from "../organisms/WorkoutSummaryView/RankBadge";
import { formatDate, formatNum, formatWeight, tierClass } from "../organisms/WorkoutSummaryView/summaryFormat";

import "../../utils/i18n";

const mediaQuery = (matches: boolean) => ({
  matches,
  media: "",
  onchange: null,
  addListener: vi.fn(),
  removeListener: vi.fn(),
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
  dispatchEvent: vi.fn(() => false),
});

const stubMatchMedia = ({ small = false }: { small?: boolean } = {}) => {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => {
      if (query.includes("max-width: 900px")) return mediaQuery(small);
      if (query.includes("max-width")) return mediaQuery(false);
      return mediaQuery(true);
    }),
  );
};

beforeEach(() => {
  stubMatchMedia();
  vi.stubGlobal("ResizeObserver", class {
    observe = vi.fn();
    disconnect = vi.fn();
    unobserve = vi.fn();
  });
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("WorkoutSummary helpers", () => {
it("formats summary values and rank badges", () => {
    expect(formatDate(null)).toBe("");
    expect(formatDate("2026-12-20T11:00:00.000Z", "en")).toBeTruthy();
    expect(formatNum(Number.NaN)).toBe("—");
    expect(formatNum(1234.5, "en")).toBeTruthy();
    expect(formatWeight(Number.NaN, false)).toBe("—");
    expect(formatWeight(100, true)).toBe(220.5);
    expect(formatWeight(100, false)).toBe(100);
    expect(tierClass(null)).toBe("rank-badge is-unranked");
    expect(tierClass("Grand Master")).toBe("rank-badge is-grandmaster");

    const { container, rerender } = render(<RankBadge rank={null} inLbs={false} />);
    expect(container).toBeEmptyDOMElement();
    rerender(
      <RankBadge
        rank={{ tier: "Unranked", gender: "male", nextAt: 50, progress: 0 }}
        inLbs={false}
      />,
    );
    expect(container).toBeEmptyDOMElement();
    rerender(
      <RankBadge
        rank={{ tier: "Gold", gender: "female", nextAt: 100, progress: 0.5, tableLabel: "Squat" }}
        inLbs
        prefix="♀"
      />,
    );
    expect(container.querySelector(".rank-gender-tag")).toHaveTextContent("♀");
    expect(container.querySelector(".rank-badge")).toHaveTextContent("Gold");
    expect(container.querySelector(".rank-progress-label")).toHaveTextContent("50%");
    rerender(
      <RankBadge
        rank={{ tier: "Gold", gender: "male", nextAt: null, progress: 1 }}
        inLbs={false}
      />,
    );
    expect(container.querySelector(".rank-progress-label")).toBeNull();
  });
  });
