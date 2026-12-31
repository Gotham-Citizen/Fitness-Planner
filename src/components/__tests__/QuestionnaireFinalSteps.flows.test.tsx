import { fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { QuestionnaireFinalSteps } from "../organisms/QuestionnaireView/QuestionnaireFinalSteps";

import "../../utils/i18n";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("QuestionnaireFinalSteps flows", () => {
  it("edits bodyweight and picks a unit on step 7", () => {
    const select = vi.fn();
    const { container } = render(
      <QuestionnaireFinalSteps
        step={7}
        answers={{ bodyweight: "", bodyweightUnit: "kg" } as never}
        setAnswers={vi.fn()}
        select={select}
      />,
    );
    fireEvent.change(container.querySelector("input") as HTMLInputElement, { target: { value: "75" } });
    expect(select).toHaveBeenCalledWith("bodyweight", "75");
    const options = container.querySelectorAll<HTMLButtonElement>(".auth-option");
    fireEvent.click(options[1]);
    expect(select).toHaveBeenCalledWith("bodyweightUnit", "lbs");
  });

  it("saves the generate-plan choice on the last step", () => {
    const setAnswers = vi.fn();
    const { container } = render(
      <QuestionnaireFinalSteps
        step={8}
        answers={{ daysPerWeek: 4, generatePlan: undefined } as never}
        setAnswers={setAnswers}
        select={vi.fn()}
        error="Plan error"
      />,
    );
    expect(container.querySelector(".questionnaire-error")?.textContent).toBe("Plan error");
    const options = container.querySelectorAll<HTMLButtonElement>(".auth-option");
    fireEvent.click(options[0]);
    const first = setAnswers.mock.calls[0][0] as (prev: Record<string, unknown>) => Record<string, unknown>;
    expect(first({ daysPerWeek: 4, generatePlan: undefined })).toEqual({ daysPerWeek: 4, generatePlan: true });
    fireEvent.click(options[1]);
    const second = setAnswers.mock.calls[1][0] as (prev: Record<string, unknown>) => Record<string, unknown>;
    expect(second({ daysPerWeek: 4, generatePlan: true })).toEqual({ daysPerWeek: 4, generatePlan: false });
  });
});
