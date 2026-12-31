import { act,fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach,describe, expect, it, vi } from "vitest";

import { LeavePrompt } from "../molecules";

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

describe("LeavePrompt part 1", () => {
  afterEach(() => {
  vi.useRealTimers();
});

  describe("LeavePrompt", () => {
it("stays closed when open is false", () => {
    render(<LeavePrompt open={false} onStay={vi.fn()} onLeave={vi.fn()} />);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

it("renders copy, reaction and handles choices and Escape", () => {
    const onStay = vi.fn();
    const onLeave = vi.fn();
    vi.useFakeTimers();
    const { rerender } = render(
      <LeavePrompt
        open
        onStay={onStay}
        onLeave={onLeave}
        reaction={{ captionKey: "meme.captions.leave", media: "/memes/a.png" }}
      />,
    );
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByAltText(/meme/i)).toBeInTheDocument();
    fireEvent.keyDown(document, { key: "Escape" });
    vi.runAllTimers();
    expect(onStay).toHaveBeenCalled();

    rerender(<LeavePrompt open onStay={onStay} onLeave={onLeave} addFlow />);
    fireEvent.click(screen.getByRole("button", { name: /leave/i }));
    vi.runAllTimers();
    expect(onLeave).toHaveBeenCalled();

    rerender(<LeavePrompt open onStay={onStay} onLeave={onLeave} postFinish />);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });
  });
});

describe("LeavePrompt part 2", () => {
  afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

  describe("remaining simple gaps", () => {
it("closes LeavePrompt from the stay button", () => {
    vi.useFakeTimers();
    const onStay = vi.fn();
    render(<LeavePrompt open onStay={onStay} onLeave={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: /stay/i }));
    act(() => { vi.runAllTimers(); });
    expect(onStay).toHaveBeenCalled();
  });
  });
});

describe("LeavePrompt part 3", () => {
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
it("ignores non-Escape keys in LeavePrompt", () => {
    render(<LeavePrompt open onStay={vi.fn()} onLeave={vi.fn()} />);
    fireEvent.keyDown(document, { key: "a" });
  });
  });
});
