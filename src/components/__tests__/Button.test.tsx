import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { Button } from "../atoms";

describe("Button", () => {
  it("renders a primary button by default", () => {
    render(<Button>Save</Button>);
    const button = screen.getByRole("button", { name: "Save" });
    expect(button).toHaveClass("primary-button");
    expect(button).toHaveAttribute("type", "button");
  });

  it("applies variant, size, tone and state classes", () => {
    render(
      <Button variant="ghost" size="small" tone="danger-text" active failed>
        Delete
      </Button>,
    );
    const button = screen.getByRole("button", { name: "Delete" });
    expect(button).toHaveClass("ghost-button", "small", "danger-text", "is-active", "is-failed");
  });

  it("shows retryLabel instead of children when failed", () => {
    render(
      <Button failed retryLabel="Retry">
        Save
      </Button>,
    );
    expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();
    expect(screen.queryByText("Save")).not.toBeInTheDocument();
  });

  it("calls onClick when clicked", async () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Click</Button>);
    await userEvent.click(screen.getByRole("button", { name: "Click" }));
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});
