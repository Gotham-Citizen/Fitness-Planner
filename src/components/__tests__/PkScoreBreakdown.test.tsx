import { render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PkScoreBreakdown } from "../molecules";

import "../../utils/i18n";

vi.mock("../atoms/HoldToDeleteButton/HoldToDeleteButton", () => ({
  HoldToDeleteButton: ({
    onConfirm,
    ariaLabel,
    children,
  }: {
    onConfirm?: () => unknown;
    ariaLabel?: string;
    children?: React.ReactNode;
  }) => (
    <button type="button" aria-label={ariaLabel} onClick={() => void onConfirm?.()}>
      {children}
    </button>
  ),
}));

describe("PkScoreBreakdown (part 1)", () => {
const matchMediaMock = (matches = false) => vi.fn(() => ({
  matches,
  media: "",
  onchange: null,
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
  addListener: vi.fn(),
  removeListener: vi.fn(),
  dispatchEvent: vi.fn(() => false),
}));

beforeEach(() => {
  vi.stubGlobal("matchMedia", matchMediaMock());
  vi.stubGlobal("requestAnimationFrame", vi.fn((cb: FrameRequestCallback) => { cb(0); return 0; }));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("PkScoreBreakdown missing names and one-sided exercises", () => {
it("renders fallback labels for unnamed or one-sided exercises", () => {
    const result = {
      breakdown: {
        u1: {
          durationMs: 0,
          totalVolumeKg: 0,
          exercises: [
            { exerciseId: "1", name: "", points: 10, estimated1RmKg: 0, volumeKg: 0 },
            { exerciseId: "2", name: "Squat", points: 5, estimated1RmKg: 100, volumeKg: 300 },
          ],
        },
        u2: {
          durationMs: 0,
          totalVolumeKg: 0,
          exercises: [
            { exerciseId: "2", name: "Squat B", points: 8, estimated1RmKg: 90, volumeKg: 200 },
            { exerciseId: "3", name: "", points: 2, estimated1RmKg: 0, volumeKg: 0 },
          ],
        },
      },
    };
    render(<PkScoreBreakdown result={result as never} self={{ id: "u1", name: "Ada" }} opponent={{ id: "u2", name: "Bob" }} />);
    expect(document.querySelectorAll(".pk-breakdown-list li")).toHaveLength(3);
    expect(document.querySelector(".pk-breakdown-list")?.textContent).toContain("?");
    expect(document.querySelectorAll(".pk-breakdown-points.is-empty")).toHaveLength(2);
  });
  });
});

describe("PkScoreBreakdown (part 2)", () => {
const result = {
  breakdown: {
    u1: {
      durationMs: 600000,
      totalVolumeKg: 1000,
      exercises: [
        { exerciseId: "1", name: "Bench Press", points: 12.4, estimated1RmKg: 80, volumeKg: 500 },
      ],
    },
    u2: {
      durationMs: 900000,
      totalVolumeKg: 1200,
      exercises: [
        { exerciseId: "1", name: "Bench Press", points: 14.6, estimated1RmKg: 85, volumeKg: 600 },
        { exerciseId: "2", name: "Push Up", points: 3 },
      ],
    },
  },
};

beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(() => ({
    matches: false,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })));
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

describe("PkScoreBreakdown", () => {
it("renders both sides, merges exercises and shows empty cells", () => {
    render(<PkScoreBreakdown result={result as never} self={{ id: "u1", name: "Ada" }} opponent={{ id: "u2", name: "Bob" }} />);
    expect(document.querySelector(".pk-breakdown")).toBeInTheDocument();
    expect(document.querySelectorAll(".pk-breakdown-list li")).toHaveLength(2);
    expect(document.querySelector(".pk-breakdown-table")).toHaveTextContent("Bob");
    const empties = document.querySelectorAll(".pk-breakdown-points.is-empty");
    expect(empties.length).toBeGreaterThan(0);
    const details = [...document.querySelectorAll(".pk-breakdown-detail")];
    expect(details.some((detail) => detail.textContent?.includes("—"))).toBe(true);
  });

it("returns nothing when a side or breakdown is missing", () => {
    const { container, rerender } = render(
      <PkScoreBreakdown result={null} self={{ id: "u1" }} opponent={{ id: "u2" }} />,
    );
    expect(container).toBeEmptyDOMElement();
    rerender(<PkScoreBreakdown result={result as never} self={{ name: "Ada" }} opponent={{ id: "u2" }} />);
    expect(container).toBeEmptyDOMElement();
    rerender(<PkScoreBreakdown result={{ breakdown: {} } as never} self={{ id: "u1" }} opponent={{ id: "u2" }} />);
    expect(container).toBeEmptyDOMElement();
    rerender(<PkScoreBreakdown result={result as never} self={{ id: "u1" }} opponent={{ name: "Bob" }} />);
    expect(container).toBeEmptyDOMElement();
  });

it("handles a match with no exercises or points", () => {
    const empty = {
      breakdown: {
        u1: { durationMs: 0, totalVolumeKg: 0, exercises: [] },
        u2: { durationMs: 0, totalVolumeKg: 0, exercises: [] },
      },
    };
    render(<PkScoreBreakdown result={empty as never} self={{ id: "u1" }} opponent={{ id: "u2", name: "Bob" }} />);
    expect(document.querySelector(".pk-breakdown-exercises")).toBeNull();
    expect(document.querySelector(".pk-breakdown-note")).toBeInTheDocument();
  });
  });
});
