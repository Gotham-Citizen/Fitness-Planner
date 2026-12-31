import { fireEvent, render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { EditWorkoutRow } from "../organisms/EditWorkoutView/EditWorkoutRow";

import "../../utils/i18n";

import type { Exercise, WorkoutListExercise } from "../../types/index"

describe("EditWorkoutRow (part 1)", () => {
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

describe("EditWorkoutRow prescription and effort-off branches", () => {
it("shows the empty sets placeholder and an off effort button", () => {
    const ex = {
      id: "e1",
      name: "Squat",
      image: null,
      gif_url: null,
      category: "legs",
      restEnabled: true,
      restSecs: 60,
      rirEnabled: false,
      prescribedSets: null,
      prescribedReps: "8",
    } as never;
    const { container } = render(
      <ul>
        <EditWorkoutRow
          ex={ex}
          index={0}
          total={1}
          lifted={false}
          offset={0}
          dragProps={{}}
          effortOff={false}
          effortScale="rir"
          editingRestId={null}
          onMove={vi.fn()}
          onRequestRemove={vi.fn()}
          onToggleRir={vi.fn()}
          onOpenRest={vi.fn()}
        />
      </ul>,
    );
    expect(container.querySelector(".edit-workout-rx")).toBeInTheDocument();
    const toggle = container.querySelector(".rir-toggle") as HTMLElement;
    expect(toggle).not.toHaveClass("is-on");
    expect(toggle).toHaveAttribute("aria-pressed", "false");
  });
  });
});

describe("EditWorkoutRow (part 2)", () => {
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

const listExercise = (overrides: Partial<WorkoutListExercise> = {}): WorkoutListExercise => ({
  ...exercise,
  restSecs: 90,
  restEnabled: true,
  rirEnabled: true,
  prescribedSets: 3,
  prescribedReps: "6-8",
  ...overrides,
});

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

describe("EditWorkoutView", () => {
it("stops pointer-down on the remove button and removes from the swipe row", () => {
    const onRequestRemove = vi.fn();
    const ex = listExercise({});
    const { container } = render(
      <ul>
        <EditWorkoutRow
          ex={ex}
          index={0}
          total={1}
          offset={0}
          dragProps={{}}
          lifted={false}
          effortOff={false}
          effortScale="rir"
          editingRestId={null}
          onMove={vi.fn()}
          onRequestRemove={onRequestRemove}
          onToggleRir={vi.fn()}
          onOpenRest={vi.fn()}
        />
      </ul>,
    );
    const row = container.querySelector(".edit-workout-row") as HTMLElement;
    fireEvent.pointerDown(row.querySelector(".edit-workout-row-remove") as HTMLElement);
    fireEvent.click(row.querySelector(".edit-workout-row-remove") as HTMLElement);
    expect(onRequestRemove).toHaveBeenCalledWith(ex);
  });
it("asks to remove the row when the swipe action is tapped", async () => {
    const onRequestRemove = vi.fn();
    const ex = listExercise({});
    const { container } = render(
      <ul>
        <EditWorkoutRow
          ex={ex}
          index={0}
          total={1}
          offset={0}
          dragProps={{}}
          lifted={false}
          effortOff={false}
          effortScale="rir"
          editingRestId={null}
          onMove={vi.fn()}
          onRequestRemove={onRequestRemove}
          onToggleRir={vi.fn()}
          onOpenRest={vi.fn()}
        />
      </ul>,
    );
    fireEvent.click(container.querySelector(".swipe-row-action__button") as HTMLElement);
    await waitFor(() => expect(onRequestRemove).toHaveBeenCalledWith(ex));
  });
it("renders EditWorkoutRow props directly with drag state", () => {
    const onMove = vi.fn();
    const onRequestRemove = vi.fn();
    const onToggleRir = vi.fn();
    const onOpenRest = vi.fn();
    const ex = listExercise({ restEnabled: true, restSecs: 45, rirEnabled: true });
    const { container, rerender } = render(
      <ul>
        <EditWorkoutRow
          ex={ex}
          index={1}
          total={3}
          lifted
          offset={12}
          dragProps={{ "data-drag-handle": true, onPointerDown: vi.fn() }}
          effortOff={false}
          effortScale="rir"
          leaving
          editingRestId={ex.id}
          onMove={onMove}
          onRequestRemove={onRequestRemove}
          onToggleRir={onToggleRir}
          onOpenRest={onOpenRest}
        />
      </ul>,
    );
    const row = container.querySelector(".edit-workout-row") as HTMLElement;
    expect(row).toHaveClass("is-lifted", "is-leaving");
    expect(row.style.transform).toContain("translateY(12px)");
    expect(row.querySelector(".rest-time-display")).toHaveAttribute("aria-expanded", "true");
    fireEvent.click(row.querySelector(".rest-time-display") as HTMLElement);
    fireEvent.click(row.querySelector(".rir-toggle") as HTMLElement);
    fireEvent.click(row.querySelector(".edit-workout-row-remove") as HTMLElement);
    expect(onOpenRest).toHaveBeenCalledWith(ex);
    expect(onToggleRir).toHaveBeenCalledWith(ex);
    expect(onRequestRemove).toHaveBeenCalledWith(ex);
    const up = row.querySelector('.reorder-controls-btn[data-move="up"] button') as HTMLElement;
    fireEvent.click(up);
    expect(onMove).toHaveBeenCalledWith(1, -1);

    rerender(
      <ul>
        <EditWorkoutRow
          ex={{ ...ex, image: null, gif_url: null }}
          index={0}
          total={3}
          lifted={false}
          offset={0}
          dragProps={{}}
          effortOff
          effortScale="rir"
          editingRestId={null}
          onMove={onMove}
          onRequestRemove={onRequestRemove}
          onToggleRir={onToggleRir}
          onOpenRest={onOpenRest}
        />
      </ul>,
    );
    expect(container.querySelector(".edit-workout-row .edit-workout-rir")).toBeNull();
    expect(container.querySelector(".workout-exercise-placeholder")?.textContent).toContain("💪");
  });
  });
});
