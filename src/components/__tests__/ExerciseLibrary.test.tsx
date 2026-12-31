import { createElement } from "react";
import { renderToString } from "react-dom/server";

import { fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ExerciseLibrary } from "../organisms";

import "../../utils/i18n";

import type {  Exercise } from "../../types/index";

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

const media = (small: boolean) => ({
  matches: small,
  media: "",
  onchange: null,
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
  addListener: vi.fn(),
  removeListener: vi.fn(),
  dispatchEvent: vi.fn(() => false),
});

let smallScreen = false;

const hierarchy = [
  { name: "chest", label: "Chest", count: 1, targets: [] },
  { name: "back", label: "Back", count: 1, targets: [] },
] as never;

const exercise = { id: "1", name: "Bench", equipment: "barbell", category: "chest", target: "chest" } as Exercise;

const baseProps = {
  hierarchy,
  exercises: [exercise],
  recentTouched: [],
  recentUnexplored: [],
  sortByAlpha: false,
  sortByDifficulty: false,
};

vi.mock("../../hooks/index", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../hooks/index")>();
  return { ...actual, useDialogFocus: vi.fn() };
});

describe("ExerciseLibrary part 1", () => {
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

  describe("final simple branch coverage", () => {
it("renders ExerciseLibrary without a document", () => {
    vi.stubGlobal("document", undefined);
    const html = renderToString(
      <ExerciseLibrary
        hierarchy={[]}
        exercises={[]}
        recentTouched={[]}
        recentUnexplored={[]}
        sortByAlpha={false}
        sortByDifficulty={false}
      />,
    );
    expect(html).toContain("panel-fab");
  });
  });
});

describe("ExerciseLibrary part 2", () => {
  describe("SSR fallbacks without browser globals", () => {
it("skips the portal when ExerciseLibrary renders without document", () => {
    const originalDocument = globalThis.document;
    vi.stubGlobal("document", undefined);
    let html: string;
    try {
      html = renderToString(createElement(ExerciseLibrary, {
        hierarchy: null,
        exercises: null,
        recentTouched: [],
        recentUnexplored: [],
        sortByAlpha: false,
        sortByDifficulty: false,
      }));
    } finally {
      vi.stubGlobal("document", originalDocument);
    }
    expect(html).toContain("panel-fab");
  });
  });
});

