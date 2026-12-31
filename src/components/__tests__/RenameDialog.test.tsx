import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { RenameDialog } from "../molecules";

import "../../utils/i18n";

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

const mediaQuery_16 = (matches = false) => vi.fn(() => ({
  matches,
  media: "",
  onchange: null,
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
  addListener: vi.fn(),
  removeListener: vi.fn(),
  dispatchEvent: vi.fn(() => false),
}));

const mediaQuery_17 = () => ({
  matches: false,
  media: "",
  onchange: null,
  addListener: vi.fn(),
  removeListener: vi.fn(),
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
  dispatchEvent: vi.fn(() => false),
});

const mediaQuery_19 = () => ({
  matches: false,
  media: "",
  onchange: null,
  addListener: vi.fn(),
  removeListener: vi.fn(),
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
  dispatchEvent: vi.fn(() => false),
});

describe("RenameDialog part 1", () => {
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
it("blocks RenameDialog close while a rename is busy", async () => {
    const onClose = vi.fn();
    const onRename = vi.fn(() => new Promise<never>(() => {}));
    render(<RenameDialog currentName="Old" onRename={onRename} onClose={onClose} />);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "New" } });
    const buttons = screen.getAllByRole("button");
    await act(async () => {
      fireEvent.click(buttons[buttons.length - 1]);
      await Promise.resolve();
    });
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).not.toHaveBeenCalled();
  });
  });
});

describe("RenameDialog part 2", () => {
  beforeEach(() => {
  vi.stubGlobal("matchMedia", mediaQuery_16());
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

  afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

  describe("final simple branch coverage", () => {
it("handles RenameDialog close attempts while busy and idle", () => {
    vi.stubGlobal("matchMedia", mediaQuery_16(true));
    const onClose = vi.fn();
    const pending = new Promise(() => {});
    const onRename = vi.fn(() => pending as never);
    const first = render(
      <RenameDialog currentName="Push" onRename={onRename} onClose={onClose} />,
    );
    fireEvent.keyDown(first.getByRole("textbox"), { key: "Enter" });
    act(() => {
      fireEvent.click(first.container.querySelector(".modal-overlay") as HTMLElement);
    });
    expect(onClose).not.toHaveBeenCalled();
    first.unmount();

    const idleClose = vi.fn();
    const second = render(
      <RenameDialog currentName="Push" onRename={vi.fn()} onClose={idleClose} />,
    );
    act(() => {
      fireEvent.click(second.container.querySelector(".modal-overlay") as HTMLElement);
    });
    expect(idleClose).toHaveBeenCalled();
  });
  });
});

describe("RenameDialog part 3", () => {
  beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(mediaQuery_17));
  vi.stubGlobal("ResizeObserver", class {
    observe = vi.fn();
    disconnect = vi.fn();
    unobserve = vi.fn();
  });
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

  afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

  describe("coverage remaining targets", () => {
it("closes an idle RenameDialog from the overlay", () => {
    vi.useFakeTimers();
    const onClose = vi.fn();
    const { container } = render(
      <RenameDialog currentName="Push" onRename={vi.fn()} onClose={onClose} />,
    );
    fireEvent.click(container.querySelector(".modal-overlay") as HTMLElement);
    act(() => { vi.runAllTimers(); });
    expect(onClose).toHaveBeenCalled();
  });
  });
});

describe("RenameDialog part 4", () => {
  afterEach(() => {
  vi.useRealTimers();
});

  describe("RenameDialog", () => {
it("renames on Enter and closes", async () => {
    const onRename = vi.fn().mockResolvedValue({ id: "l1", name: "Legs" });
    const onClose = vi.fn();
    render(<RenameDialog currentName="Push" onRename={onRename} onClose={onClose} />);
    const input = screen.getByRole("textbox");
    fireEvent.change(input, { target: { value: " Legs " } });
    fireEvent.keyDown(input, { key: "Enter" });
    await waitFor(() => expect(onRename).toHaveBeenCalledWith("Legs", { checkConflict: true }));
    expect(onClose).toHaveBeenCalled();
  });

it("asks for confirmation on a conflict and force-renames", async () => {
    const onRename = vi.fn()
      .mockResolvedValueOnce({ status: "conflict", proposed: "Legs" })
      .mockResolvedValueOnce({ id: "l1", name: "Legs" });
    const onClose = vi.fn();
    render(<RenameDialog currentName="Push" onRename={onRename} onClose={onClose} />);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "Legs" } });
    fireEvent.keyDown(screen.getByRole("textbox"), { key: "Enter" });
    await waitFor(() => expect(screen.getByRole("alert")).toBeInTheDocument());
    const buttons = screen.getAllByRole("button");
    fireEvent.click(buttons[buttons.length - 1]);
    await waitFor(() => expect(onRename).toHaveBeenLastCalledWith("Legs", { checkConflict: false }));
    expect(onClose).toHaveBeenCalled();
  });

it("keeps the dialog open on failure and ignores empty names", async () => {
    const onRename = vi.fn().mockResolvedValueOnce(null);
    const onClose = vi.fn();
    render(<RenameDialog currentName="Push" onRename={onRename} onClose={onClose} />);
    const input = screen.getByRole("textbox");
    fireEvent.change(input, { target: { value: "   " } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onRename).not.toHaveBeenCalled();
    fireEvent.change(input, { target: { value: "Legs" } });
    fireEvent.keyDown(input, { key: "Enter" });
    await waitFor(() => expect(onRename).toHaveBeenCalled());
    expect(onClose).not.toHaveBeenCalled();
  });
  });
});

