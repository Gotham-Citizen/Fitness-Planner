import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { MovementList } from "../organisms";

import "../../utils/i18n";

import type {  Exercise } from "../../types/index";

const mocks = vi.hoisted(() => ({ useExercisePages: vi.fn() }));

vi.mock("../../hooks/index", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../hooks/index")>();
  return {
    ...actual,
    useExercisePages: (...args: unknown[]) => mocks.useExercisePages(...args),
  };
});

const exercise = (id: string, name: string, target = "chest") =>
  ({ id, name, target, equipment: "barbell" }) as Exercise;

const pageState = (overrides: Record<string, unknown> = {}) => ({
  items: [],
  total: 0,
  loading: false,
  loadingMore: false,
  error: null,
  sentinelRef: vi.fn(),
  retry: vi.fn(),
  ...overrides,
});

afterEach(() => {
  vi.clearAllMocks();
});

describe("MovementList", () => {
  it("filters the supplied pool locally and falls back to the target name for the subtitle", () => {
    mocks.useExercisePages.mockReturnValue(pageState());
    const chest = exercise("1", "Bench");
    const back = exercise("2", "Row", "back");
    const onSelect = vi.fn();
    const { container } = render(
      <MovementList
        target={{ name: "chest", exercises: null }}
        exercises={[chest, back]}
        onSelectExercise={onSelect}
        toolbar={<div data-testid="toolbar" />}
      />,
    );
    expect(container.querySelector(".movement-list-title")).toBeInTheDocument();
    expect(container.querySelector(".movement-list-subtitle")).toBeInTheDocument();
    expect(screen.getByTestId("toolbar")).toBeInTheDocument();
    expect(container.querySelectorAll(".movement-card")).toHaveLength(1);
    expect(container.textContent).toContain("Bench");
    expect(container.querySelector(".loading")).toBeNull();
    expect(container.querySelector(".movement-load-more")).toBeNull();
  });

  it("uses target.exercises in local mode, or an empty list when it is null", () => {
    mocks.useExercisePages.mockReturnValue(pageState());
    const targetExercise = exercise("3", "Fly");
    const { container, rerender } = render(
      <MovementList
        target={{ name: "chest", exercises: [targetExercise] }}
        onSelectExercise={vi.fn()}
      />,
    );
    expect(container.querySelectorAll(".movement-card")).toHaveLength(1);
    expect(container.textContent).toContain("Fly");

    rerender(
      <MovementList
        target={{ name: "chest", exercises: null }}
        onSelectExercise={vi.fn()}
      />,
    );
    expect(container.querySelectorAll(".movement-card")).toHaveLength(0);
  });

  it("shows the initial spinner for a server-paged list and keeps the pool count while loading", () => {
    mocks.useExercisePages.mockReturnValue(
      pageState({ loading: true, total: 0, items: [] }),
    );
    const pool = [exercise("1", "Bench"), exercise("2", "Fly")];
    const { container, rerender } = render(
      <MovementList
        target={{ name: "chest" }}
        pageParams={{ target: "chest" }}
        categoryLabel="Chest"
        exercises={pool}
        onSelectExercise={vi.fn()}
      />,
    );
    expect(container.querySelector(".loading")).not.toBeNull();
    expect(container.querySelector(".movement-grid")).toBeNull();
    expect(container.textContent).toContain("2");

    // Without a pool count the total falls back to zero.
    mocks.useExercisePages.mockReturnValue(
      pageState({ loading: true, total: 0, items: [] }),
    );
    rerender(
      <MovementList
        target={{ name: "chest" }}
        pageParams={{ target: "chest" }}
        onSelectExercise={vi.fn()}
      />,
    );
    expect(container.querySelector(".loading")).not.toBeNull();
    expect(container.textContent).toContain("0");
  });

  it("renders the grid, load-more states and the server total when pages arrive", () => {
    mocks.useExercisePages.mockReturnValue(
      pageState({ loading: false, total: 5, items: [exercise("1", "Bench")], loadingMore: true }),
    );
    const { container, rerender } = render(
      <MovementList
        target={{ name: "chest" }}
        pageParams={{ target: "chest" }}
        categoryLabel="Chest"
        onSelectExercise={vi.fn()}
      />,
    );
    expect(container.querySelectorAll(".movement-card")).toHaveLength(1);
    expect(container.textContent).toContain("5");
    expect(container.querySelector(".movement-load-more")).not.toBeNull();

    mocks.useExercisePages.mockReturnValue(
      pageState({ loading: true, total: 5, items: [exercise("1", "Bench")], error: new Error("fail") }),
    );
    rerender(
      <MovementList
        target={{ name: "chest" }}
        pageParams={{ target: "chest" }}
        categoryLabel="Chest"
        onSelectExercise={vi.fn()}
      />,
    );
    // A non-empty list is not treated as an initial load, even while loading.
    expect(container.querySelector(".loading")).toBeNull();
    expect(container.querySelector(".movement-card")).not.toBeNull();
  });

  it("shows the load-more error, retries and wires save with quick-add state", () => {
    const retry = vi.fn();
    const onSave = vi.fn();
    const onSelect = vi.fn();
    const chest = exercise("1", "Bench");
    mocks.useExercisePages.mockReturnValue(
      pageState({
        loading: false,
        total: 1,
        items: [chest],
        error: new Error("boom"),
        retry,
      }),
    );
    const { container } = render(
      <MovementList
        target={{ name: "chest" }}
        pageParams={{ target: "chest" }}
        onSelectExercise={onSelect}
        onSaveExercise={onSave}
        quickAddListId="list-1"
        addedIds={new Set(["1"])}
      />,
    );
    const retryButton = container.querySelector(".movement-load-retry") as HTMLButtonElement;
    expect(retryButton).not.toBeNull();
    fireEvent.click(retryButton);
    expect(retry).toHaveBeenCalledTimes(1);

    const add = container.querySelector(".movement-card-add") as HTMLButtonElement;
    expect(add).toHaveClass("is-added");
    expect(add).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(add);
    expect(onSave).toHaveBeenCalledWith(chest);
  });

  it("shows the load-more spinner label while the next page loads", () => {
    mocks.useExercisePages.mockReturnValue(
      pageState({ loading: false, total: 2, items: [exercise("1", "Bench")], loadingMore: true }),
    );
    const { container } = render(
      <MovementList
        target={{ name: "chest" }}
        pageParams={{ target: "chest" }}
        onSelectExercise={vi.fn()}
      />,
    );
    expect(container.querySelector(".movement-load-more .spinner")).not.toBeNull();
  });
});
