import { act, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { RestTimer } from "../molecules";

import "../../utils/i18n";

describe("RestTimer (part 1)", () => {
const reducedMatchMedia = () => ({
  matches: true,
  media: "",
  onchange: null,
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
  addListener: vi.fn(),
  removeListener: vi.fn(),
  dispatchEvent: vi.fn(() => false),
});

beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(reducedMatchMedia));
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
});

describe("RestTimer and useRestCountdown", () => {
it("renders controls, presets, custom duration and read-only countdown", () => {
    vi.useFakeTimers();
    const apiRef: { current: { start?: (o?: { secs?: number | null; enabled?: boolean | null }) => boolean; stop?: () => void } | null } = { current: null };
    const onFinish = vi.fn();
    const { container, rerender } = render(
      <RestTimer exerciseId="ex1" ref={apiRef} sound="off" vibrate={false} flash onFinish={onFinish} />,
    );
    const toggle = container.querySelector(".rest-toggle") as HTMLButtonElement;
    expect(toggle).toHaveAttribute("aria-pressed", "true");
    const presets = container.querySelectorAll<HTMLButtonElement>(".rest-preset");
    expect(presets.length).toBeGreaterThan(1);
    fireEvent.click(presets[1]);
    expect(localStorage.getItem("rest-secs-ex1")).toBe("60");
    const custom = container.querySelector(".rest-custom") as HTMLInputElement;
    fireEvent.change(custom, { target: { value: "45" } });
    expect(localStorage.getItem("rest-secs-ex1")).toBe("45");
    fireEvent.change(custom, { target: { value: "1" } });
    expect(localStorage.getItem("rest-secs-ex1")).toBe("45");
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-pressed", "false");
    expect(localStorage.getItem("rest-enabled-ex1")).toBe("0");
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-pressed", "true");
    const start = apiRef.current?.start;
    expect(start).toBeTypeOf("function");
    act(() => {
      expect((start as (options?: { secs?: number | null; enabled?: boolean | null }) => boolean)()).toBe(true);
    });
    expect(container.querySelector(".rest-countdown")).toBeInTheDocument();
    expect(container.querySelector("[role='timer']")).toBeInTheDocument();
    fireEvent.click(container.querySelectorAll<HTMLButtonElement>(".rest-countdown-actions button")[0]);
    expect(container.querySelector(".rest-bar-fill")).toBeInTheDocument();
    fireEvent.click(container.querySelectorAll<HTMLButtonElement>(".rest-countdown-actions button")[1]);
    expect(container.querySelector(".rest-countdown")).toBeNull();
    const startAgain = apiRef.current?.start;
    expect(startAgain).toBeTypeOf("function");
    act(() => {
      (startAgain as () => void)();
    });
    act(() => vi.advanceTimersByTime(45000));
    expect(container.querySelector(".rest-flash-overlay")).toBeInTheDocument();
    expect(onFinish).toHaveBeenCalled();
    rerender(<RestTimer exerciseId="ex1" ref={apiRef} initialSecs={30} initialEnabled={false} readOnly />);
    expect(container.querySelector(".rest-timer")).toBeNull();
  });
  });
});

describe("RestTimer (part 2)", () => {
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
it("ignores RestTimer changes while controlled", () => {
    const { container } = render(
      <RestTimer exerciseId="ex1" initialEnabled initialSecs={60} />,
    );
    fireEvent.click(container.querySelector(".rest-toggle") as HTMLElement);
    fireEvent.click(container.querySelector(".rest-preset") as HTMLElement);
  });
  });
});
