import { fireEvent,render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { JellyRadio } from "../atoms";

import "../../utils/i18n";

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

describe("JellyRadio part 1", () => {
  beforeEach(() => {
  vi.stubGlobal("matchMedia", matchMediaMock());
  vi.stubGlobal("requestAnimationFrame", vi.fn((cb: FrameRequestCallback) => { cb(0); return 0; }));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

  afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

  describe("JellyRadio disabled and className branches", () => {
it("renders an icon, custom className and disabled state", () => {
    const { container } = render(
      <JellyRadio
        ariaLabel="Choice"
        items={[{ value: "a", label: "A", icon: "★" }]}
        value="a"
        disabled
        className="extra"
      />,
    );
    const group = container.querySelector(".jelly-radio") as HTMLElement;
    expect(group).toHaveClass("extra");
    expect(group).toHaveAttribute("data-disabled", "");
    expect(group.querySelector(".jelly-radio__icon")).not.toBeNull();
  });
  });
});

describe("JellyRadio part 2", () => {
  afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

  describe("leave-one-branch tests", () => {
it("JellyRadio tab-stops on the first enabled chip when nothing is selected", () => {
    render(
      <JellyRadio
        items={[
          { value: "a", label: "A" },
          { value: "b", label: "B", disabled: true },
        ]}
        ariaLabel="Pick"
      />,
    );
    expect(screen.getAllByRole("radio")[0]).toHaveAttribute("tabindex", "0");
  });
  });
});

describe("JellyRadio part 3", () => {
  afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.innerHTML = "";
});

  describe("atoms", () => {
it("renders jelly radio chips and handles clicks and keyboard", () => {
    vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: true })));
    const onChange = vi.fn();
    render(
      <JellyRadio
        ariaLabel="Focus"
        items={["chest", { value: "back", label: "Back", disabled: true }, "legs"]}
        value="chest"
        onChange={onChange}
        allowDeselect
      />,
    );
    const radios = screen.getAllByRole("radio");
    expect(radios).toHaveLength(3);
    expect(radios[0]).toHaveAttribute("aria-checked", "true");
    fireEvent.click(radios[0]);
    expect(onChange).toHaveBeenCalledWith(null, -1);
    fireEvent.keyDown(radios[0], { key: "ArrowRight" });
    expect(onChange).toHaveBeenCalledWith("legs", 2);
    fireEvent.keyDown(radios[0], { key: "Home" });
    fireEvent.click(radios[2]);
    expect(onChange).toHaveBeenCalledWith("legs", 2);

    const { container } = render(<JellyRadio ariaLabel="Empty" items={[]} />);
    expect(container).toBeEmptyDOMElement();
  });
  });
});
