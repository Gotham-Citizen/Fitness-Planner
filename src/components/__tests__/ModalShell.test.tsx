import { fireEvent,render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ModalShell } from "../molecules";

import "../../utils/i18n";

describe("ModalShell (part 1)", () => {
const mediaQuery = (matches = false) => vi.fn(() => ({
  matches,
  media: "",
  onchange: null,
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
  addListener: vi.fn(),
  removeListener: vi.fn(),
  dispatchEvent: vi.fn(() => false),
}));

beforeEach(() => {
  vi.stubGlobal("matchMedia", mediaQuery());
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("remaining molecule and organism branches", () => {
it("renders ModalShell without a footer", () => {
    render(<ModalShell><span>body</span></ModalShell>);
    expect(screen.getByText("body")).toBeInTheDocument();
  });
  });
});

describe("ModalShell (part 2)", () => {
afterEach(() => {
  vi.useRealTimers();
});

describe("ModalShell", () => {
it("renders header, body and footer renderer", () => {
    vi.useFakeTimers();
    const onClose = vi.fn();
    render(
      <ModalShell
        label="Dialog"
        title="Title"
        onClose={onClose}
        closeLabel="Close"
        footer={(close: () => void) => <button type="button" onClick={close}>Done</button>}
      />,
    );
    expect(screen.getByRole("dialog", { name: "Dialog" })).toBeInTheDocument();
    expect(screen.getByText("Title")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    vi.runAllTimers();
    expect(onClose).toHaveBeenCalled();
  });

it("puts the footer inside the form body when requested", () => {
    const { container } = render(
      <ModalShell bodyAs="form" footerInsideBody title="Form" footer={<span>Foot</span>} showCloseButton={false}>
        <span>Body</span>
      </ModalShell>,
    );
    expect(container.querySelector("form.modal-body .modal-footer")).toBeInTheDocument();
    expect(screen.queryByRole("button")).toBeNull();
  });
  });
});
