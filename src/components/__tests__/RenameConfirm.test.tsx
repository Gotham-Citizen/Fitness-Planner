import { createRef } from "react";

import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach,describe, expect, it, vi } from "vitest";

import { RenameConfirm } from "../molecules/SavePanel/RenameConfirm";

import "../../utils/i18n";

const matchMediaStub = (matches: boolean) => () => ({
  matches,
  media: "",
  onchange: null,
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
  addListener: vi.fn(),
  removeListener: vi.fn(),
  dispatchEvent: vi.fn(() => false),
});





describe("RenameConfirm part 1", () => {
  describe("RenameConfirm branch gaps", () => {
it("renders the inline, resolving state and wires both actions", () => {
    const onConfirm = vi.fn();
    const onDecline = vi.fn();
    const confirmRef = createRef<HTMLButtonElement>();
    render(
      <RenameConfirm
        inline
        pendingRename={{ existing: { id: "l1", name: "Push" }, proposed: "push" }}
        busy={false}
        renaming={false}
        resolving
        confirmRef={confirmRef}
        onConfirm={onConfirm}
        onDecline={onDecline}
        t={(key, options) => `${key}${options ? JSON.stringify(options) : ""}`}
      />,
    );
    const alert = screen.getByRole("alert");
    expect(alert).toHaveClass("rename-confirm", "rename-confirm-inline");
    const buttons = screen.getAllByRole("button");
    expect(buttons[0]).toBe(confirmRef.current);
    expect(buttons[1]).toHaveTextContent("save.adding");
    fireEvent.click(buttons[0]);
    fireEvent.click(buttons[1]);
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onDecline).toHaveBeenCalledTimes(1);
  });

it("renders the non-inline renaming state and disables both actions while busy", () => {
    const onConfirm = vi.fn();
    const onDecline = vi.fn();
    const confirmRef = createRef<HTMLButtonElement>();
    render(
      <RenameConfirm
        pendingRename={{ existing: { id: "l1", name: "Push" }, proposed: "push" }}
        busy
        renaming
        resolving={false}
        confirmRef={confirmRef}
        onConfirm={onConfirm}
        onDecline={onDecline}
        t={(key, options) => `${key}${options ? JSON.stringify(options) : ""}`}
      />,
    );
    const alert = screen.getByRole("alert");
    expect(alert).toHaveClass("rename-confirm");
    expect(alert).not.toHaveClass("rename-confirm-inline");
    const buttons = screen.getAllByRole("button");
    expect(buttons[0]).toBeDisabled();
    expect(buttons[0]).toHaveTextContent("save.renaming");
    expect(buttons[1]).toBeDisabled();
    expect(buttons[1]).toHaveTextContent("save.noAddTo{\"name\":\"Push\"}");
    fireEvent.click(buttons[0]);
    fireEvent.click(buttons[1]);
    expect(onConfirm).not.toHaveBeenCalled();
    expect(onDecline).not.toHaveBeenCalled();
  });
  });
});

describe("RenameConfirm part 2", () => {
  beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(matchMediaStub(true)));
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

  afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.innerHTML = "";
});

  describe("RenameConfirm prop defaults", () => {
it("falls back to the plain, renaming, not-resolving, busy state", () => {
    const onConfirm = vi.fn();
    const onDecline = vi.fn();
    render(
      <RenameConfirm
        pendingRename={{ existing: { id: "l2", name: "Pull" }, proposed: "pull" }}
        busy
        renaming
        resolving={false}
        confirmRef={createRef<HTMLButtonElement>()}
        onConfirm={onConfirm}
        onDecline={onDecline}
        t={(key) => key}
      />,
    );
    const alert = screen.getByRole("alert");
    expect(alert).toHaveClass("rename-confirm");
    expect(alert).not.toHaveClass("rename-confirm-inline");
    const [confirm, decline] = screen.getAllByRole("button");
    expect(confirm).toHaveTextContent("save.renaming");
    expect(decline).toHaveTextContent("save.noAddTo");
    expect(confirm).toBeDisabled();
    expect(decline).toBeDisabled();
    fireEvent.click(confirm);
    fireEvent.click(decline);
    expect(onConfirm).not.toHaveBeenCalled();
    expect(onDecline).not.toHaveBeenCalled();
  });
  });
});

describe("RenameConfirm part 3", () => {
  describe("RenameConfirm branch gaps", () => {
it("renders inline confirm with resolving copy and busy buttons", () => {
    const t = vi.fn((key: string) => key);
    const { container } = render(
      <RenameConfirm
        inline
        pendingRename={{ existing: { id: "l1", name: "Push" }, proposed: "push" }}
        busy
        renaming={false}
        resolving
        confirmRef={createRef<HTMLButtonElement>()}
        onConfirm={vi.fn()}
        onDecline={vi.fn()}
        t={t}
      />,
    );
    expect(container.querySelector(".rename-confirm-inline")).toBeInTheDocument();
    const buttons = container.querySelectorAll("button");
    expect(buttons).toHaveLength(2);
    expect(buttons[0]).toBeDisabled();
    expect(buttons[1]).toBeDisabled();
    expect(buttons[1]).toHaveTextContent("save.adding");
  });
  });
});
