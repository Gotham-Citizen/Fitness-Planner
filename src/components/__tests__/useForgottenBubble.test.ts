import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { BUBBLE_VISIBLE_MS } from "../organisms/ExerciseLibrary/libraryModel";
import { useForgottenBubble } from "../organisms/ExerciseLibrary/useForgottenBubble";

import "../../utils/i18n";

beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: true })));
  vi.stubGlobal("ResizeObserver", class {
    observe = vi.fn();
    disconnect = vi.fn();
    unobserve = vi.fn();
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("useForgottenBubble", () => {
it("picks a forgotten part, measures it and hides after a timeout", () => {
    vi.useFakeTimers();
    const partCards = [
      { name: "chest", label: "Chest", count: 1, image: null },
      { name: "back", label: "Back", count: 1, image: null },
    ];
    const partLastTrained = new Map<string, string>([
      ["chest", new Date().toISOString()],
      ["back", "2020-01-01T00:00:00.000Z"],
    ]);
    const args = {
      bubblesEnabled: true,
      partCards,
      partLastTrained,
      tab: "parts" as const,
      libraryOpen: true,
      drawerOpen: true,
    };
    const { result, rerender } = renderHook((props) => useForgottenBubble(props as never), { initialProps: args });
    expect(result.current.forgottenPartName).toBe("back");
    expect(result.current.bubbleText).toBeTruthy();
    const card = document.createElement("button");
    card.getBoundingClientRect = () => ({ top: 10, left: 20, right: 120, width: 100, height: 40, bottom: 50, x: 20, y: 10, toJSON: () => ({}) }) as DOMRect;
    const grid = document.createElement("ul");
    const panel = document.createElement("section");
    act(() => {
      result.current.bubbleCardRef.current = card;
      result.current.partGridRef.current = grid;
      result.current.panelRef.current = panel;
      result.current.resetBubble();
    });
    rerender({ ...args, drawerOpen: false });
    rerender({ ...args, drawerOpen: true });
    expect(result.current.bubblePos).toEqual({ top: 22, left: 50, right: window.innerWidth - 120 });
    act(() => {
      window.dispatchEvent(new Event("resize"));
      grid.dispatchEvent(new Event("scroll"));
      panel.dispatchEvent(new Event("transitionend"));
    });
    act(() => {
      vi.advanceTimersByTime(BUBBLE_VISIBLE_MS);
    });
    expect(result.current.bubblesVisible).toBe(false);
    act(() => result.current.hideBubbles());
    expect(result.current.bubblesVisible).toBe(false);
    act(() => result.current.resetBubble());
    expect(result.current.bubblesVisible).toBe(true);

    rerender({ ...args, bubblesEnabled: false });
    act(() => result.current.resetBubble());
    expect(result.current.bubblesVisible).toBe(false);
    expect(result.current.forgottenPartName).toBeNull();
    expect(result.current.bubblePos).toBeNull();
  });
  });
