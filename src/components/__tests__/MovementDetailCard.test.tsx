import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { MovementDetailCard } from "../molecules";

import "../../utils/i18n";

import type {  Exercise } from "../../types/index";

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

describe("MovementDetailCard (part 1)", () => {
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
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("MovementDetailCard prescription fallbacks", () => {
it("renders the dash for missing sets and blank reps", () => {
    const base = { id: "1", name: "Squat", category: "legs", target: "quads", equipment: "barbell" };
    const repsOnly = render(
      <MovementDetailCard exercise={{ ...base, prescribedReps: "8" } as unknown as Exercise} />,
    );
    expect(repsOnly.container.querySelector(".session-exercise-rx")).toBeInTheDocument();
    repsOnly.unmount();

    const setsOnly = render(
      <MovementDetailCard exercise={{ ...base, prescribedSets: 3 } as unknown as Exercise} />,
    );
    expect(setsOnly.container.querySelector(".session-exercise-rx")).toBeInTheDocument();
  });
  });
});

describe("MovementDetailCard (part 2)", () => {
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

describe("MovementDetailCard", () => {
it("shows prescription, instructions, children and image fallback", () => {
    const exercise = {
      id: "1",
      name: "Bench Press",
      gif_url: "https://cdn.example/bench.gif",
      prescribedSets: 3,
      prescribedReps: "8-10",
      instruction_steps: { en: ["Step one", "Step two"] },
    } as never;
    render(
      <MovementDetailCard exercise={exercise}>
        <div data-testid="child" />
      </MovementDetailCard>,
    );
    expect(document.querySelector(".movement-detail-title")).toBeInTheDocument();
    expect(document.querySelector(".session-exercise-rx")).toBeInTheDocument();
    expect(document.querySelectorAll(".instruction-step")).toHaveLength(2);
    expect(screen.getByTestId("child")).toBeInTheDocument();

    const img = document.querySelector(".movement-detail-gif") as HTMLImageElement;
    fireEvent.error(img);
    expect(img.dataset.fallback).toBe("1");
    expect(img.src).toContain("bench.gif");
    fireEvent.error(img);
    expect(img.style.display).toBe("none");
  });

it("shows prose, empty instructions and the placeholder", () => {
    const prose = { id: "2", name: "Push Up", instructions: "Do push ups" } as never;
    const { unmount } = render(<MovementDetailCard exercise={prose} />);
    expect(document.querySelector(".movement-detail-instructions p")).toHaveTextContent("Do push ups");
    unmount();

    const empty = { id: "3", name: "Squat" } as never;
    render(<MovementDetailCard exercise={empty} />);
    expect(document.querySelector(".movement-detail-placeholder")).toBeInTheDocument();
    expect(document.querySelector(".movement-detail-empty")).toBeInTheDocument();
  });

it("handles image failure without a raw fallback URL", () => {
    const exercise = { id: "4", name: "Row", gif_url: "/row.gif" } as never;
    render(<MovementDetailCard exercise={exercise} />);
    const img = document.querySelector(".movement-detail-gif") as HTMLImageElement;
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:row");
    fireEvent.error(img);
    expect(img.dataset.fallback).toBe("1");
  });
  });
});
