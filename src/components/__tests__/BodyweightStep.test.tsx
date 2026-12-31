import { fireEvent, render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { BodyweightStep } from "../organisms/AuthView/steps/BodyweightStep";

import "../../utils/i18n";

describe("auth step option clicks", () => {
it("clears errors when switching bodyweight units", () => {
    const setBodyweightUnit = vi.fn();
    const clearError = vi.fn();
    const form = { bodyweight: "", bodyweightUnit: "kg", setBodyweightUnit, clearError } as never;
    render(<BodyweightStep form={form} errorAria={{} as never} />);
    fireEvent.click(document.querySelectorAll(".auth-option")[1]);
    expect(setBodyweightUnit).toHaveBeenCalledWith("lbs");
    expect(clearError).toHaveBeenCalled();
  });
  });
