import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AddFriendForm } from "../molecules";

import "../../utils/i18n";

vi.mock("react-i18next", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react-i18next")>();
  const messages: Record<string, string> = {
    "friends.emailOrCodeLabel": "Friend's email or code",
    "friends.emailOrCodePh": "friend@example.com or fp-…",
    "friends.search": "Search",
    "friends.searching": "Searching…",
    "friends.invalidContact": "Enter a valid email address or friend code.",
  };
  return {
    ...actual,
    useTranslation: () => ({ t: (key: string) => messages[key] ?? key }),
  };
});

describe("AddFriendForm part 1", () => {
  afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

  describe("remaining simple gaps", () => {
it("swallows rejected AddFriendForm lookups for email and code", async () => {
    const onSubmit = vi.fn(() => Promise.reject(new Error("offline")));
    const { container } = render(<AddFriendForm onSubmit={onSubmit} />);
    const input = container.querySelector("input") as HTMLInputElement;
    const form = container.querySelector("form") as HTMLFormElement;
    fireEvent.change(input, { target: { value: "a@b.test" } });
    await act(async () => { fireEvent.submit(form); await Promise.resolve(); });
    expect(onSubmit).toHaveBeenCalledWith({ email: "a@b.test" });
    fireEvent.change(input, { target: { value: "fp-abcd" } });
    await act(async () => { fireEvent.submit(form); await Promise.resolve(); });
    expect(onSubmit).toHaveBeenCalledWith({ code: "fp-abcd" });
  });
  });
});

describe("AddFriendForm part 2", () => {
  describe("AddFriendForm branch edges", () => {
  it("reports an invalid email", () => {
    const { container } = render(<AddFriendForm onSubmit={vi.fn()} />);
    fireEvent.change(container.querySelector("input") as HTMLInputElement, {
      target: { value: "bad@x" },
    });
    fireEvent.submit(container.querySelector("form") as HTMLFormElement);
    expect(container.querySelector(".add-friend-error")).not.toBeNull();
  });
});
});

describe("AddFriendForm part 3", () => {
  describe("AddFriendForm", () => {
  it("shows an error for an invalid contact and does not submit", async () => {
    const onSubmit = vi.fn();
    render(<AddFriendForm onSubmit={onSubmit} />);

    await userEvent.type(screen.getByLabelText("Friend's email or code"), "not valid!");
    await userEvent.click(screen.getByRole("button", { name: "Search" }));

    expect(screen.getByRole("alert")).toHaveTextContent("Enter a valid email address or friend code.");
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("submits a valid email", async () => {
    const onSubmit = vi.fn();
    render(<AddFriendForm onSubmit={onSubmit} />);

    await userEvent.type(screen.getByLabelText("Friend's email or code"), "sam@example.com");
    await userEvent.click(screen.getByRole("button", { name: "Search" }));

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(onSubmit).toHaveBeenCalledWith({ email: "sam@example.com" });
  });

  it("submits a valid friend code", async () => {
    const onSubmit = vi.fn();
    render(<AddFriendForm onSubmit={onSubmit} />);

    await userEvent.type(screen.getByLabelText("Friend's email or code"), "fp-abc123");
    await userEvent.click(screen.getByRole("button", { name: "Search" }));

    expect(onSubmit).toHaveBeenCalledWith({ code: "fp-abc123" });
  });

  it("disables the field and shows the searching label while busy", () => {
    render(<AddFriendForm searching />);

    expect(screen.getByLabelText("Friend's email or code")).toBeDisabled();
    expect(screen.getByRole("button", { name: "Searching…" })).toBeDisabled();
  });
});
});
