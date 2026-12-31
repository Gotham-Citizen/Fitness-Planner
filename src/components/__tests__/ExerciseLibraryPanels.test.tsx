import { createRef } from "react";

import { fireEvent,render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ExerciseLibraryPanels } from "../organisms/ExerciseLibrary/ExerciseLibraryPanels";
import { lastTrainedByPart } from "../organisms/ExerciseLibrary/libraryParts";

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

const mediaQuery_15 = () => ({
  matches: false,
  media: "",
  onchange: null,
  addListener: vi.fn(),
  removeListener: vi.fn(),
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
  dispatchEvent: vi.fn(() => false),
});

const mediaQuery_18 = (matches: boolean) => ({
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
      if (query.includes("max-width: 900px")) return mediaQuery_18(small);
      if (query.includes("max-width")) return mediaQuery_18(false);
      return mediaQuery_18(true);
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

describe("ExerciseLibraryPanels part 1", () => {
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
it("renders recent ExerciseLibrary rows with both dates before and after training", () => {
    const touched = [
      {
        category: "chest",
        target: "pectorals",
        label: "Pectorals",
        categoryLabel: "Chest",
        lastTrainedAt: "2026-12-22T10:00:00.000Z",
        lastViewedAt: "2026-12-20T10:00:00.000Z",
      },
      {
        category: "chest",
        target: "lats",
        label: "Lats",
        categoryLabel: "Chest",
        lastTrainedAt: "2026-12-18T10:00:00.000Z",
        lastViewedAt: "2026-12-20T10:00:00.000Z",
      },
    ];
    const { container } = render(
      <ExerciseLibraryPanels
        tab="recent"
        hierarchy={[]}
        lang="en"
        sortedExercises={[]}
        onSelectEquipment={vi.fn()}
        recentTouched={touched as never}
        recentUnexplored={[]}
        recentLoading={false}
        onSelectTarget={vi.fn()}
        partCards={[]}
        selectedCategory={null}
        onSelectCategory={vi.fn()}
        forgottenPartName={null}
        bubbleCardRef={{ current: null }}
        partGridRef={{ current: null }}
      />,
    );
    const tags = container.querySelectorAll(".recent-tag");
    expect(tags[0]).toHaveClass("is-trained");
    expect(tags[1]).toHaveClass("is-viewed");
  });
  });
});

describe("ExerciseLibraryPanels part 2", () => {
  beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(mediaQuery_15));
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

  describe("coverage remaining targets", () => {
it("sorts recent trained rows and keeps the newest training date per part", () => {
    const touched = [
      {
        category: "chest",
        target: "pectorals",
        label: "Pectorals",
        categoryLabel: "Chest",
        lastTrainedAt: "2026-12-22T10:00:00.000Z",
        lastViewedAt: "2026-12-20T10:00:00.000Z",
      },
    ];
    const { container } = render(
      <ExerciseLibraryPanels
        tab="recent"
        hierarchy={null}
        lang="en"
        sortedExercises={[]}
        onSelectEquipment={vi.fn()}
        recentTouched={touched as never}
        recentUnexplored={[]}
        recentLoading={false}
        onSelectTarget={vi.fn()}
        partCards={[]}
        selectedCategory={null}
        onSelectCategory={vi.fn()}
        forgottenPartName={null}
        bubbleCardRef={createRef<HTMLButtonElement>()}
        partGridRef={createRef<HTMLUListElement>()}
      />,
    );
    expect(container.querySelector(".recent-sub")).toHaveTextContent(/trained/i);

    const map = lastTrainedByPart([
      { category: "chest", lastTrainedAt: "2026-03-01T00:00:00Z" },
      { category: "chest", lastTrainedAt: "2025-01-01T00:00:00Z" },
    ] as never);
    expect(map.get("chest")).toBe("2026-03-01T00:00:00Z");
  });
  });
});

