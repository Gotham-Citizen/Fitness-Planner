import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { SoundPickerSheet } from "../molecules/SoundPickerSheet/SoundPickerSheet";

import "../../utils/i18n";

beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: true })));
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const expectNativeButton = (el: Element | null) => {
  expect(el).toBeInstanceOf(HTMLButtonElement);
  expect(el).toHaveAttribute("type", "button");
  expect(el).not.toHaveAttribute("role");
  expect(el).not.toHaveAttribute("tabindex");
};

describe("SoundPickerSheet", () => {
it("renders native sound buttons with active-state attributes", () => {
    render(<SoundPickerSheet value="bell" />);
    const rows = Array.from(document.querySelectorAll<HTMLButtonElement>(".sheet .menu-item"));
    expect(rows).toHaveLength(3);
    rows.forEach(expectNativeButton);

    const bell = screen.getByRole("button", { name: "Timer sound Bell" });
    const beep = screen.getByRole("button", { name: "Timer sound Beep" });
    expect(bell).toHaveAttribute("aria-pressed", "true");
    expect(bell).toHaveClass("is-active");
    expect(bell.querySelector(".menu-on")).toHaveAttribute("aria-hidden", "false");
    expect(beep).toHaveAttribute("aria-pressed", "false");
    expect(beep).not.toHaveClass("is-active");
    expect(beep.querySelector(".menu-on")).toHaveAttribute("aria-hidden", "true");
  });

it("picks an inactive sound and closes, but clicking the active sound only closes", () => {
    const onSelect = vi.fn();
    const onClose = vi.fn();
    const first = render(<SoundPickerSheet value="bell" onSelect={onSelect} onClose={onClose} />);
    fireEvent.click(screen.getByRole("button", { name: "Timer sound Beep" }));
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledWith("beep");
    expect(onClose).toHaveBeenCalledTimes(1);
    first.unmount();

    onSelect.mockClear();
    onClose.mockClear();
    const second = render(<SoundPickerSheet value="bell" onSelect={onSelect} onClose={onClose} />);
    fireEvent.click(screen.getByRole("button", { name: "Timer sound Bell" }));
    expect(onSelect).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalledTimes(1);
    second.unmount();
  });

it("activates sounds from the keyboard with Enter and Space", async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    const onClose = vi.fn();
    const first = render(<SoundPickerSheet value="bell" onSelect={onSelect} onClose={onClose} />);
    const beep = screen.getByRole("button", { name: "Timer sound Beep" });
    beep.focus();
    expect(beep).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledWith("beep");
    expect(onClose).toHaveBeenCalledTimes(1);
    first.unmount();

    onSelect.mockClear();
    onClose.mockClear();
    const second = render(<SoundPickerSheet value="bell" onSelect={onSelect} onClose={onClose} />);
    const chime = screen.getByRole("button", { name: "Timer sound Chime" });
    chime.focus();
    await user.keyboard(" ");
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledWith("chime");
    expect(onClose).toHaveBeenCalledTimes(1);
    second.unmount();
  });
  });
