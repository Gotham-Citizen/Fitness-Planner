import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { usePoints } from "../usePoints";

import i18n from "../../utils/i18n";

vi.mock("../../components/atoms/HoldToDeleteButton/HoldToDeleteButton", () => ({
  HoldToDeleteButton: ({
    onConfirm,
    disabled,
    children,
  }: {
    onConfirm?: () => unknown;
    disabled?: boolean;
    children?: React.ReactNode;
  }) => (
    <button type="button" disabled={disabled} onClick={() => { void onConfirm?.(); }}>
      {children}
    </button>
  ),
}));

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const mockFetch = (handler: (url: string, init?: RequestInit) => Response | Promise<Response>) => {
  const fn = vi.fn<typeof fetch>(async (input, init) => handler(String(input), init));
  vi.stubGlobal("fetch", fn);
  return fn;
};

beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(() => ({
    matches: false,
    media: "",
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(() => false),
  })));
  vi.stubGlobal("ResizeObserver", class {
    observe = vi.fn();
    disconnect = vi.fn();
    unobserve = vi.fn();
  });
});

afterEach(async () => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  if (i18n.language !== "en") await i18n.changeLanguage("en");
});

describe("usePoints extra branches", () => {
it("guards a second redeem while one is in flight", async () => {
    const state = { balance: 10, items: { egg: 2 }, costs: { egg: 2 }, today: null };
    let resolveRedeem: ((response: Response) => void) | null = null;
    mockFetch((url, init) => {
      if (url === "/api/points" && !init?.method) return json(state);
      if (url === "/api/points/redeem" && init?.method === "POST") {
        return new Promise<Response>((resolve) => { resolveRedeem = resolve; });
      }
      return json({}, 404);
    });
    const { result } = renderHook(() => usePoints({ authenticated: true, userId: "u1" }));
    await waitFor(() => expect(result.current.points).toBe(10));
    let first: Promise<unknown> = Promise.resolve(null);
    act(() => { first = result.current.redeem("egg"); });
    await act(async () => {
      expect(await result.current.redeem("egg")).toBeNull();
    });
    await act(async () => {
      resolveRedeem?.(json({ ...state, balance: 8 }));
      await first;
    });
    expect(result.current.points).toBe(8);
  });

it("redeems without a user id and falls back to the generic failure toast", async () => {
    const state = { balance: 4, items: {}, costs: {}, today: null };
    let failRedeem = false;
    mockFetch((url, init) => {
      if (url === "/api/points/redeem" && init?.method === "POST") {
        return failRedeem ? json({ error: "nope" }, 500) : json({ ...state, balance: 2 });
      }
      if (url === "/api/points" && !init?.method) return json(state);
      return json({}, 404);
    });
    const showToast = vi.fn();
    const translate = vi.fn(() => undefined);
    const { result } = renderHook(() =>
      usePoints({ authenticated: true, userId: undefined, showToast, translate: translate as never }),
    );
    await act(async () => { await Promise.resolve(); });
    await act(async () => {
      await expect(result.current.redeem("egg")).resolves.toMatchObject({ balance: 2 });
    });
    expect(showToast).toHaveBeenCalledWith("Redeemed");
    expect(result.current.points).toBe(0);

    failRedeem = true;
    showToast.mockClear();
    await act(async () => {
      await expect(result.current.redeem("egg")).resolves.toBeNull();
    });
    expect(showToast).toHaveBeenCalledWith("Could not redeem");
  });
  });
