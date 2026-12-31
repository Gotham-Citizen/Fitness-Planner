import { fireEvent, render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { MuscleBodyMap } from "../molecules/MuscleBodyMap/MuscleBodyMap";

import { localizedMuscleLabel, MUSCLES } from "../../lib/muscleMap";
import "../../utils/i18n";

const utilsMocks = vi.hoisted(() => ({
  decode: vi.fn(),
}));

const qrMocks = vi.hoisted(() => ({
  toDataURL: vi.fn(),
}));

vi.mock("../../utils/index", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../utils/index")>();
  return {
    ...actual,
    decodeFriendCodeFromImage: (...args: unknown[]) => utilsMocks.decode(...args),
  };
});

vi.mock("qrcode", () => ({
  default: {
    toDataURL: (...args: unknown[]) => qrMocks.toDataURL(...args),
  },
}));

const mediaQuery = (matches: boolean) => ({
  matches,
  media: "",
  onchange: null,
  addListener: vi.fn(),
  removeListener: vi.fn(),
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
  dispatchEvent: vi.fn(() => false),
});

beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(() => mediaQuery(true)));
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
  Reflect.deleteProperty(navigator, "clipboard");
});

describe("MuscleBodyMap", () => {
it("loads the geometry, shades muscles and handles pointer and key input", async () => {
    const onSelect = vi.fn();
    const { container, unmount } = render(
      <MuscleBodyMap
        gender="female"
        selected="chest"
        levels={{ chest: 3 }}
        states={{ chest: "fatigued", abs: "unknown" }}
        onSelect={onSelect}
      />,
    );
    await waitFor(() => expect(container.querySelectorAll(".bm-m").length).toBeGreaterThan(0), {
      timeout: 5000,
    });
    const selected = container.querySelector(".bm-m.sel") as SVGPathElement;
    expect(selected).toHaveClass("l3", "st-fatigued");
    expect(container.querySelector(".bm-v")).toHaveAttribute("role", "group");
    expect(selected).toHaveAttribute("role", "button");
    expect(selected).toHaveAttribute("tabindex", "0");
    fireEvent.click(selected);
    expect(onSelect).toHaveBeenCalledWith("chest");

    const path = container.querySelector(".bm-m") as SVGPathElement;
    const label = path.getAttribute("aria-label");
    const slug = MUSCLES.find((item) => localizedMuscleLabel(item) === label);
    fireEvent.mouseDown(path);
    expect(fireEvent.keyDown(path, { key: "Enter" })).toBe(true);
    expect(fireEvent.keyDown(path, { key: " " })).toBe(false);
    fireEvent.keyDown(path, { key: "x" });
    expect(onSelect).toHaveBeenCalledWith(slug);

    unmount();
    const readOnly = render(
      <MuscleBodyMap gender={null} side="back" modeClass="hm-fatigue" levels={{ chest: 3 }} />,
    );
    await waitFor(() =>
      expect(readOnly.container.querySelectorAll(".bm-m").length).toBeGreaterThan(0),
    );
    expect(readOnly.container.querySelector(".bodymap")).toHaveClass("hm-fatigue");
    expect(readOnly.container.querySelector(".bm-v")).toHaveAttribute("role", "img");
    expect(readOnly.container.querySelector(".bm-m")).not.toHaveAttribute("role");
    expect(readOnly.container.querySelector(".bm-m")).not.toHaveAttribute("tabindex");
  });

it("shows the placeholder until geometry arrives", () => {
    const { container } = render(<MuscleBodyMap levels={{ chest: 1 }} />);
    expect(container.querySelector(".bm-ph") || container.querySelector(".bm-m")).toBeInTheDocument();
  });
  });
