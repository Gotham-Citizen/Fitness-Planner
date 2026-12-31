import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { usePoints } from "../usePoints";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const mockFetch = (handler: (url: string, init?: RequestInit) => Response | Promise<Response>) => {
  const fn = vi.fn<typeof fetch>(async (input, init) => handler(String(input), init));
  vi.stubGlobal("fetch", fn);
  return fn;
};

const state = { balance: 10, items: { egg: 2 }, costs: { egg: 2 }, today: null };

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("usePoints flows", () => {
  it("returns null from refresh without auth and on failure", async () => {
    const fetchFn = mockFetch(() => json({ error: "down" }, 500));
    const anon = renderHook(() => usePoints({ authenticated: false }));
    await act(async () => expect(await anon.result.current.refresh()).toBeNull());
    expect(anon.result.current.canThrow("egg")).toBe(true);
    act(() => anon.result.current.spend("egg"));
    expect(fetchFn).not.toHaveBeenCalled();

    const signedIn = renderHook(() => usePoints({ authenticated: true, userId: "u1" }));
    await act(async () => expect(await signedIn.result.current.refresh()).toBeNull());
    expect(signedIn.result.current.points).toBe(0);
    expect(signedIn.result.current.canThrow("egg")).toBe(true);
    act(() => signedIn.result.current.spend("egg"));
  });

  it("handles canThrow and spend on loaded and mismatched state", async () => {
    mockFetch(() => json(state));
    const hook = renderHook((props: { userId?: string }) => usePoints({ authenticated: true, userId: props.userId }), {
      initialProps: { userId: "u1" },
    });
    await waitFor(() => expect(hook.result.current.points).toBe(10));
    expect(hook.result.current.canThrow("egg", 2)).toBe(true);
    expect(hook.result.current.canThrow("egg", 3)).toBe(false);
    expect(hook.result.current.canThrow("missing")).toBe(false);
    act(() => hook.result.current.spend("egg", 1));
    expect(hook.result.current.items.egg).toBe(1);
    act(() => hook.result.current.spend("egg", 5));
    expect(hook.result.current.items.egg).toBe(0);
    act(() => hook.result.current.spend("unknown"));
    expect(hook.result.current.items.unknown).toBe(0);

    hook.rerender({ userId: "u2" });
    expect(hook.result.current.points).toBe(0);
    expect(hook.result.current.canThrow("egg")).toBe(true);
  });

  it("reports redeem errors with and without translations and toasts", async () => {
    let mode: "notEnough" | "other" = "notEnough";
    mockFetch((url, init) => {
      if (url === "/api/points" && !init?.method) return json(state);
      if (url === "/api/points/redeem" && init?.method === "POST") {
        if (mode === "notEnough") return json({ error: "x", code: "SHOP_NOT_ENOUGH_POINTS" }, 500);
        return json({ error: "x" }, 500);
      }
      return json({}, 404);
    });
    const showToast = vi.fn();
    const translate = vi.fn((key: string) => key);
    const hook = renderHook(() => usePoints({ authenticated: true, userId: "u1", showToast, translate }));
    await waitFor(() => expect(hook.result.current.points).toBe(10));
    await act(async () => expect(await hook.result.current.redeem("egg")).toBeNull());
    expect(showToast).toHaveBeenLastCalledWith("shop.notEnoughPoints");

    mode = "other";
    await act(async () => expect(await hook.result.current.redeem("egg")).toBeNull());
    expect(showToast).toHaveBeenLastCalledWith("shop.redeemError");

    // No translate and no toast: the fallback toast text is used without errors.
    const bare = renderHook(() => usePoints({ authenticated: true, userId: "u1" }));
    await waitFor(() => expect(bare.result.current.points).toBe(10));
    await act(async () => expect(await bare.result.current.redeem("egg")).toBeNull());

    // Empty translation strings fall back to the item type and "Redeemed".
    mockFetch((url, init) => {
      if (url === "/api/points" && !init?.method) return json(state);
      return json({ ...state, balance: 8 });
    });
    const emptyToast = vi.fn();
    const blank = renderHook(() => usePoints({
      authenticated: true,
      userId: "u1",
      showToast: emptyToast,
      translate: () => "",
    }));
    await waitFor(() => expect(blank.result.current.points).toBe(10));
    await act(async () => {
      await blank.result.current.redeem("egg");
    });
    expect(emptyToast).toHaveBeenCalledWith("Redeemed");
    expect(blank.result.current.points).toBe(8);
  });
});
