import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { useQuestionnaireWizard } from "../organisms/QuestionnaireView/useQuestionnaireWizard";

import "../../utils/i18n";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("useQuestionnaireWizard flows", () => {
  it("selects a field and clamps loop days", () => {
    const { result } = renderHook(() => useQuestionnaireWizard({}));
    act(() => result.current.select("goal", "muscle"));
    expect(result.current.answers.goal).toBe("muscle");

    act(() => result.current.changeLoopPart("workoutDays", 1));
    expect(result.current.answers.workoutDays).toBe(3);
    act(() => result.current.changeLoopPart("workoutDays", -10));
    expect(result.current.answers.workoutDays).toBe(1);
    act(() => result.current.changeLoopPart("restDays", 10));
    expect(result.current.answers.restDays).toBe(6);
    expect(result.current.loopPreview.length).toBe(7);
  });

  it("marks the save as failed when onSave rejects", async () => {
    const onSave = vi.fn().mockRejectedValue(new Error("nope"));
    const { result } = renderHook(() => useQuestionnaireWizard({ onSave }));
    act(() => {
      result.current.setAnswers({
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
        generatePlan: false,
      });
    });
    await act(async () => {
      await result.current.handleSave();
    });
    expect(onSave).toHaveBeenCalled();
    expect(result.current.saveFailed).toBe(true);
  });
});
