import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach,describe, expect, it, vi } from "vitest";

import { SearchResults } from "../organisms";

import "../../utils/i18n";

import type {  Exercise } from "../../types/index";

describe("SearchResults (part 1)", () => {
const bench = { id: "e1", name: "Bench Press", equipment: "barbell" } as Exercise;

const row = { id: "e2", name: "Barbell Row", equipment: "barbell" } as Exercise;

describe("SearchResults branches", () => {
afterEach(() => {
    vi.restoreAllMocks();
  });

it("shows results with a scope label and the quick-add added state", () => {
    const onSelectExercise = vi.fn();
    const onSaveExercise = vi.fn();
    const onClear = vi.fn();
    const { container } = render(
      <SearchResults
        query=" bench "
        results={[bench, row]}
        scopeLabel="Chest"
        quickAddListId="l1"
        addedIds={new Set(["e1"])}
        onSelectExercise={onSelectExercise}
        onSaveExercise={onSaveExercise}
        onClear={onClear}
      />,
    );
    const text = container.textContent ?? "";
    expect(text).toContain("Results for “bench”");
    expect(text).toContain("in Chest");
    expect(container.querySelectorAll(".movement-card")).toHaveLength(2);

    fireEvent.click(container.querySelectorAll(".movement-card-open")[0]);
    expect(onSelectExercise).toHaveBeenCalledWith(bench);

    const addButtons = container.querySelectorAll(".movement-card-add");
    expect(addButtons[0]).toHaveAttribute("aria-pressed", "true");
    expect(addButtons[0]).toHaveClass("is-added");
    expect(addButtons[1]).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(addButtons[0]);
    expect(onSaveExercise).toHaveBeenCalledWith(bench);
    expect(onClear).not.toHaveBeenCalled();
  });

it("shows the empty state without a scope label and clears the search", () => {
    const onClear = vi.fn();
    const { container } = render(
      <SearchResults
        query="ghost"
        results={[]}
        addedIds={null}
        onSelectExercise={vi.fn()}
        onClear={onClear}
      />,
    );
    const text = container.textContent ?? "";
    expect(text).toContain("No movements match “ghost”");
    expect(text).not.toContain(" in ");
    expect(container.querySelectorAll(".movement-card")).toHaveLength(0);

    fireEvent.click(container.querySelector(".workouts-empty button") as HTMLElement);
    expect(onClear).toHaveBeenCalledTimes(1);
  });

it("renders cards without save buttons when quick add is off", () => {
    const { container } = render(
      <SearchResults
        query="row"
        results={[row]}
        quickAddListId={null}
        addedIds={null}
        onSelectExercise={vi.fn()}
        onClear={vi.fn()}
      />,
    );
    expect(container.querySelectorAll(".movement-card")).toHaveLength(1);
    expect(container.querySelector(".movement-card-add")).toBeNull();
  });
  });
});

describe("SearchResults (part 2)", () => {
const makeExercise = (id: string, name: string, target: string, category = "chest"): Exercise =>
  ({ id, name, target, category, equipment: "barbell" }) as Exercise;

const chestExercise = makeExercise("e1", "Bench Press", "pectorals");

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

describe("SearchResults", () => {
it("renders results without a scope label", () => {
    render(
      <SearchResults
        query="bench"
        results={[chestExercise]}
        quickAddListId="l1"
        addedIds={new Set(["e1"])}
        onSelectExercise={vi.fn()}
        onSaveExercise={vi.fn()}
        onClear={vi.fn()}
      />,
    );
    expect(document.querySelectorAll(".movement-card")).toHaveLength(1);
    expect(document.querySelector(".movement-list-subtitle")).not.toHaveTextContent("·");
  });

it("renders the scope label and the empty state with a clear action", () => {
    const onClear = vi.fn();
    render(
      <SearchResults
        query="nothing"
        results={[]}
        scopeLabel="Chest"
        onSelectExercise={vi.fn()}
        onClear={onClear}
      />,
    );
    expect(document.querySelector(".movement-list-subtitle")).toHaveTextContent("Chest");
    expect(document.querySelector(".workouts-empty")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button"));
    expect(onClear).toHaveBeenCalled();
  });
  });
});
