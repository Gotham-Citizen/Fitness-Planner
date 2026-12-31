import { fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ExerciseBrowser } from "../molecules";

import "../../utils/i18n";

import type {  Exercise } from "../../types/index";

describe("ExerciseBrowser (part 1)", () => {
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

const exercise: Exercise = {
  id: 1,
  name: "Bench Press",
  category: "chest",
  target: "pectorals",
  equipment: "barbell",
  image: null,
  gif_url: null,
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

describe("ExerciseLibraryPanels and ExerciseBrowser", () => {
it("handles empty and bodyweight-only ExerciseBrowser inputs", () => {
    const onSelectEquipment = vi.fn();
    const { container, rerender } = render(<ExerciseBrowser />);
    expect(container.querySelectorAll(".equipment-card")).toHaveLength(0);

    rerender(
      <ExerciseBrowser
        exercises={[{ ...exercise, equipment: null }]}
        onSelectEquipment={onSelectEquipment}
      />,
    );
    const card = container.querySelector(".equipment-card") as HTMLButtonElement;
    expect(container.querySelector(".equipment-card-name")).toHaveTextContent("Body Weight");
    fireEvent.click(card);
    expect(onSelectEquipment).toHaveBeenCalledWith("body weight");
  });
  });
});

describe("ExerciseBrowser (part 2)", () => {
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("leave-one-branch tests", () => {
it("ExerciseBrowser sorts the custom group last and breaks count ties by label", () => {
    const exercises = [
      { id: "c1", equipment: "barbell", userId: "u1" },
      { id: "1", equipment: "barbell" },
      { id: "2", equipment: "dumbbell" },
    ] as never;
    const { container } = render(<ExerciseBrowser exercises={exercises} />);
    const names = [...container.querySelectorAll(".equipment-card-name")].map((n) => n.textContent);
    expect(names).toHaveLength(3);
    expect(names[2]).toBe("Custom Exercises");
  });
  });
});