describe("ExerciseLibraryPanels part 3", () => {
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
const partCards = [
    { name: "chest", label: "Chest", count: 3, image: "/media/chest.png" },
    { name: "back", label: "Back", count: 1, image: null },
  ];

const baseProps = {
    tab: "parts" as const,
    hierarchy: [
      {
        name: "chest",
        label: "Chest",
        count: 1,
        targets: [
          {
            name: "pectorals",
            label: "Pectorals",
            count: 1,
            exercises: [{ ...exercise, image: "/media/pectorals.png" }],
          },
        ],
      },
    ],
    lang: "en",
    sortedExercises: [],
    onSelectEquipment: vi.fn(),
    recentTouched: [],
    recentUnexplored: [],
    recentLoading: false,
    onSelectTarget: vi.fn(),
    partCards,
    selectedCategory: "chest",
    onSelectCategory: vi.fn(),
    forgottenPartName: "back",
    bubbleCardRef: createRef<HTMLButtonElement>(),
    partGridRef: createRef<HTMLUListElement>(),
  };

it("renders part cards, selects a category and highlights the active part", () => {
    const onSelectCategory = vi.fn();
    const { container } = render(
      <ExerciseLibraryPanels {...baseProps} onSelectCategory={onSelectCategory} />,
    );
    const cards = container.querySelectorAll<HTMLButtonElement>(".part-card");
    expect(cards).toHaveLength(2);
    expect(cards[0]).toHaveClass("is-active");
    expect(cards[0].querySelector("img")).toBeInTheDocument();
    expect(cards[1].querySelector("img")).toBeNull();
    fireEvent.click(cards[1]);
    expect(onSelectCategory).toHaveBeenCalledWith("back");
  });

it("groups equipment, custom and other exercises and selects equipment", () => {
    const onSelectEquipment = vi.fn();
    const sortedExercises = [
      { ...exercise, id: 1, equipment: "barbell" },
      { ...exercise, id: 2, equipment: "barbell" },
      { ...exercise, id: 3, equipment: "dumbbell" },
      { ...exercise, id: 4, equipment: "hammer" },
      { ...exercise, id: 5, equipment: "barbell", user_id: 9 },
    ];
    const { container } = render(
      <ExerciseLibraryPanels
        {...baseProps}
        tab="equipment"
        sortedExercises={sortedExercises as never}
        onSelectEquipment={onSelectEquipment}
      />,
    );
    const labels = [...container.querySelectorAll(".equipment-card-name")].map(
      (el) => el.textContent,
    );
    expect(labels).toEqual(["Barbell", "Dumbbell", "Custom Exercises", "Other"]);
    const buttons = container.querySelectorAll<HTMLButtonElement>(".equipment-card");
    fireEvent.click(buttons[0]);
    fireEvent.click(buttons[2]);
    expect(onSelectEquipment).toHaveBeenCalledWith("barbell");
    expect(onSelectEquipment).toHaveBeenCalledWith("custom");
  });

it("renders recent loading, empty, touched and unexplored rows", () => {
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
      {
        category: "chest",
        target: "lats",
        label: "Lats",
        categoryLabel: "Chest",
        lastTrainedAt: null,
        lastViewedAt: "2026-12-21T10:00:00.000Z",
      },
    ];
    const unexplored = [
      {
        category: "back",
        target: "traps",
        label: "Traps",
        categoryLabel: "Back",
        lastTrainedAt: null,
        lastViewedAt: null,
      },
    ];
    const { container, rerender } = render(
      <ExerciseLibraryPanels
        {...baseProps}
        tab="recent"
        recentLoading
        recentTouched={touched as never}
        recentUnexplored={unexplored as never}
        onSelectTarget={onSelectTarget}
      />,
    );
    expect(container.querySelector(".loading")).toBeInTheDocument();

    rerender(
      <ExerciseLibraryPanels
        {...baseProps}
        tab="recent"
        recentTouched={[]}
        recentUnexplored={[]}
        onSelectTarget={onSelectTarget}
      />,
    );
    expect(container.querySelector(".workouts-empty")).toHaveTextContent("No muscles found");

    rerender(
      <ExerciseLibraryPanels
        {...baseProps}
        tab="recent"
        recentTouched={touched as never}
        recentUnexplored={unexplored as never}
        onSelectTarget={onSelectTarget}
      />,
    );
    const rows = container.querySelectorAll<HTMLButtonElement>(".muscle-target-row");
    expect(rows).toHaveLength(3);
    expect(rows[0].querySelector("img")).toBeInTheDocument();
    expect(rows[0].querySelector(".recent-tag")).toHaveClass("is-trained");
    expect(rows[0].querySelector(".recent-sub")).toHaveTextContent(/trained/);
    expect(rows[1].querySelector(".muscle-thumb")?.textContent).toContain("💪");
    expect(rows[1].querySelector(".recent-tag")).toHaveClass("is-viewed");
    expect(rows[1].querySelector(".recent-sub")).toHaveTextContent(/viewed/);
    expect(rows[2].querySelector(".muscle-count")).toHaveTextContent("Back");
    fireEvent.click(rows[0]);
    fireEvent.click(rows[2]);
    expect(onSelectTarget).toHaveBeenNthCalledWith(1, "chest", "pectorals");
    expect(onSelectTarget).toHaveBeenNthCalledWith(2, "back", "traps");
  });
  });
});
