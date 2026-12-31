import { createElement } from "react";
import { renderToString } from "react-dom/server";

import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useAppUiState } from "../useAppUiState";

import { useJournalScroll } from "../../hooks";

describe("useAppUiState (part 1)", () => {
describe("useAppUiState", () => {
beforeEach(() => {
    window.history.replaceState(null, "", "/");
  });

it("handles invite links, view history and the back direction reset", () => {
    vi.useFakeTimers();
    window.history.replaceState(null, "", "/?friendCode=%20ABC%20");
    const { result, rerender } = renderHook(({ authenticated }) => useAppUiState({ authenticated }), {
      initialProps: { authenticated: true },
    });
    expect(result.current.friendInviteCode).toBe("ABC");
    expect(result.current.activeView).toBe("add-friend");
    expect(window.location.search).toBe("");
    act(() => result.current.setFriendInviteCode(null));
    rerender({ authenticated: true });
    expect(result.current.activeView).toBe("home");
    expect(result.current.prevView).toBe("add-friend");
    act(() => result.current.setPlannerTab("programs"));
    act(() => result.current.setAuthGateTab("workouts"));
    act(() => result.current.setFocusSearchOnNextPlanner(true));
    expect(result.current.focusSearchOnNextPlanner).toBe(true);
    act(() => result.current.clearFocusOnNextPlanner());
    expect(result.current.focusSearchOnNextPlanner).toBe(false);
    act(() => result.current.setNavDirection("back"));
    expect(result.current.navDirection).toBe("back");
    act(() => {
      vi.advanceTimersByTime(10);
    });
    expect(result.current.navDirection).toBeNull();
    act(() => result.current.setView("journal"));
    expect(result.current.view).toBe("journal");
    vi.useRealTimers();
  });

it("leaves the invite code empty when the URL has no friendCode", () => {
    const { result } = renderHook(() => useAppUiState({ authenticated: true }));
    expect(result.current.friendInviteCode).toBeNull();
  });
  });
});

describe("useAppUiState (part 2)", () => {
beforeEach(() => {
  vi.stubGlobal("window", undefined);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("useAppUiState without a browser window", () => {
  it("leaves the invite code empty during server rendering", () => {
    const Harness = () => {
      const state = useAppUiState({ authenticated: true });
      return createElement("span", null, state.friendInviteCode ?? "none");
    };
    expect(renderToString(createElement(Harness))).toContain("none");
  });

  it("opens the home view instead of add-friend while signed in", () => {
    const Harness = () => {
      const state = useAppUiState({ authenticated: true });
      return createElement("span", null, state.activeView);
    };
    expect(renderToString(createElement(Harness))).toContain("home");
  });

  it("skips saving journal scroll without a browser window", () => {
    const Harness = () => {
      const { saveJournalScroll } = useJournalScroll({ view: "journal" } as never);
      saveJournalScroll();
      return createElement("span", null, "ok");
    };
    expect(renderToString(createElement(Harness))).toContain("ok");
  });
});
});
