import { render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AllExercisesView } from "../organisms";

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

const exercise = (id: string, name: string, equipment = "barbell") =>
  ({ id, name, target: "chest", equipment }) as Exercise;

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
  sessionStorage.clear();
});

describe("AllExercisesView", () => {
it("restores the visible limit from session storage and rounds to batches", () => {
    mocks.useExercisePages.mockReturnValue(pageState());
    const props = {
      exercises: [exercise("1", "Bench")] as Exercise[] | null,
      onSelectExercise: vi.fn(),
      onSaveExercise: vi.fn(),
    };

    // Nothing saved yet: falls back to one page.
    sessionStorage.removeItem("all-exercises-visible");
    const first = render(<AllExercisesView {...props} />);
    expect(mocks.useExercisePages).toHaveBeenLastCalledWith(expect.objectContaining({ initialLimit: 48 }));
    expect(first.container.querySelectorAll(".movement-card")).toHaveLength(1);

    // Finite saved value rounds down to a whole batch.
    sessionStorage.setItem("all-exercises-visible", "100");
    render(<AllExercisesView {...props} />);
    expect(mocks.useExercisePages).toHaveBeenLastCalledWith(expect.objectContaining({ initialLimit: 96 }));

    // Large values cap at the maximum restore limit.
    sessionStorage.setItem("all-exercises-visible", "9999");
    render(<AllExercisesView {...props} />);
    expect(mocks.useExercisePages).toHaveBeenLastCalledWith(expect.objectContaining({ initialLimit: 480 }));

    // Non-numeric and negative values fall back to one page.
    sessionStorage.setItem("all-exercises-visible", "abc");
    render(<AllExercisesView {...props} />);
    expect(mocks.useExercisePages).toHaveBeenLastCalledWith(expect.objectContaining({ initialLimit: 48 }));

    sessionStorage.setItem("all-exercises-visible", "-10");
    render(<AllExercisesView {...props} />);
    expect(mocks.useExercisePages).toHaveBeenLastCalledWith(expect.objectContaining({ initialLimit: 48 }));
  });

it("falls back to one page when session storage throws", () => {
    mocks.useExercisePages.mockReturnValue(pageState());
    const spy = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    render(<AllExercisesView onSelectExercise={vi.fn()} onSaveExercise={vi.fn()} />);
    expect(mocks.useExercisePages).toHaveBeenLastCalledWith(expect.objectContaining({ initialLimit: 48 }));
    spy.mockRestore();
  });

it("renders local pools, missing pools, paged loading and paged rows", () => {
    mocks.useExercisePages.mockReturnValue(pageState());
    const props = { onSelectExercise: vi.fn(), onSaveExercise: vi.fn() };
    const { container, rerender } = render(
      <AllExercisesView {...props} exercises={[exercise("1", "Bench")]} />,
    );
    expect(container.querySelectorAll(".movement-card")).toHaveLength(1);
    expect(container.querySelector(".movement-load-more")).toBeNull();
    expect(container.textContent).toContain("1");

    rerender(<AllExercisesView {...props} exercises={null} />);
    expect(container.querySelectorAll(".movement-card")).toHaveLength(0);
    expect(container.textContent).toContain("0");

    // First page in flight with the pool still available: show the pool count.
    mocks.useExercisePages.mockReturnValue(pageState({ loading: true, total: 0, items: [] }));
    rerender(
      <AllExercisesView
        {...props}
        exercises={[exercise("1", "Bench"), exercise("2", "Row")]}
        pageParams={{ target: "chest" }}
      />,
    );
    expect(container.querySelector(".loading")).not.toBeNull();
    expect(container.textContent).toContain("2");

    // First page in flight with no pool: count falls back to zero.
    rerender(<AllExercisesView {...props} pageParams={{ target: "chest" }} />);
    expect(container.querySelector(".loading")).not.toBeNull();
    expect(container.textContent).toContain("0");

    // Pages arrived: grid, total and load-more footer.
    mocks.useExercisePages.mockReturnValue(
      pageState({ loading: false, total: 5, items: [exercise("1", "Bench")], loadingMore: true }),
    );
    rerender(<AllExercisesView {...props} pageParams={{ target: "chest" }} />);
    expect(container.querySelectorAll(".movement-card")).toHaveLength(1);
    expect(container.querySelector(".movement-load-more")).not.toBeNull();
    expect(container.textContent).toContain("5");

    // Loading with rows already present is not an initial load.
    mocks.useExercisePages.mockReturnValue(
      pageState({ loading: true, total: 5, items: [exercise("1", "Bench")] }),
    );
    rerender(<AllExercisesView {...props} pageParams={{ target: "chest" }} />);
    expect(container.querySelector(".loading")).toBeNull();
    expect(container.querySelector(".movement-card")).not.toBeNull();
  });
  });
