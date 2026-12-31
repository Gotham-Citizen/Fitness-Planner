import { render, screen } from "@testing-library/react";

import { FieldError } from "../atoms";

describe("FieldError", () => {
  it("renders nothing when empty", () => {
    const { container } = render(<FieldError error="" />);
    expect(container).toBeEmptyDOMElement();
  });

  it("renders an alert with the message", () => {
    render(<FieldError error="Name is required" />);
    expect(screen.getByRole("alert")).toHaveTextContent("Name is required");
  });
});
