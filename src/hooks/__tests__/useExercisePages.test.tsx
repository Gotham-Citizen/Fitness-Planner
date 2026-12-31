import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useExercisePages } from "../useExercisePages";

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

describe("useExercisePages extra branches", () => {
it("covers fallback errors, retry with items, stale responses and disabled mode", async () => {
    const fallback = [{ id: "f1", name: "Fallback" }] as never;
    mockFetch(() => json({ error: "down" }, 500));
    const disabled = renderHook(() => useExercisePages({ enabled: false, fallbackItems: fallback }));
    expect(disabled.result.current.loading).toBe(false);
    expect(disabled.result.current.items).toEqual(fallback);
    act(() => disabled.result.current.retry());
    await waitFor(() => expect(disabled.result.current.loading).toBe(false));
    disabled.unmount();

    const errored = renderHook(() => useExercisePages({ fallbackItems: fallback }));
    await waitFor(() => expect(errored.result.current.error).toBeTruthy());
    expect(errored.result.current.items).toEqual(fallback);
    expect(errored.result.current.hasMore).toBe(false);
    act(() => errored.result.current.retry());
    await waitFor(() => expect(errored.result.current.error).toBeTruthy());
    errored.unmount();

    const pending: Array<{ resolve: (r: Response) => void; reject: (e: Error) => void }> = [];
    mockFetch(() => new Promise<Response>((resolve, reject) => { pending.push({ resolve, reject }); }));
    const firstPage = (items: { id: string; name: string }[]) => json({
      items,
      total: items.length + 1,
      hasMore: true,
    });
    const stale = renderHook((props: { target: string }) => useExercisePages({ target: props.target }), {
      initialProps: { target: "a" },
    });
    expect(pending).toHaveLength(1);
    act(() => stale.rerender({ target: "b" }));
    expect(pending).toHaveLength(2);
    await act(async () => {
      pending[0].resolve(firstPage([{ id: "a", name: "A" }]));
      await Promise.resolve();
    });
    await act(async () => {
      pending[1].resolve(firstPage([{ id: "b", name: "B" }]));
      await Promise.resolve();
    });
    await waitFor(() => expect(stale.result.current.items.map((x) => x.id)).toEqual(["b"]));
    stale.unmount();
    pending.length = 0;

    const interceptors: Array<(entries: { isIntersecting: boolean }[]) => void> = [];
    vi.stubGlobal("IntersectionObserver", class {
      cb: (entries: { isIntersecting: boolean }[]) => void;
      // eslint-disable-next-line no-restricted-syntax
      constructor(cb: (entries: { isIntersecting: boolean }[]) => void) { this.cb = cb; interceptors.push(cb); }
      observe = vi.fn();
      disconnect = vi.fn();
      unobserve = vi.fn();
    });
    const holder = document.createElement("div");
    document.body.appendChild(holder);
    const withSentinel = renderHook((props: { target: string }) => {
      const page = useExercisePages({ target: props.target });
      if (page.sentinelRef && page.sentinelRef.current == null) {
        const node = document.createElement("div");
        holder.appendChild(node);
        (page.sentinelRef as { current: HTMLDivElement | null }).current = node;
      }
      return page;
    }, { initialProps: { target: "b" } });
    expect(pending).toHaveLength(1);
    await act(async () => {
      pending[0].resolve(firstPage([{ id: "x", name: "X" }]));
      await Promise.resolve();
    });
    await waitFor(() => expect(withSentinel.result.current.items.map((x) => x.id)).toEqual(["x"]));
    expect(interceptors.length).toBe(1);
    act(() => {
      interceptors[0]([{ isIntersecting: false }]);
    });
    expect(pending).toHaveLength(1);
    act(() => {
      interceptors[0]([{ isIntersecting: true }]);
      interceptors[0]([{ isIntersecting: true }]);
    });
    expect(pending).toHaveLength(2);
    const staleLoadMore = pending[1];
    act(() => withSentinel.rerender({ target: "c" }));
    expect(pending).toHaveLength(3);
    await act(async () => {
      staleLoadMore.resolve(firstPage([{ id: "stale", name: "Stale" }]));
      pending[2].resolve(firstPage([{ id: "c", name: "C" }]));
      await Promise.resolve();
    });
    await waitFor(() => expect(withSentinel.result.current.items.map((x) => x.id)).toEqual(["c"]));
    act(() => { withSentinel.result.current.retry(); });
    expect(pending).toHaveLength(4);
    const staleError = pending[3];
    await act(async () => {
      staleError.resolve(firstPage([{ id: "y", name: "Y" }]));
      await Promise.resolve();
    });
    await waitFor(() => expect(withSentinel.result.current.items.map((x) => x.id)).toEqual(["c", "y"]));
    act(() => { interceptors[0]([{ isIntersecting: true }]); });
    expect(pending).toHaveLength(5);
    const rejectedLoadMore = pending[4];
    act(() => withSentinel.rerender({ target: "d" }));
    expect(pending).toHaveLength(6);
    await act(async () => {
      rejectedLoadMore.reject(new Error("stale failure"));
      pending[5].resolve(json({ items: [{ id: "d", name: "D" }], total: 1, hasMore: false }));
      await Promise.resolve();
    });
    await waitFor(() => expect(withSentinel.result.current.items.map((x) => x.id)).toEqual(["d"]));
    act(() => { withSentinel.result.current.retry(); });
    expect(pending).toHaveLength(6);
    withSentinel.unmount();
    holder.remove();
  });
  });
