import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { FloatingField } from "../molecules";

import "../../utils/i18n";

afterEach(() => {
  vi.useRealTimers();
});

describe("FloatingField", () => {
it("wires the label, hint and description ids", () => {
    const { container } = render(
      <FloatingField
        id="email"
        label="Email"
        hint="We never share it"
        className="extra"
        inputClassName="input-extra"
        aria-describedby="form-error"
        value=""
        onChange={() => {}}
      />,
    );
    const input = container.querySelector("#email") as HTMLInputElement;
    expect(input).toBeInTheDocument();
    expect(input).toHaveAttribute("aria-describedby", "form-error email-hint");
    expect(container.querySelector("label")?.getAttribute("for")).toBe("email");
    expect(container.querySelector(".floating-field.extra")).toBeInTheDocument();
    expect(container.querySelector(".floating-field__input.input-extra")).toBeInTheDocument();
    expect(screen.getByText("We never share it")).toHaveAttribute("id", "email-hint");
  });

it("renders without a hint", () => {
    const { container } = render(<FloatingField label="Name" value="" onChange={() => {}} />);
    expect(container.querySelector(".floating-field__hint")).toBeNull();
  });
  });
