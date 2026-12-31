import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { SearchBar } from "../molecules";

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

describe("SearchBar part 1", () => {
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
it("marks SearchBar with an error", () => {
    vi.useFakeTimers();
    const { container } = render(<SearchBar value="" error="bad" />);
    act(() => { vi.advanceTimersByTime(500); });
    expect(container.querySelector(".is-error")).toBeInTheDocument();
  });
  });
});

describe("SearchBar part 2", () => {
  afterEach(() => {
  vi.useRealTimers();
});

  describe("SearchBar", () => {
it("emits changes and clears", () => {
    const onChange = vi.fn();
    const onClear = vi.fn();
    render(<SearchBar value="squat" onChange={onChange} onClear={onClear} ariaLabel="Search" clearLabel="Clear" />);
    const input = screen.getByLabelText("Search");
    expect(input).toHaveValue("squat");
    fireEvent.change(input, { target: { value: "press" } });
    expect(onChange).toHaveBeenCalledWith("press");
    fireEvent.click(screen.getByRole("button", { name: "Clear" }));
    expect(onClear).toHaveBeenCalled();
  });

it("waits for IME composition before emitting", () => {
    const onChange = vi.fn();
    render(<SearchBar value="" onChange={onChange} ariaLabel="Search" showClear={false} />);
    const input = screen.getByLabelText("Search");
    fireEvent.compositionStart(input);
    fireEvent.change(input, { target: { value: "j" } });
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.compositionEnd(input, { target: { value: "juan" } });
    expect(onChange).toHaveBeenCalledWith("juan");
  });

it("shows error text and marks the input invalid", () => {
    const { container } = render(<SearchBar value="" ariaLabel="Search" error="Nothing found" />);
    expect(screen.getByRole("alert")).toHaveTextContent("Nothing found");
    expect(screen.getByLabelText("Search")).toHaveAttribute("aria-invalid", "true");
    expect(container.querySelector(".planner-search-input.is-error")).toBeInTheDocument();
  });
  });
});

describe("SearchBar part 3", () => {
  describe("SearchBar branch edges", () => {
  it("shows the error style and ignores composing input events", () => {
    const onChange = vi.fn();
    const { container } = render(
      <SearchBar value="" onChange={onChange} error="bad" ariaLabel="Search" />,
    );
    const input = container.querySelector("input") as HTMLInputElement;
    expect(input.className).toContain("is-error");
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
    setter?.call(input, "x");
    input.dispatchEvent(new InputEvent("input", { bubbles: true, isComposing: true }));
    expect(onChange).not.toHaveBeenCalled();
  });

  it("adds the shaking class while the error enters", () => {
    vi.useFakeTimers();
    const { container } = render(<SearchBar value="" onChange={vi.fn()} error="bad" ariaLabel="Search" />);
    const input = container.querySelector("input") as HTMLInputElement;
    act(() => { vi.advanceTimersByTime(1); });
    expect(input.className).toContain("is-shaking");
    act(() => { vi.advanceTimersByTime(500); });
    expect(input.className).not.toContain("is-shaking");
    vi.useRealTimers();
  });
});
});

describe("SearchBar part 4", () => {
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
it("SearchBar keeps the local draft while composing", () => {
    const onChange = vi.fn();
    const { rerender, container } = render(<SearchBar value="a" onChange={onChange} ariaLabel="Search" />);
    const input = container.querySelector("input") as HTMLInputElement;
    fireEvent.compositionStart(input);
    fireEvent.change(input, { target: { value: "ab" } });
    rerender(<SearchBar value="zzz" onChange={onChange} ariaLabel="Search" />);
    expect(input.value).toBe("ab");
    fireEvent.compositionEnd(input);
    rerender(<SearchBar value="zzz2" onChange={onChange} ariaLabel="Search" />);
    expect(input.value).toBe("zzz2");
  });
  });
});
