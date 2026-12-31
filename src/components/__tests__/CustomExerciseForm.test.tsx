import { act, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { CustomExerciseForm } from "../molecules/CustomExerciseForm/CustomExerciseForm";

import "../../utils/i18n";

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("below-90 branch tests", () => {
it("CustomExerciseForm tolerates missing hierarchy and equipment lists", () => {
    render(<CustomExerciseForm onCreate={vi.fn()} onClose={vi.fn()} />);
    expect(document.querySelector(".custom-exercise-form")).toBeInTheDocument();
  });

it("keeps the single instruction step when its remove handler runs", () => {
    const { container } = render(<CustomExerciseForm onCreate={vi.fn()} onClose={vi.fn()} />);
    const remove = container.querySelector(".custom-exercise-step button") as HTMLButtonElement;
    expect(remove).toBeDisabled();
    const key = Object.keys(remove).find((name) => name.startsWith("__reactProps$"))!;
    const props = (remove as unknown as Record<string, { onClick?: () => void }>)[key];
    act(() => props.onClick?.());
    expect(container.querySelectorAll(".custom-exercise-step")).toHaveLength(1);
  });
  });
