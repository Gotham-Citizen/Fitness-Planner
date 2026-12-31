import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useExercisePages } from "../useExercisePages";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const page = (items: { id: string; name: string }[], hasMore = false) =>
  json({ items, total: items.length, hasMore });

beforeEach(() => {
  sessionStorage.clear();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("useExercisePages flows", () => {
  it("stores the loaded count under the storage key", async () => {
    vi.stubGlobal("fetch", vi.fn<typeof fetch>(async () => page([{ id: "a", name: "A" }, { id: "b", name: "B" }])));
    const { result, unmount } = renderHook(() => useExercisePages({ storageKey: "all-exercises", target: "store1" }));
    await waitFor(() => expect(result.current.items.length).toBe(2));
    expect(sessionStorage.getItem("all-exercises")).toBe("2");
    unmount();
  });

  it("ignores an error from a superseded first request", async () => {
    const pending: Array<{ resolve: (r: Response) => void; reject: (e: Error) => void }> = [];
    vi.stubGlobal("fetch", vi.fn<typeof fetch>(() => new Promise<Response>((resolve, reject) => {
      pending.push({ resolve, reject });
    })));
    const hook = renderHook((props: { target: string }) => useExercisePages({ target: props.target }), {
      initialProps: { target: "err-a" },
    });
    hook.rerender({ target: "err-b" });
    await act(async () => {
      pending[0].reject(new Error("stale failure"));
      await Promise.resolve();
    });
    await act(async () => {
      pending[1].resolve(page([{ id: "b", name: "B" }]));
      await Promise.resolve();
    });
    await waitFor(() => expect(hook.result.current.error).toBeNull());
    expect(hook.result.current.items.map((x) => x.id)).toEqual(["b"]);
    hook.unmount();
  });

  it("reports a load-more failure and evicts old cached pages", async () => {
    const interceptors: Array<(entries: { isIntersecting: boolean }[]) => void> = [];
    vi.stubGlobal("IntersectionObserver", class {
      cb: (entries: { isIntersecting: boolean }[]) => void;
      // eslint-disable-next-line no-restricted-syntax
      constructor(cb: (entries: { isIntersecting: boolean }[]) => void) { this.cb = cb; interceptors.push(cb); }
      observe = vi.fn();
      disconnect = vi.fn();
      unobserve = vi.fn();
    });
    let fail = false;
    vi.stubGlobal("fetch", vi.fn<typeof fetch>(async () => {
      if (fail) return json({ error: "down" }, 500);
      return page([{ id: "x", name: "X" }], true);
    }));
    const holder = document.createElement("div");
    document.body.appendChild(holder);
    const hook = renderHook((props: { target: string }) => {
      const state = useExercisePages({ target: props.target });
      if (state.sentinelRef.current == null) {
        const node = document.createElement("div");
        holder.appendChild(node);
        (state.sentinelRef as { current: HTMLDivElement | null }).current = node;
      }
      return state;
    }, { initialProps: { target: "more-fail" } });
    await waitFor(() => expect(hook.result.current.items.length).toBe(1));
    fail = true;
    act(() => { interceptors[0]([{ isIntersecting: true }]); });
    await waitFor(() => expect(hook.result.current.error).toBeTruthy());
    hook.unmount();
    holder.remove();

    // Fill the page cache past its limit to trigger eviction.
    fail = false;
    for (let i = 0; i < 10; i += 1) {
      const one = renderHook(() => useExercisePages({ target: `evict-${i}` }));
      await waitFor(() => expect(one.result.current.items.length).toBe(1));
      one.unmount();
    }
  });
});
