import { act,fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach,describe, expect, it, vi } from "vitest";

import { FriendCard } from "../molecules";

import "../../utils/i18n";

import type {  SocialProfile } from "../../types/index";

describe("FriendCard (part 1)", () => {
const profile = (overrides: Partial<SocialProfile> = {}) =>
  ({
    id: "u1",
    name: "Alex",
    friendCode: "ABC123",
    ...overrides,
  }) as SocialProfile;

afterEach(() => {
  vi.restoreAllMocks();
});

describe("FriendCard", () => {
  it("shows the profile and calls Add and Back", () => {
    const onAdd = vi.fn();
    const onClear = vi.fn();
    render(<FriendCard user={profile()} onAdd={onAdd} onClear={onClear} />);
    expect(screen.getByText("Alex")).toBeInTheDocument();
    expect(screen.getByText("ABC123")).toBeInTheDocument();
    expect(screen.getByText("A")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /add/i }));
    expect(onAdd).toHaveBeenCalledWith(profile());

    fireEvent.click(screen.getByRole("button", { name: /back/i }));
    expect(onClear).toHaveBeenCalled();
  });

  it("falls back to the friend code when the name is missing and swallows add failures", async () => {
    const onAdd = vi.fn(async () => {
      throw new Error("offline");
    });
    render(<FriendCard user={profile({ name: "", friendCode: "xyz789" })} onAdd={onAdd} />);
    expect(screen.getAllByText("xyz789")).toHaveLength(2);
    expect(screen.getByText("X")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /add/i }));
    await waitFor(() => expect(onAdd).toHaveBeenCalledTimes(1));
  });

  it("renders the empty profile with a disabled Add button and busy state", () => {
    const onClear = vi.fn();
    const { rerender } = render(<FriendCard user={null} onClear={onClear} />);
    expect(screen.getAllByText("?")).toHaveLength(2);
    expect(screen.getByText("—")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /add/i })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: /back/i }));
    expect(onClear).toHaveBeenCalled();

    // A missing callback and missing code keep Add inert.
    rerender(<FriendCard user={profile({ friendCode: "" })} />);
    expect(screen.getByRole("button", { name: /add/i })).toBeDisabled();

    rerender(<FriendCard user={profile()} busy onAdd={vi.fn()} onClear={onClear} />);
    expect(screen.getByRole("button", { name: /adding/i })).toBeDisabled();
    expect(screen.getByRole("button", { name: /back/i })).toBeDisabled();
  });
});
});

describe("FriendCard (part 2)", () => {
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

const reactProps = (el: Element): Record<string, (...args: never[]) => unknown> => {
  const key = Object.keys(el).find((name) => name.startsWith("__reactProps$"));
  return (el as unknown as Record<string, Record<string, (...args: never[]) => unknown>>)[key as string];
};

beforeEach(() => {
  vi.stubGlobal("matchMedia", matchMediaMock());
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("FriendCard missing friend code", () => {
it("ignores add when the profile has no friend code", () => {
    const onAdd = vi.fn();
    render(<FriendCard user={{ id: "u1" } as never} onAdd={onAdd} />);
    const add = document.querySelector(".friend-card-actions button:last-child") as HTMLButtonElement;
    expect(add).toBeDisabled();
    act(() => { reactProps(add).onClick(); });
    expect(onAdd).not.toHaveBeenCalled();
  });
  });
});
