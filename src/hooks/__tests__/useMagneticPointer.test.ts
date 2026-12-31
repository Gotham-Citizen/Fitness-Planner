import { act, fireEvent, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useMagneticPointer } from "../useMagneticPointer";

const mediaQuery = (matches: boolean) => ({
  matches,
  media: "",
  onchange: null,
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
  addListener: vi.fn(),
  removeListener: vi.fn(),
  dispatchEvent: vi.fn(() => false),
});

beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(() => mediaQuery(true)));
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("useMagneticPointer", () => {
const attachButton = (rect = { left: 100, top: 100, right: 200, bottom: 150 }) => {
    const button = document.createElement("button");
    button.textContent = "Start";
    document.body.appendChild(button);
    const width = rect.right - rect.left;
    const height = rect.bottom - rect.top;
    button.getBoundingClientRect = () => ({
      ...rect,
      width,
      height,
      x: rect.left,
      y: rect.top,
      toJSON: () => ({}),
    }) as DOMRect;
    return button;
  };

const setWidth = (innerWidth: number) => {
    Object.defineProperty(window, "innerWidth", { value: innerWidth, configurable: true });
  };

const move = (clientX: number, clientY: number) => {
    fireEvent.pointerMove(window, { clientX, clientY });
  };

beforeEach(() => {
    vi.stubGlobal("matchMedia", vi.fn(() => mediaQuery(false)));
    setWidth(1200);
  });

it("pulls within reach, clamps at the limit and settles outside reach", () => {
    const { result } = renderHook(() => useMagneticPointer<HTMLButtonElement>());
    const button = attachButton();
    act(() => result.current(button));

    move(160, 125);
    expect(button.style.getPropertyValue("--mag-x")).toBe("3.00px");
    expect(button.style.getPropertyValue("--mag-y")).toBe("0.00px");
    expect(button).toHaveClass("is-pulled");

    // Button left = 200 before the shift correction; 100px out is outside 60px reach at 1200px.
    setWidth(1440);
    move(300, 125);
    expect(button).not.toHaveClass("is-pulled");
    expect(button.style.getPropertyValue("--mag-x")).toBe("0.00px");

    // Clamp both directions inside reach.
    move(250, 125);
    expect(button.style.getPropertyValue("--mag-x")).toBe("16.00px");
    move(50, 125);
    expect(button.style.getPropertyValue("--mag-x")).toBe("-16.00px");

    // Each width breakpoint: just inside and just outside reach.
    const widths: Array<[number, number]> = [
      [1440, 80],
      [1280, 72],
      [900, 60],
      [640, 48],
      [500, 40],
    ];
    for (const [width, reach] of widths) {
      setWidth(width);
      // Resting right edge stays at 200 when the shift is 0.
      move(200 + reach, 125);
      expect(button).toHaveClass("is-pulled");
      move(200 + reach + 1, 125);
      expect(button).not.toHaveClass("is-pulled");
    }
  });

it("settles for disabled buttons, pointer end, scroll and blur", () => {
    const { result } = renderHook(() => useMagneticPointer<HTMLButtonElement>());
    const button = attachButton();
    act(() => result.current(button));

    button.disabled = true;
    move(160, 125);
    expect(button).not.toHaveClass("is-pulled");
    button.disabled = false;

    move(160, 125);
    expect(button).toHaveClass("is-pulled");
    fireEvent.pointerUp(window, { pointerType: "mouse" });
    expect(button).toHaveClass("is-pulled");

    fireEvent.pointerUp(window, { pointerType: "touch" });
    expect(button).not.toHaveClass("is-pulled");

    move(160, 125);
    fireEvent.pointerCancel(window, { pointerType: "pen" });
    expect(button).not.toHaveClass("is-pulled");

    move(160, 125);
    const child = document.createElement("span");
    button.appendChild(child);
    fireEvent.scroll(child);
    expect(button).toHaveClass("is-pulled");

    fireEvent.scroll(document.body);
    expect(button).not.toHaveClass("is-pulled");

    move(160, 125);
    fireEvent.blur(window);
    expect(button).not.toHaveClass("is-pulled");
  });

it("skips reduced motion, ignores empty refs and cleans up on swap and unmount", () => {
    const { result, unmount } = renderHook(() => useMagneticPointer<HTMLButtonElement>());
    const button = attachButton();

    act(() => result.current(null));
    act(() => result.current(button));
    move(160, 125);
    expect(button).toHaveClass("is-pulled");

    // Swapping to null removes listeners and clears the styles.
    act(() => result.current(null));
    expect(button).not.toHaveClass("is-pulled");
    expect(button.style.getPropertyValue("--mag-x")).toBe("");
    move(160, 125);
    expect(button).not.toHaveClass("is-pulled");

    // Unmount runs the stored cleanup.
    act(() => result.current(button));
    move(160, 125);
    expect(button).toHaveClass("is-pulled");
    unmount();
    expect(button).not.toHaveClass("is-pulled");

    // Reduced motion skips attaching entirely.
    vi.stubGlobal("matchMedia", vi.fn(() => mediaQuery(true)));
    const { result: reduced } = renderHook(() => useMagneticPointer<HTMLButtonElement>());
    const still = attachButton();
    act(() => reduced.current(still));
    move(160, 125);
    expect(still).not.toHaveClass("is-pulled");
    expect(still.style.getPropertyValue("--mag-x")).toBe("");
  });
  });
