import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ProfileDropdown } from "../molecules/ProfileDropdown/ProfileDropdown";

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

describe("ProfileDropdown", () => {
it("closes on Escape, outside pointerdown and an action without a callback", () => {
    render(
      <ProfileDropdown ariaLabel="Profile menu" triggerClassName="custom-trigger">
        <span>Me</span>
      </ProfileDropdown>,
    );
    const trigger = screen.getByRole("button", { name: "Profile menu" });
    expect(trigger).toHaveClass("custom-trigger");
    fireEvent.click(trigger);
    expect(screen.getByRole("menu")).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("menu")).toBeNull();

    fireEvent.click(trigger);
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole("menu")).toBeNull();

    fireEvent.click(trigger);
    fireEvent.pointerDown(trigger);
    expect(screen.getByRole("menu")).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole("menuitem")[0]);
    expect(screen.queryByRole("menu")).toBeNull();
  });

it("moves focus between menu items with the keyboard", () => {
    render(
      <ProfileDropdown ariaLabel="Profile menu">
        <span>Me</span>
      </ProfileDropdown>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Profile menu" }));
    const menu = screen.getByRole("menu");
    const items = screen.getAllByRole("menuitem");
    expect(document.activeElement).toBe(items[0]);

    fireEvent.keyDown(menu, { key: "ArrowDown" });
    expect(document.activeElement).toBe(items[1]);
    fireEvent.keyDown(menu, { key: "ArrowUp" });
    expect(document.activeElement).toBe(items[0]);
    fireEvent.keyDown(menu, { key: "End" });
    expect(document.activeElement).toBe(items[2]);
    fireEvent.keyDown(menu, { key: "Home" });
    expect(document.activeElement).toBe(items[0]);
    fireEvent.keyDown(menu, { key: "x" });
    expect(document.activeElement).toBe(items[0]);
  });

it("shows the friends alert dot when hasAlert is set", () => {
    render(
      <ProfileDropdown ariaLabel="Profile menu" hasAlert>
        <span>Me</span>
      </ProfileDropdown>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Profile menu" }));
    expect(document.querySelector(".profile-dropdown-dot")).toBeInTheDocument();
    expect(document.querySelector(".visually-hidden")).toBeInTheDocument();
  });
  });