describe("RenameDialog part 5", () => {
  afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

  describe("remaining simple gaps", () => {
it("closes an idle RenameDialog on Escape", () => {
    vi.useFakeTimers();
    const onClose = vi.fn();
    render(<RenameDialog currentName="Push" onRename={vi.fn()} onClose={onClose} />);
    fireEvent.keyDown(document, { key: "Escape" });
    act(() => { vi.runAllTimers(); });
    expect(onClose).toHaveBeenCalled();
  });
  });
});

describe("RenameDialog part 6", () => {
  beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(mediaQuery_19));
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

  afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

  describe("RenameDialog branch edges", () => {
  it("ignores other keys and refuses to close while busy", async () => {
    let resolveRename: ((value: { id: string; name: string; exercises: never[] }) => void) | null = null;
    const onRename = vi.fn(
      () =>
        new Promise<{ id: string; name: string; exercises: never[] }>((resolve) => {
          resolveRename = resolve;
        }),
    );
    const onClose = vi.fn();
    render(<RenameDialog currentName="Push" onRename={onRename} onClose={onClose} />);
    const input = screen.getByDisplayValue("Push");
    fireEvent.keyDown(input, { key: "a" });
    expect(onRename).not.toHaveBeenCalled();

    fireEvent.keyDown(input, { key: "Enter" });
    expect(onRename).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(document, { key: "Escape" });
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 50)); });
    expect(onClose).not.toHaveBeenCalled();
    await act(async () => {
      resolveRename?.({ id: "l1", name: "Push", exercises: [] });
      await Promise.resolve();
    });
    await waitFor(() => expect(onClose).toHaveBeenCalled());
  });
});
});

describe("RenameDialog part 7", () => {
  beforeEach(() => {
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

  afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.documentElement.removeAttribute("data-theme");
});

  describe("batch 1 molecule branches", () => {
it("RenameDialog commits on Enter", async () => {
    const onClose = vi.fn();
    const onRename = vi.fn(async () => ({ id: "l1", name: "Push Day", exercises: [] }));
    render(<RenameDialog currentName="Push" onRename={onRename} onClose={onClose} />);
    const input = screen.getByDisplayValue("Push");
    fireEvent.change(input, { target: { value: "Push Day" } });
    fireEvent.keyDown(input, { key: "Enter" });
    await vi.waitFor(() => expect(onClose).toHaveBeenCalled());
  });

it("RenameDialog ignores Enter during IME composition and reports a conflict without a proposal", async () => {
    const onRename = vi.fn(async () => ({ status: "conflict" }));
    const onClose = vi.fn();
    render(<RenameDialog currentName="Push" onRename={onRename} onClose={onClose} />);
    const input = screen.getByDisplayValue("Push");
    fireEvent.change(input, { target: { value: "Push Day" } });
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", isComposing: true, bubbles: true }));
    expect(onRename).not.toHaveBeenCalled();

    input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    await vi.waitFor(() => expect(screen.getByRole("alert")).toBeInTheDocument());
    expect(screen.getByRole("alert")).toHaveTextContent("Push Day");
    expect(onClose).not.toHaveBeenCalled();
  });
  });
});
