import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { EquipmentMovementList } from "../organisms";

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

describe("EquipmentMovementList", () => {
it("renders the local pool, its toolbar and an empty pool", () => {
    mocks.useExercisePages.mockReturnValue(pageState());
    const pool = [exercise("1", "Bench"), exercise("2", "Row")];
    const { container, rerender } = render(
      <EquipmentMovementList
        equipment="barbell"
        exercises={pool}
        toolbar={<div data-testid="toolbar" />}
        onSelectExercise={vi.fn()}
      />,
    );
    expect(container.querySelector(".movement-list-title")).toBeInTheDocument();
    expect(screen.getByTestId("toolbar")).toBeInTheDocument();
    expect(container.querySelectorAll(".movement-card")).toHaveLength(2);
    expect(container.querySelector(".movement-load-more")).toBeNull();
    expect(container.textContent).toContain("2");

    rerender(
      <EquipmentMovementList
        equipment="barbell"
        exercises={null}
        onSelectExercise={vi.fn()}
      />,
    );
    expect(container.querySelectorAll(".movement-card")).toHaveLength(0);
    expect(container.textContent).toContain("0");
  });

it("shows the initial spinner for a paged list and falls back to zero without a pool", () => {
    mocks.useExercisePages.mockReturnValue(pageState({ loading: true, total: 0, items: [] }));
    const pool = [exercise("1", "Bench"), exercise("2", "Row"), exercise("3", "Fly")];
    const { container, rerender } = render(
      <EquipmentMovementList
        equipment="barbell"
        exercises={pool}
        pageParams={{ equipment: "barbell" }}
        onSelectExercise={vi.fn()}
      />,
    );
    expect(container.querySelector(".loading")).not.toBeNull();
    expect(container.querySelector(".movement-grid")).toBeNull();
    expect(container.textContent).toContain("3");

    rerender(
      <EquipmentMovementList
        equipment="barbell"
        pageParams={{ equipment: "barbell" }}
        onSelectExercise={vi.fn()}
      />,
    );
    expect(container.querySelector(".loading")).not.toBeNull();
    expect(container.textContent).toContain("0");
  });

it("renders paged rows, totals and load-more states", () => {
    mocks.useExercisePages.mockReturnValue(
      pageState({ loading: false, total: 5, items: [exercise("1", "Bench")], loadingMore: true }),
    );
    const { container, rerender } = render(
      <EquipmentMovementList
        equipment="barbell"
        pageParams={{ equipment: "barbell" }}
        onSelectExercise={vi.fn()}
      />,
    );
    expect(container.querySelectorAll(".movement-card")).toHaveLength(1);
    expect(container.querySelector(".movement-load-more")).not.toBeNull();
    expect(container.textContent).toContain("5");

    const onRetry = vi.fn();
    mocks.useExercisePages.mockReturnValue(
      pageState({ loading: true, total: 5, items: [exercise("1", "Bench")], error: new Error("fail"), retry: onRetry }),
    );
    rerender(
      <EquipmentMovementList
        equipment="barbell"
        pageParams={{ equipment: "barbell" }}
        onSelectExercise={vi.fn()}
      />,
    );
    expect(container.querySelector(".loading")).toBeNull();
    expect(container.querySelector(".movement-card")).not.toBeNull();
  });
  });
