import { render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { SwipeSwitch } from "../atoms/SwipeSwitch/SwipeSwitch";

import "../../utils/i18n";

beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(() => ({
    matches: true,
    media: "",
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(() => false),
  })));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const wheel = (dx: number, dy = 0, extra: Record<string, unknown> = {}) => {
  const event = new WheelEvent("wheel", { deltaX: dx, deltaY: dy, bubbles: true, cancelable: true });
  for (const [key, value] of Object.entries(extra)) {
    Object.defineProperty(event, key, { value });
  }
  return event;
};

describe("SwipeSwitch wheel flows", () => {
  it("ignores pinch wheels and wheels over a horizontal rail", () => {
    let now = 0;
    vi.spyOn(performance, "now").mockImplementation(() => now);
    const onCommit = vi.fn();
    const { container } = render(
      <SwipeSwitch enabled index={0} count={3} onCommit={onCommit}>
        <div data-swipe-group="true">Tabs</div>
      </SwipeSwitch>,
    );
    const strip = container.querySelector("[data-swipe-group]") as HTMLElement;

    now += 16;
    expect(strip.dispatchEvent(wheel(-30, 0, { ctrlKey: true }))).toBe(true);
    expect(onCommit).not.toHaveBeenCalled();

    const rail = document.createElement("div");
    rail.style.overflowX = "auto";
    Object.defineProperty(rail, "scrollWidth", { value: 300, configurable: true });
    Object.defineProperty(rail, "clientWidth", { value: 100, configurable: true });
    rail.scrollLeft = 50;
    const item = document.createElement("button");
    item.type = "button";
    rail.append(item);
    strip.append(rail);
    now += 400;
    item.dispatchEvent(wheel(-30, 0));
    expect(onCommit).not.toHaveBeenCalled();
  });
});