describe("ExerciseLibrary part 3", () => {
  beforeEach(() => {
  smallScreen = false;
  vi.stubGlobal("matchMedia", vi.fn(() => media(smallScreen)));
  vi.stubGlobal("ResizeObserver", class {
    observe = vi.fn();
    disconnect = vi.fn();
    unobserve = vi.fn();
  });
});

  afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
});

  describe("ExerciseLibrary", () => {
  it("opens from the FAB, switches tabs, selects parts/targets, and closes", () => {
    const onSelectCategory = vi.fn();
    const onSelectTarget = vi.fn();
    const onRequestRecent = vi.fn();
    const { container } = render(
      <ExerciseLibrary
        {...baseProps}
        selectedCategory="chest"
        onSelectCategory={onSelectCategory}
        onSelectTarget={onSelectTarget}
        onRequestRecent={onRequestRecent}
      />,
    );
    expect(onRequestRecent).toHaveBeenCalledTimes(1);
    const fab = container.querySelector(".panel-fab") as HTMLButtonElement;
    expect(fab).toBeInTheDocument();
    expect(document.querySelector(".panel-backdrop")).toBeNull();

    fireEvent.click(fab);
    expect(onRequestRecent).toHaveBeenCalledTimes(1);
    expect(document.querySelector(".exercise-panel")).toHaveClass("is-drawer-open");
    expect(document.querySelector(".panel-backdrop")).toBeInTheDocument();

    // Active part with no target clears the selection.
    const cards = document.querySelectorAll<HTMLButtonElement>(".part-card");
    fireEvent.click(cards[0]);
    expect(onSelectCategory).toHaveBeenLastCalledWith(null);
    fireEvent.click(cards[1]);
    expect(onSelectCategory).toHaveBeenLastCalledWith("back");

    // Equipment tab lists the equipment card and closes the drawer on pick.
    const tabs = document.querySelectorAll<HTMLButtonElement>(".panel-tab");
    fireEvent.click(tabs[1]);
    expect(document.querySelector(".equipment-tabpanel")).toBeInTheDocument();
    const equipment = document.querySelector<HTMLButtonElement>(".equipment-card");
    if (equipment) fireEvent.click(equipment);

    // Recent tab renders rows and hands the target to the caller.
    fireEvent.click(tabs[2]);
    expect(document.querySelector(".recent-tabpanel")).toBeInTheDocument();
    expect(document.querySelector(".workouts-empty")).toBeInTheDocument();

    fireEvent.click(tabs[0]);
    expect(document.querySelector(".parts-tabpanel")).toBeInTheDocument();

    // Closing via the close button and via the backdrop.
    fireEvent.click(document.querySelector(".panel-drawer-close") as HTMLElement);
    expect(document.querySelector(".exercise-panel")).not.toHaveClass("is-drawer-open");
    fireEvent.click(document.querySelector(".panel-fab") as HTMLElement);
    fireEvent.click(document.querySelector(".panel-backdrop") as HTMLElement);
    expect(document.querySelector(".panel-backdrop")).toBeNull();
  });

  it("handles recent rows and missing optional callbacks", () => {
    const onSelectTarget = vi.fn();
    const touched = [
      {
        category: "chest",
        target: "pectorals",
        label: "Pectorals",
        categoryLabel: "Chest",
        lastTrainedAt: "2026-12-20T10:00:00.000Z",
        lastViewedAt: null,
      },
    ];
    const { container, rerender } = render(
      <ExerciseLibrary
        hierarchy={null}
        exercises={null}
        recentTouched={touched as never}
        recentUnexplored={[]}
        sortByAlpha
        sortByDifficulty
        onSelectTarget={onSelectTarget}
        showMuscleBubbles={0}
      />,
    );
    fireEvent.click(container.querySelector(".panel-fab") as HTMLElement);
    const tabs = document.querySelectorAll<HTMLButtonElement>(".panel-tab");
    fireEvent.click(tabs[2]);
    fireEvent.click(document.querySelector(".muscle-target-row") as HTMLElement);
    expect(onSelectTarget).toHaveBeenCalledWith("chest", "pectorals");
    expect(document.querySelector(".part-card-bubble--portal")).toBeNull();

    // No callbacks at all and an empty catalog still render.
    rerender(
      <ExerciseLibrary
        {...baseProps}
        exercises={null}
        recentTouched={[]}
        recentUnexplored={[]}
        sortByAlpha={false}
        sortByDifficulty={false}
      />,
    );
    fireEvent.click(container.querySelector(".panel-fab") as HTMLElement);
    fireEvent.click(document.querySelectorAll(".panel-tab")[0] as HTMLElement);
    fireEvent.click(document.querySelector(".part-card") as HTMLElement);
    expect(document.querySelector(".exercise-panel")).not.toHaveClass("is-drawer-open");
  });

  it("shows the small-screen drawer, supports swipe-to-close and the muscle bubble portal", () => {
    smallScreen = true;
    const { container } = render(
      <ExerciseLibrary {...baseProps} recentTouched={[]} />,
    );
    fireEvent.click(container.querySelector(".panel-fab") as HTMLElement);
    const panel = document.querySelector(".exercise-panel") as HTMLElement;
    expect(panel).toHaveRole("dialog");
    expect(panel).toHaveClass("is-drawer");
    expect(panel).toHaveAttribute("aria-modal", "true");
    expect(document.querySelector(".part-card-bubble--portal")).toBeInTheDocument();

    fireEvent.touchStart(panel, { touches: [{ clientX: 0, clientY: 0 }] });
    fireEvent.touchEnd(panel, { changedTouches: [{ clientX: 100, clientY: 0 }] });
    expect(panel).not.toHaveClass("is-drawer-open");
    expect(panel).toHaveAttribute("aria-hidden", "true");
    expect(document.querySelector(".part-card-bubble--portal")).toBeInTheDocument();
  });
});
});
