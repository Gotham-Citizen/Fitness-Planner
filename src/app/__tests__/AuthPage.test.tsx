import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AuthPage } from "../AuthPage/AuthPage";

import "../../utils/i18n";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("AuthPage", () => {
it("logs in and exits on Escape", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ user: { id: "u1", name: "A" } }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    }));
    vi.stubGlobal("fetch", fetchMock);
    const onAuth = vi.fn().mockResolvedValue(undefined);
    const onBack = vi.fn();
    const { container } = render(<AuthPage banner={null} authMode="login" onAuth={onAuth} onBack={onBack} />);
    fireEvent.submit(container.querySelector("form") as HTMLFormElement);
    expect(screen.getByRole("alert")).toBeInTheDocument();
    fireEvent.change(container.querySelector('input[type="email"]') as HTMLElement, { target: { value: "a@b.co" } });
    fireEvent.change(container.querySelector('input[type="password"]') as HTMLElement, { target: { value: "secret" } });
    fireEvent.submit(container.querySelector("form") as HTMLFormElement);
    await waitFor(() => expect(onAuth).toHaveBeenCalledWith(expect.objectContaining({ id: "u1" }), "login"));
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onBack).toHaveBeenCalled();
  });

it("switches to signup mode", () => {
    render(<AuthPage banner={null} authMode="login" onAuth={vi.fn()} onBack={vi.fn()} />);
    fireEvent.click(document.querySelector(".auth-page-switch") as HTMLElement);
    expect(document.querySelector(".auth-progress")).toBeInTheDocument();
    expect(document.querySelector(".auth-page-footer")).toBeNull();
  });
  });
