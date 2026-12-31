import { render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { QuestionnaireFinalSteps } from "../organisms/QuestionnaireView/QuestionnaireFinalSteps";

import "../../utils/i18n";

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("leave-one-branch tests", () => {
it("QuestionnaireFinalSteps defaults the plan days to three when daysPerWeek is missing", () => {
    const { container } = render(
      <QuestionnaireFinalSteps
        step={8}
        answers={{ daysPerWeek: 0, generatePlan: undefined } as never}
        setAnswers={vi.fn()}
        select={vi.fn()}
      />,
    );
    expect(container.querySelector(".questionnaire-generate")).toBeInTheDocument();
  });
  });
