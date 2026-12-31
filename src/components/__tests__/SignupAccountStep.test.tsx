import { fireEvent, render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { SignupAccountStep } from "../organisms/AuthView/SignupAccountStep";

import "../../utils/i18n";

describe("auth step option clicks", () => {
it("clears errors when choosing to generate a plan", () => {
    const setGeneratePlan = vi.fn();
    const clearError = vi.fn();
    const form = { generatePlan: "no", setGeneratePlan, clearError } as never;
    render(
      <SignupAccountStep
        form={form}
        email=""
        setEmail={vi.fn()}
        password=""
        setPassword={vi.fn()}
        errorAria={{} as never}
      />,
    );
    fireEvent.click(document.querySelectorAll(".auth-option")[0]);
    expect(setGeneratePlan).toHaveBeenCalledWith("yes");
    expect(clearError).toHaveBeenCalled();
  });
  });
