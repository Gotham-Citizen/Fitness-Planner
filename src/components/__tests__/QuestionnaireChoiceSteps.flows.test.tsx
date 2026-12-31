import { fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { QuestionnaireChoiceSteps } from "../organisms/QuestionnaireView/QuestionnaireChoiceSteps";

import "../../utils/i18n";

const baseAnswers = {
  goal: null,
  focus: [],
  experience: null,
  scheduleMode: "fixed",
  daysPerWeek: null,
  workoutDays: 2,
  restDays: 1,
  equipment: null,
  sessionMinutes: null,
} as never;

beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(() => ({
    matches: false,
    media: "",
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(() => false),
  })));
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const renderStep = (step: number, answers: Record<string, unknown> = {}) => {
  const props = {
    step,
    answers: { ...(baseAnswers as object), ...answers } as never,
    lang: "en",
    select: vi.fn(),
    toggleFocus: vi.fn(),
    changeLoopPart: vi.fn(),
    loopPreview: [{ key: "a", kind: "workout", label: "W" }, { key: "b", kind: "rest", label: "R" }] as never,
  };
  const utils = render(<QuestionnaireChoiceSteps {...props} />);
  return { ...utils, props };
};

describe("QuestionnaireChoiceSteps flows", () => {
  it("selects goals, focus areas and experience", () => {
    const one = renderStep(1);
    fireEvent.click(document.querySelectorAll(".auth-option")[0]);
    expect(one.props.select).toHaveBeenCalledWith("goal", expect.any(String));

    one.unmount();
    const two = renderStep(2, { focus: ["chest"] });
    fireEvent.click(document.querySelectorAll(".auth-option")[0]);
    expect(two.props.toggleFocus).toHaveBeenCalled();

    two.unmount();
    const three = renderStep(3, { experience: "beginner" });
    fireEvent.click(document.querySelectorAll(".auth-option")[0]);
    expect(three.props.select).toHaveBeenCalledWith("experience", expect.any(String));
  });

  it("opens the days sheet, picks a value and closes it", () => {
    const { props } = renderStep(4, { scheduleMode: "fixed", daysPerWeek: null });
    const picker = document.querySelector(".auth-option-picker") as HTMLButtonElement;
    expect(picker.textContent).toContain("—");
    fireEvent.click(picker);
    expect(document.querySelector(".wheel-sheet")).toBeTruthy();
    const items = document.querySelectorAll<HTMLElement>(".wheel-sheet-item");
    fireEvent.click(items[1]);
    expect(props.select).toHaveBeenCalledWith("daysPerWeek", expect.any(Number));

    fireEvent.click(picker);
    fireEvent.click(document.querySelector(".wheel-sheet-backdrop") as HTMLElement);
    expect(document.querySelector(".wheel-sheet")).toBeNull();
  });

  it("steps the loop days in rotation mode", () => {
    const { props } = renderStep(4, { scheduleMode: "rotation", workoutDays: 3, restDays: 2 });
    const buttons = [...document.querySelectorAll<HTMLButtonElement>(".auth-stepper-button")];
    buttons[0].disabled = false;
    buttons[0].click();
    expect(props.changeLoopPart).toHaveBeenCalledWith("workoutDays", -1);
    buttons[1].disabled = false;
    buttons[1].click();
    expect(props.changeLoopPart).toHaveBeenCalledWith("workoutDays", 1);
    buttons[2].disabled = false;
    buttons[2].click();
    expect(props.changeLoopPart).toHaveBeenCalledWith("restDays", -1);
    buttons[3].disabled = false;
    buttons[3].click();
    expect(props.changeLoopPart).toHaveBeenCalledWith("restDays", 1);
  });

  it("selects equipment and session length", () => {
    const five = renderStep(5);
    fireEvent.click(document.querySelectorAll(".auth-option")[0]);
    expect(five.props.select).toHaveBeenCalledWith("equipment", expect.any(String));

    five.unmount();
    const six = renderStep(6);
    const options = document.querySelectorAll(".auth-option");
    fireEvent.click(options[0]);
    expect(six.props.select).toHaveBeenCalledWith("sessionMinutes", null);
    fireEvent.click(options[1]);
    expect(six.props.select).toHaveBeenLastCalledWith("sessionMinutes", expect.any(Number));
  });
});
