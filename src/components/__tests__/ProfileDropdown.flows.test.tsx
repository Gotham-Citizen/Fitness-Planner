import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ProfileDropdown } from "../molecules/ProfileDropdown/ProfileDropdown";

import "../../utils/i18n";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("ProfileDropdown flows", () => {
  it("ignores menu keys when there are no menu items", () => {
    render(
      <ProfileDropdown ariaLabel="Profile menu">
        <span>Me</span>
      </ProfileDropdown>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Profile menu" }));
    const menu = screen.getByRole("menu");
    vi.spyOn(menu, "querySelectorAll").mockReturnValue([] as never);
    expect(() => fireEvent.keyDown(menu, { key: "ArrowDown" })).not.toThrow();
  });
});
