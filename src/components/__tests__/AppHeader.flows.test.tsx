import { fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AppHeader } from "../organisms/AppHeader/AppHeader";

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
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("AppHeader flows", () => {
  it("wires the brand link, nav buttons and login button", () => {
    const onGoHome = vi.fn();
    const onNavigate = vi.fn();
    const onLogin = vi.fn();
    const { container } = render(
      <AppHeader
        view="home"
        authenticated={false}
        onGoHome={onGoHome}
        onNavigate={onNavigate}
        onLogin={onLogin}
        onOpenAccount={vi.fn()}
        onOpenFriends={vi.fn()}
        onOpenShop={vi.fn()}
      />,
    );
    const brand = container.querySelector(".brand") as HTMLAnchorElement;
    const event = new MouseEvent("click", { bubbles: true, cancelable: true });
    brand.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(onGoHome).toHaveBeenCalled();

    container.querySelectorAll<HTMLButtonElement>(".header-nav button").forEach((b) => fireEvent.click(b));
    expect(onNavigate.mock.calls.map((c) => c[0])).toEqual(["home", "planner", "workouts", "journal", "balance"]);

    fireEvent.click(container.querySelector(".nav-login") as HTMLButtonElement);
    expect(onLogin).toHaveBeenCalled();
  });
});
