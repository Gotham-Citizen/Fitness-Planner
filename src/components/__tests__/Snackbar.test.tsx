import { render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { Snackbar, Toast } from "../atoms"

describe("Snackbar and Toast branches", () => {
  it("renders a Snackbar without an action when label or handler is missing", () => {
    const plain = render(<Snackbar message="Saved" />);
    expect(plain.container.querySelector(".app-snackbar__message")?.textContent).toBe("Saved");
    expect(plain.container.querySelector(".app-snackbar__action")).toBeNull();

    const labelOnly = render(<Snackbar message="Saved" actionLabel="Undo" />);
    expect(labelOnly.container.querySelector(".app-snackbar__action")).toBeNull();
  });

  it("renders and fires the Snackbar action when both label and handler exist", () => {
    const onAction = vi.fn();
    const { container } = render(<Snackbar message="Deleted" actionLabel="Undo" onAction={onAction} />);
    const button = container.querySelector(".app-snackbar__action") as HTMLButtonElement;
    expect(button).toBeInTheDocument();
    expect(button).toHaveTextContent("Undo");
    button.click();
    expect(onAction).toHaveBeenCalledTimes(1);
  });

  it("renders nothing without a Toast and adds the leaving class to a departing Toast", () => {
    const empty = render(<Toast toast={null} />);
    expect(empty.container).toBeEmptyDOMElement();

    const { container } = render(<Toast toast={{ id: 7, message: "Done", leaving: true }} />);
    const toast = container.querySelector(".app-toast") as HTMLElement;
    expect(toast).toHaveClass("is-leaving");
    expect(toast.textContent).toBe("Done");

    const { container: settled } = render(<Toast toast={{ id: 8, message: "Done", leaving: false }} />);
    expect(settled.querySelector(".app-toast")).not.toHaveClass("is-leaving");
  });
});
