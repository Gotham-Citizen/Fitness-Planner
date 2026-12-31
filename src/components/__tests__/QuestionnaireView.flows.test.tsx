import { fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { QuestionnaireView } from "../organisms/QuestionnaireView/QuestionnaireView";

import "../../utils/i18n";

beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(() => ({
    matches: true,
    media: "",
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(() => false),
  })));
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const answers = {
  goal: "muscle",
  experience: "beginner",
  focus: ["full-body"],
  scheduleMode: "fixed",
  daysPerWeek: 3,
  workoutDays: 2,
  restDays: 1,
  equipment: "gym",
  sessionMinutes: 45,
  bodyweight: "70",
  bodyweightUnit: "kg",
};

describe("QuestionnaireView flows", () => {
  it("handles Escape, modified keys, composing input and the back button", () => {
    const onBack = vi.fn();
    const { container } = render(
      <QuestionnaireView initialAnswers={answers as never} onSave={vi.fn()} onBack={onBack} />,
    );
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onBack).toHaveBeenCalledTimes(1);

    // Composing and modifier keys are ignored.
    fireEvent.keyDown(window, { key: "Escape", isComposing: true } as never);
    fireEvent.keyDown(window, { key: "Escape", ctrlKey: true });
    expect(onBack).toHaveBeenCalledTimes(1);

    // Next goes to step 2, where Escape steps back and the Back button works too.
    fireEvent.click(container.querySelector(".auth-step-next") as HTMLElement);
    fireEvent.keyDown(window, { key: "Escape" });
    expect(container.querySelector(".auth-step-back")).toBeTruthy();
    fireEvent.click(container.querySelector(".auth-step-next") as HTMLElement);
    fireEvent.click(container.querySelector(".auth-step-back") as HTMLElement);
    expect(container.querySelector(".auth-step-back")).toBeTruthy();

    // Escape on step 1 calls onBack instead of stepping.
    fireEvent.keyDown(window, { key: "Esc" });
    expect(onBack).toHaveBeenCalledTimes(2);
  });
});
