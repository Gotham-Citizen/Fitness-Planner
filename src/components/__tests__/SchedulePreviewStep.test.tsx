import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach,describe, expect, it, vi } from "vitest";

import { SchedulePreviewStep } from "../organisms/PlanScheduleView/SchedulePreviewStep";

import "../../utils/i18n";

import type {  WorkoutList } from "../../types/index";

describe("SchedulePreviewStep (part 1)", () => {
describe("SchedulePreviewStep branches", () => {
const list = { id: "l1", name: "Push", exercises: [] } as WorkoutList;

it("shows the empty preview and runs both actions", () => {
    const onGoBack = vi.fn();
    const onBack = vi.fn();
    const routineLabel = vi.fn(() => "Push Day");
    const { container } = render(
      <SchedulePreviewStep
        today={null}
        todayList={null}
        routineLabel={routineLabel}
        onGoBack={onGoBack}
        onBack={onBack}
      />,
    );
    expect(container.querySelector(".account-hint")?.textContent).toContain("No schedule set yet");
    expect(container.querySelector(".account-row")).toBeNull();

    const buttons = container.querySelectorAll(".plan-schedule-step-actions button");
    fireEvent.click(buttons[0]);
    fireEvent.click(buttons[1]);
    expect(onGoBack).toHaveBeenCalledTimes(1);
    expect(onBack).toHaveBeenCalledTimes(1);
  });

it("shows today's routine when a list is scheduled", () => {
    const routineLabel = vi.fn(() => "Push Day");
    const { container } = render(
      <SchedulePreviewStep
        today={{ type: "workout", listId: "l1" }}
        todayList={list}
        routineLabel={routineLabel}
        onGoBack={vi.fn()}
      />,
    );
    const text = container.textContent ?? "";
    expect(text).toContain("Today");
    expect(text).toContain("Push Day");
    expect(routineLabel).toHaveBeenCalledWith(list);
  });

it("shows a rest day when today has no list", () => {
    const routineLabel = vi.fn(() => "Push Day");
    const { container } = render(
      <SchedulePreviewStep
        today={{ type: "workout", listId: "missing" }}
        todayList={null}
        routineLabel={routineLabel}
        onGoBack={vi.fn()}
      />,
    );
    const text = container.textContent ?? "";
    expect(text).toContain("Today");
    expect(text).toContain("Rest day");
    expect(text).not.toContain("Push Day");
    expect(routineLabel).not.toHaveBeenCalled();
  });
  });
});

describe("SchedulePreviewStep (part 2)", () => {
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

describe("SchedulePreviewStep", () => {
const list = { id: "l1", name: "Push", exercises: [] } as unknown as WorkoutList;

const routineLabel = () => "Push Day";

it("shows the empty state when today is null", () => {
    const { container } = render(
      <SchedulePreviewStep today={null} todayList={null} routineLabel={routineLabel} onGoBack={vi.fn()} />,
    );
    expect(container.querySelector(".account-hint")).toBeInTheDocument();
    expect(container.textContent).not.toContain("Push Day");
  });

it("shows the planned routine when today has a list", () => {
    const onGoBack = vi.fn();
    const onBack = vi.fn();
    const { container } = render(
      <SchedulePreviewStep
        today={{ type: "workout", listId: "l1" } as never}
        todayList={list}
        routineLabel={routineLabel}
        onGoBack={onGoBack}
        onBack={onBack}
      />,
    );
    expect(container.textContent).toContain("Push Day");
    const buttons = screen.getAllByRole("button");
    fireEvent.click(buttons[0]);
    expect(onGoBack).toHaveBeenCalled();
    fireEvent.click(buttons[1]);
    expect(onBack).toHaveBeenCalled();
  });

it("shows the rest day when today has no list", () => {
    const { container } = render(
      <SchedulePreviewStep
        today={{ type: "rest" } as never}
        todayList={null}
        routineLabel={routineLabel}
        onGoBack={vi.fn()}
      />,
    );
    expect(container.textContent).toContain("Rest");
  });
  });
});
