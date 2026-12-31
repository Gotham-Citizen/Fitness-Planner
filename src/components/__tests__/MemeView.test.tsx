import { fireEvent, render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { MemeView } from "../organisms";

import "../../utils/i18n";

vi.mock("../atoms/HoldToDeleteButton/HoldToDeleteButton", () => ({
  HoldToDeleteButton: ({
    onConfirm,
    ariaLabel,
    children,
  }: {
    onConfirm?: () => unknown;
    ariaLabel?: string;
    children?: React.ReactNode;
  }) => (
    <button type="button" aria-label={ariaLabel} onClick={() => void onConfirm?.()}>
      {children}
    </button>
  ),
}));

beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(() => ({
    matches: false,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })));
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
});

describe("MemeView", () => {
it("renders nothing without a reaction", () => {
    const { container } = render(<MemeView reaction={null} />);
    expect(container).toBeEmptyDOMElement();
  });

it("renders the reaction, focuses the button and calls done", async () => {
    const onDone = vi.fn();
    const reaction = {
      id: "m1",
      titleKey: "meme.title",
      captionKey: "meme.caption",
      captionParams: { name: "Ada" },
      media: "/m.png",
    } as never;
    render(<MemeView reaction={reaction} onDone={onDone} />);
    expect(document.querySelector(".meme-page")).toBeInTheDocument();
    expect(document.querySelector(".meme-caption")).toBeInTheDocument();
    await waitFor(() => expect(document.activeElement).toBe(document.querySelector(".meme-done")));
    fireEvent.click(document.querySelector(".meme-done") as HTMLElement);
    expect(onDone).toHaveBeenCalled();
  });
  });
