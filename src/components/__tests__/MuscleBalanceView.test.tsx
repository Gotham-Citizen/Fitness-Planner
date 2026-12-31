import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type {  ComponentProps } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { MuscleBalanceView } from "../organisms";

import "../../utils/i18n";

import type { Exercise, Session } from "../../types/index"

describe("MuscleBalanceView (part 1)", () => {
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
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("MuscleBalanceView missing sessions", () => {
it("renders when sessions are null", () => {
    const { container, unmount } = render(
      <MuscleBalanceView
        sessions={null as never}
        exercises={[]}
        user={{ id: "u1" } as never}
        onOpenStructural={vi.fn()}
      />,
    );
    expect(container.querySelector(".balance-view")).not.toBeNull();
    unmount();
  });
  });
});

describe("MuscleBalanceView (part 2)", () => {
const makeExercise = (id: string, name: string, target: string, category = "chest"): Exercise =>
  ({ id, name, target, category, equipment: "barbell" }) as Exercise;

beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })));
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
  document.body.innerHTML = "";
});

describe("MuscleBalanceView branches", () => {
const nowIso = new Date().toISOString();

const gluteExercise = makeExercise("g1", "Glute Bridge", "glutes", "legs");

const gluteSession = {
    id: "s1",
    completedAt: nowIso,
    startedAt: nowIso,
    listId: "l1",
    listName: "Glutes",
    bodyweight: 75,
    bodyweightUnit: "kg",
    sets: [
      {
        id: "set1",
        exercise_id: "g1",
        set_number: 1,
        reps: 10,
        weight: 100,
        weight_unit: "kg",
        rir: null,
        effort_scale: "rir",
      },
    ],
  } as Session;

beforeEach(() => {
    Object.defineProperty(Element.prototype, "scrollIntoView", {
      value: vi.fn(),
      configurable: true,
      writable: true,
    });
  });

const renderView = (props?: Partial<ComponentProps<typeof MuscleBalanceView>>) =>
    render(
      <MuscleBalanceView
        sessions={[gluteSession]}
        exercises={[gluteExercise]}
        user={{ id: "u1", gender: "female" } as never}
        onOpenStructural={vi.fn()}
        {...props}
      />,
    );

const clickMode = (name: string) => fireEvent.click(screen.getByRole("button", { name }));

it("changes the selected mode when the user swipes left on a small screen", () => {
    vi.stubGlobal("matchMedia", vi.fn(() => ({
      matches: true,
      media: "",
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(() => false),
    })));
    const { container } = renderView();
    const root = container.querySelector(".balance-mode-switch") as HTMLElement;
    Object.defineProperty(root, "clientWidth", { configurable: true, value: 400 });
    expect(screen.getByRole("button", { name: "Volume" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.pointerDown(root, { pointerId: 1, clientX: 300, clientY: 50, button: 0 });
    fireEvent.pointerMove(root, { pointerId: 1, clientX: 200, clientY: 50 });
    fireEvent.pointerMove(root, { pointerId: 1, clientX: 100, clientY: 50 });
    fireEvent.pointerUp(root, { pointerId: 1, clientX: 100, clientY: 50 });
    expect(screen.getByRole("button", { name: "Ready" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Volume" })).toHaveAttribute("aria-pressed", "false");
  });

it("switches every mode and shows the empty and strength states", () => {
    const { container } = renderView({ sessions: [], exercises: [], user: null });
    clickMode("Ready");
    expect(container.querySelectorAll(".recovery-row").length).toBeGreaterThan(0);
    clickMode("Recovering");
    expect(container.querySelector(".balance-empty")).toBeInTheDocument();
    clickMode("Fatigue");
    expect(container.querySelector(".balance-empty")).toBeInTheDocument();
    clickMode("Strength");
    expect(container.querySelector(".hm-strength")).toBeInTheDocument();
    expect(container.querySelector(".hm-legend.hm-strength")).toBeInTheDocument();
    clickMode("Volume");
    expect(container.querySelector(".hm-legend.hm-volume")).toBeInTheDocument();
  });

const activeLayer = (container: HTMLElement) =>
    container.querySelector(".crossfade-layer.is-in") as HTMLElement;

it("auto-selects the back side when only back muscles are recovering and flips sides", () => {
    const { container } = renderView();
    clickMode("Recovering");
    const flip = screen.getByRole("button", { name: /front view/i });
    expect(flip).toBeInTheDocument();
    expect(activeLayer(container).querySelectorAll(".recovery-row")).toHaveLength(1);
    fireEvent.click(flip);
    expect(screen.getByRole("button", { name: /back view/i })).toBeInTheDocument();
    expect(activeLayer(container).querySelector(".balance-empty")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /back view/i }));
    expect(activeLayer(container).querySelectorAll(".recovery-row")).toHaveLength(1);
  });

it("selects and deselects rows and scrolls the selected row into view", async () => {
    const scrollSpy = vi.fn();
    Element.prototype.scrollIntoView = scrollSpy;
    const { container } = renderView({ gender: "male" });
    const volumeRows = activeLayer(container).querySelectorAll(".recovery-row-button");
    fireEvent.click(volumeRows[0] as HTMLElement);
    fireEvent.click(volumeRows[1] as HTMLElement);
    await waitFor(() => expect(scrollSpy).toHaveBeenCalled());

    clickMode("Ready");
    await waitFor(() =>
      expect(activeLayer(container).querySelector(".recovery-row.is-ready")).not.toBeNull(),
    );
    const readyRow = activeLayer(container).querySelector(".recovery-row") as HTMLElement;
    const readyButton = readyRow.querySelector(".recovery-row-button") as HTMLElement;
    fireEvent.click(readyButton);
    await waitFor(() => expect(readyRow).toHaveClass("is-selected"));
    fireEvent.click(readyButton);
    await waitFor(() => expect(readyButton).toHaveAttribute("aria-pressed", "false"));
    expect(readyRow).not.toHaveClass("is-selected");
  });

it("drops a selected muscle when no rows remain visible in another mode", async () => {
    const { container } = renderView();
    clickMode("Recovering");
    await waitFor(() =>
      expect(activeLayer(container).querySelectorAll(".recovery-row")).toHaveLength(1),
    );
    fireEvent.click(activeLayer(container).querySelector(".recovery-row-button") as HTMLElement);
    clickMode("Fatigue");
    await waitFor(() =>
      expect(activeLayer(container).querySelector(".balance-empty")).toBeInTheDocument(),
    );
    expect(activeLayer(container).querySelector(".recovery-row")).toBeNull();
  });
  });
});
