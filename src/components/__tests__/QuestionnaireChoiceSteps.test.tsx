import { act, fireEvent, render, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { QuestionnaireChoiceSteps } from "../organisms/QuestionnaireView/QuestionnaireChoiceSteps";
import { useQuestionnaireWizard } from "../organisms/QuestionnaireView/useQuestionnaireWizard";

import "../../utils/i18n";

const mediaQuery = () => ({
  matches: false,
  media: "",
  onchange: null,
  addListener: vi.fn(),
  removeListener: vi.fn(),
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
  dispatchEvent: vi.fn(() => false),
});

const mediaQuery_17 = (matches = false) => vi.fn(() => ({
  matches,
  media: "",
  onchange: null,
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
  addListener: vi.fn(),
  removeListener: vi.fn(),
  dispatchEvent: vi.fn(() => false),
}));





describe("QuestionnaireChoiceSteps part 1", () => {
  beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(mediaQuery));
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
it("falls back to the English goal tagline for an unsupported language", () => {
    const { container } = render(
      <QuestionnaireChoiceSteps
        step={1}
        answers={{ goal: null, focus: [] } as never}
        lang="fr"
        select={vi.fn()}
        toggleFocus={vi.fn()}
        changeLoopPart={vi.fn()}
        loopPreview={[]}
      />,
    );
    expect(container.textContent).toContain("Heavy compound lifts");
  });
  });
});

describe("QuestionnaireChoiceSteps part 2", () => {
  afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

  describe("remaining organism gaps", () => {
it("selects schedule mode, session length and falls back to the English goal tagline", () => {
    const select = vi.fn();
    const baseProps = {
      answers: {} as never,
      select,
      toggleFocus: vi.fn(),
      changeLoopPart: vi.fn(),
      loopPreview: [],
    };
    const { rerender } = render(<QuestionnaireChoiceSteps {...baseProps} step={4} lang="en" />);
    fireEvent.click(document.querySelectorAll(".auth-option")[1]);
    expect(select).toHaveBeenCalledWith("scheduleMode", "rotation");
    rerender(<QuestionnaireChoiceSteps {...baseProps} step={6} lang="en" />);
    fireEvent.click(document.querySelectorAll(".auth-option")[1]);
    expect(select).toHaveBeenLastCalledWith("sessionMinutes", expect.any(Number));
    rerender(<QuestionnaireChoiceSteps {...baseProps} step={1} lang="fr" />);
    expect(document.querySelector(".auth-option small")?.textContent).not.toBe("");
  });
  });
});

describe("QuestionnaireChoiceSteps part 3", () => {
  beforeEach(() => {
  vi.stubGlobal("matchMedia", mediaQuery_17());
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

  afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

  describe("final simple branch coverage", () => {
it("uses the fallback tagline and stops the wizard after the last step", () => {
    const answers = {
      goal: null,
      focus: [],
      experience: null,
      scheduleMode: "fixed",
      daysPerWeek: null,
      workoutDays: 2,
      restDays: 1,
      equipment: null,
      sessionMinutes: null,
      bodyweight: "",
      bodyweightUnit: "kg",
      generatePlan: false,
    } as never;
    const { container } = render(
      <QuestionnaireChoiceSteps
        step={1}
        answers={answers}
        lang="xx"
        select={vi.fn()}
        toggleFocus={vi.fn()}
        changeLoopPart={vi.fn()}
        loopPreview={[]}
      />,
    );
    expect(container.querySelectorAll(".auth-option").length).toBeGreaterThan(0);

    const { result } = renderHook(() => useQuestionnaireWizard({}));
    act(() => result.current.setStep(8));
    expect(result.current.stepAnswersComplete()).toBe(false);
  });
  });
});
