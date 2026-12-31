import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { InviteCard } from "../molecules/InviteCard/InviteCard";

import "../../utils/i18n";

const qr = vi.hoisted(() => ({ toDataURL: vi.fn() }));

vi.mock("qrcode", () => ({ default: { toDataURL: (...args: unknown[]) => qr.toDataURL(...args) } }));

const originalClipboard = Object.getOwnPropertyDescriptor(navigator, "clipboard");

beforeEach(() => {
  qr.toDataURL.mockReset().mockResolvedValue("data:image/png;base64,qr");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  if (originalClipboard) Object.defineProperty(navigator, "clipboard", originalClipboard);
});

const setClipboard = (value: unknown) =>
  Object.defineProperty(navigator, "clipboard", { value, configurable: true });

describe("InviteCard flows", () => {
  it("shows a placeholder without a code and disables copy", async () => {
    setClipboard({ writeText: vi.fn() });
    const { container } = render(<InviteCard code={null} />);
    expect(container.querySelector(".invite-code")?.textContent).toBe("—");
    expect((container.querySelector(".invite-card button") as HTMLButtonElement).disabled).toBe(true);
    expect(qr.toDataURL).not.toHaveBeenCalled();
  });

  it("copies with the Clipboard API and shows the copied label", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    setClipboard({ writeText });
    render(<InviteCard code="FRIEND1" />);
    await waitFor(() => expect(document.querySelector(".invite-qr img")).toBeTruthy());
    const initial = screen.getByRole("button").textContent;
    fireEvent.click(screen.getByRole("button"));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith("FRIEND1"));
    await waitFor(() => expect(screen.getByRole("button").textContent).not.toBe(initial));
  });

  it("resets the copied label when the Clipboard API rejects", async () => {
    setClipboard({ writeText: vi.fn().mockRejectedValue(new Error("denied")) });
    render(<InviteCard code="FRIEND1" />);
    const initial = screen.getByRole("button").textContent;
    fireEvent.click(screen.getByRole("button"));
    await waitFor(() => expect(screen.getByRole("button").textContent).toBe(initial));
  });

  it("falls back to execCommand and handles a failed copy", async () => {
    setClipboard(undefined);
    const execCommand = vi.fn().mockReturnValueOnce(true).mockReturnValueOnce(false);
    Object.defineProperty(document, "execCommand", { value: execCommand, configurable: true });

    render(<InviteCard code="FRIEND1" />);
    const button = screen.getByRole("button");
    const initial = button.textContent;
    fireEvent.click(button);
    await waitFor(() => expect(execCommand).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.getByRole("button").textContent).not.toBe(initial));
    expect(document.querySelector("textarea")).toBeNull();

    // A second card fails execCommand, so the label stays on copy.
    const failed = render(<InviteCard code="FRIEND2" />);
    fireEvent.click(failed.container.querySelector("button") as HTMLButtonElement);
    await waitFor(() => expect(execCommand).toHaveBeenCalledTimes(2));
    expect(failed.container.querySelector("button")?.textContent).toBe(initial);
  });

  it("keeps the QR placeholder when QR generation fails and ignores late results", async () => {
    setClipboard({ writeText: vi.fn() });
    qr.toDataURL.mockRejectedValueOnce(new Error("qr failed"));
    const { container, unmount } = render(<InviteCard code="FRIEND1" />);
    await waitFor(() => expect(qr.toDataURL).toHaveBeenCalled());
    expect(container.querySelector(".invite-qr-placeholder")).toBeTruthy();

    const qrHolder: { resolve?: (value: string) => void } = {};
    qr.toDataURL.mockImplementationOnce(() => new Promise((resolve) => { qrHolder.resolve = resolve; }));
    const second = render(<InviteCard code="FRIEND2" />);
    second.unmount();
    qrHolder.resolve?.("data:image/png;base64,late");
    await Promise.resolve();
    unmount();
  });

  it("ignores late QR results and failures after unmount", async () => {
    setClipboard({ writeText: vi.fn() });
    let resolveQr: ((value: string) => void) | undefined;
    qr.toDataURL.mockReset().mockImplementationOnce(() => new Promise<string>((resolve) => { resolveQr = resolve; }));
    const first = render(<InviteCard code="LATE1" />);
    await waitFor(() => expect(resolveQr).toBeDefined());
    first.unmount();
    await act(async () => {
      resolveQr?.("data:image/png;base64,late");
      await Promise.resolve();
    });

    let rejectQr: ((error: Error) => void) | undefined;
    qr.toDataURL.mockReset().mockImplementationOnce(
      () => new Promise<string>((_resolve, reject) => { rejectQr = reject; }),
    );
    const second = render(<InviteCard code="LATE2" />);
    await waitFor(() => expect(rejectQr).toBeDefined());
    second.unmount();
    await act(async () => {
      rejectQr?.(new Error("late failure"));
      await Promise.resolve();
    });
  });

  it("copies an empty code when the copy handler runs without a code", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    setClipboard({ writeText });
    const { container } = render(<InviteCard code={null} />);
    const button = container.querySelector(".invite-card button") as HTMLButtonElement;
    const key = Object.keys(button).find((name) => name.startsWith("__reactProps$"))!;
    const props = (button as unknown as Record<string, { onClick?: () => Promise<void> }>)[key];
    await act(async () => {
      await props.onClick?.();
    });
    expect(writeText).toHaveBeenCalledWith("");
  });
});
