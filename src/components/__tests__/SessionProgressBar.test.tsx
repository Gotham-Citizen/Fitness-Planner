import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { SessionProgressBar } from "../molecules";

import "../../utils/i18n";

describe("SessionProgressBar (part 1)", () => {
const matchMediaMock = (matches = false) => vi.fn(() => ({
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
  vi.stubGlobal("matchMedia", matchMediaMock());
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("SessionProgressBar key and callback guards", () => {
it("ignores unrelated keys and missing selection callbacks", () => {
    const onSelect = vi.fn();
    const first = render(<SessionProgressBar current={0} total={2} onSelect={onSelect} />);
    const segment = first.container.querySelector(".session-progress-segment") as HTMLElement;
    fireEvent.keyDown(segment, { key: "a" });
    expect(onSelect).not.toHaveBeenCalled();
    first.unmount();

    const second = render(<SessionProgressBar current={0} total={2} />);
    const noCallback = second.container.querySelector(".session-progress-segment") as HTMLElement;
    fireEvent.keyDown(noCallback, { key: "Enter" });
    expect(second.container.querySelector(".session-progress")).toBeInTheDocument();
  });
  });
});

describe("SessionProgressBar (part 2)", () => {
afterEach(() => {
  vi.useRealTimers();
});

describe("SessionProgressBar", () => {
it("renders nothing without movements", () => {
    const { container } = render(<SessionProgressBar current={0} total={0} />);
    expect(container).toBeEmptyDOMElement();
  });

it("reports progress and selects movements by click and keyboard", () => {
    const onSelect = vi.fn();
    render(<SessionProgressBar current={1} total={3} onSelect={onSelect} />);
    const bar = screen.getByRole("progressbar");
    expect(bar).toHaveAttribute("aria-valuenow", "2");
    expect(bar).toHaveAttribute("aria-valuemax", "3");
    const buttons = screen.getAllByRole("button");
    expect(buttons[0]).toHaveClass("is-reached");
    expect(buttons[1]).toHaveClass("is-active");
    fireEvent.click(buttons[0]);
    expect(onSelect).toHaveBeenCalledWith(0);
    fireEvent.keyDown(buttons[2], { key: "Enter" });
    expect(onSelect).toHaveBeenCalledWith(2);
    fireEvent.keyDown(buttons[2], { key: " " });
    expect(onSelect).toHaveBeenCalledTimes(3);
  });
  });
});
