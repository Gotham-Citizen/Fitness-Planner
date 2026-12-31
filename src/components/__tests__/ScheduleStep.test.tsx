import { fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ScheduleStep } from "../organisms/AuthView/steps/ScheduleStep";

import "../../utils/i18n";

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

beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(() => mediaQuery(true)));
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("ScheduleStep", () => {
const makeForm = (overrides: Record<string, unknown> = {}) => ({
    scheduleMode: "fixed",
    daysPerWeek: "",
    workoutDays: 2,
    restDays: 1,
    sessionMinutes: "",
    loopPreview: [
      { key: 0, kind: "workout", label: "W1" },
      { key: 1, kind: "rest", label: "R" },
    ],
    setScheduleMode: vi.fn(),
    setDaysPerWeek: vi.fn(),
    changeLoopPart: vi.fn(),
    setSessionMinutes: vi.fn(),
    clearError: vi.fn(),
    ...overrides,
  });

it("handles fixed weekdays and session length options", () => {
    const form = makeForm();
    const { container } = render(<ScheduleStep form={form as never} />);
    const options = container.querySelectorAll<HTMLButtonElement>(".auth-option");
    expect(options.length).toBeGreaterThan(2);
    expect(container.querySelector(".auth-loop-preview")).toBeNull();

    fireEvent.click(options[1]);
    expect(form.setScheduleMode).toHaveBeenCalledWith("rotation");
    expect(form.clearError).toHaveBeenCalled();

    const days = container.querySelectorAll<HTMLButtonElement>(
      ".auth-options-days .auth-option",
    );
    expect(days.length).toBeGreaterThan(0);
    fireEvent.click(days[0]);
    expect(form.setDaysPerWeek).toHaveBeenCalled();
    expect(form.clearError).toHaveBeenCalledTimes(2);

    const sessionRow = [...container.querySelectorAll(".auth-field")].at(-1) as HTMLElement;
    const sessionOptions = sessionRow.querySelectorAll<HTMLButtonElement>(".auth-option");
    fireEvent.click(sessionOptions[0]);
    expect(form.setSessionMinutes).toHaveBeenCalledWith("");
    fireEvent.click(sessionOptions[1]);
    expect(form.setSessionMinutes).toHaveBeenCalled();
  });

it("renders rotation steppers, bounds and the loop preview", () => {
    const form = makeForm({
      scheduleMode: "rotation",
      workoutDays: 1,
      restDays: 6,
    });
    const { container } = render(<ScheduleStep form={form as never} />);
    expect(container.querySelector(".auth-loop-preview")).toBeInTheDocument();
    expect(container.querySelectorAll(".auth-loop-cell")).toHaveLength(2);
    expect(container.querySelector(".auth-loop-cell.is-rest")).toBeInTheDocument();

    const stepperButtons = container.querySelectorAll<HTMLButtonElement>(
      ".auth-stepper-button",
    );
    expect(stepperButtons).toHaveLength(4);
    expect(stepperButtons[0]).toBeDisabled();
    expect(stepperButtons[1]).not.toBeDisabled();
    expect(stepperButtons[2]).not.toBeDisabled();
    expect(stepperButtons[3]).toBeDisabled();
    fireEvent.click(stepperButtons[1]);
    expect(form.changeLoopPart).toHaveBeenCalledWith("workoutDays", 1);
    fireEvent.click(stepperButtons[2]);
    expect(form.changeLoopPart).toHaveBeenCalledWith("restDays", -1);
    expect(form.clearError).not.toHaveBeenCalled();
  });
  });
