import { act, cleanup,renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useThrowInbox } from "../useThrowInbox";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

type Handler = (url: string, init?: RequestInit) => Response | Promise<Response>;

const mockFetch = (handler: Handler) => {
  const fn = vi.fn<typeof fetch>(async (input, init) => handler(String(input), init));
  vi.stubGlobal("fetch", fn);
  return fn;
};

const realtime = {
  handlers: new Map<string, (event: unknown) => void>(),
  enabled: new Map<string, boolean>(),
};

const json_19 = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

type Handler_20 = (url: string, init?: RequestInit) => Response | Promise<Response>;

const mockFetch_21 = (handler: Handler_20) => {
  const fn = vi.fn<typeof fetch>(async (input, init) => handler(String(input), init));
  vi.stubGlobal("fetch", fn);
  return fn;
};

const flush = async (ms = 0) => {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms));
  });
};

vi.mock("../useRealtimeRoom", () => ({
  useRealtimeRoom: (room: string | null, onEvent: (event: unknown) => void, enabled = true) => {
    if (!room) return;
    realtime.handlers.set(room, onEvent);
    realtime.enabled.set(room, enabled);
  },
}));



describe("useThrowInbox part 1", () => {
  beforeEach(() => {
  vi.useRealTimers();
});

  afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

  describe("realtime and throw inbox", () => {
it("loads throws and dismisses the first batch", async () => {
    vi.stubGlobal("WebSocket", undefined);
    mockFetch((url, init) => {
      if (url === "/api/throws/inbox") {
        return json({ throws: [
          { id: "t1", fromUserId: "f1", fromName: "Alex", type: "egg", count: 1 },
          { id: "t2", fromUserId: "f1", fromName: "Alex", type: "tomato", count: 2 },
          { id: "t3", fromUserId: "f2", fromName: "Sam", type: "rose", count: 1 },
        ] });
      }
      if (url.includes("/played") && init?.method === "POST") return json({ ok: true });
      return json({}, 404);
    });
    const showError = vi.fn();
    const { result } = renderHook(() => useThrowInbox({
      authenticated: true,
      userId: "u1",
      userName: "Me",
      showError,
      translate: vi.fn((k: string) => k),
    }));
    await waitFor(() => expect(result.current.throwBatch).not.toBeNull());
    expect(result.current.throwBatch?.fromName).toBe("Alex");
    expect(result.current.throwBatch?.items).toHaveLength(2);
    await act(async () => {
      result.current.dismiss();
    });
    await waitFor(() => expect(result.current.throwBatch?.fromName).toBe("Sam"));
    act(() => result.current.dismiss());
  });

it("sends throws with a clamped count", async () => {
    vi.stubGlobal("WebSocket", undefined);
    const fetchFn = mockFetch((url) => {
      if (url === "/api/throws") return json({ ok: true });
      return json({ throws: [] }, 404);
    });
    const { result } = renderHook(() => useThrowInbox({ authenticated: false }));
    await act(async () => {
      await result.current.send({ toUser: { id: "u2" }, type: "egg", count: 99, matchId: "m1" });
    });
    const body = JSON.parse(String(fetchFn.mock.calls.find((c) => String(c[0]).includes("/throws"))?.[1]?.body));
    expect(body).toMatchObject({ toUserId: "u2", type: "egg", count: 20, matchId: "m1" });
  });
  });
});

describe("useThrowInbox part 2", () => {
  beforeEach(() => {
  realtime.handlers.clear();
  realtime.enabled.clear();
});

  afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

  describe("useThrowInbox coverage", () => {
  it("normalizes fields, groups by sender and skips rows that do not fit the batch", async () => {
    mockFetch_21((url) => {
      if (url === "/api/throws/inbox") {
        return json_19({
          throws: [
            { id: "t1", fromUserId: "f1", fromName: "Alex", type: "egg", count: 20 },
            { id: "t2", fromUserId: "f1", fromName: "Alex", type: "egg", count: 1 },
            { id: "t3", fromUserId: null, fromName: "Sam", type: "rose", count: 0, toName: "Bob", createdAt: "2026-01-01" },
            { id: "t4", type: "tomato" },
          ],
        });
      }
      if (url.includes("/played")) return json_19({ ok: true });
      return json_19({}, 404);
    });
    const { result, unmount } = renderHook(() => useThrowInbox({ authenticated: true, userId: "u1" }));
    await waitFor(() => expect(result.current.throwBatch?.items).toHaveLength(1));
    expect(result.current.throwBatch?.fromName).toBe("Alex");

    await act(async () => result.current.dismiss());
    await waitFor(() => expect(result.current.throwBatch?.items[0]?.id).toBe("t2"));
    expect(result.current.throwBatch?.items[0]).toMatchObject({ count: 1, fromName: "Alex" });

    await act(async () => result.current.dismiss());
    await waitFor(() => expect(result.current.throwBatch?.items[0]?.id).toBe("t3"));
    expect(result.current.throwBatch?.items[0]).toMatchObject({
      fromUserId: null,
      count: 1,
      targetName: "Bob",
      createdAt: "2026-01-01",
    });

    await act(async () => result.current.dismiss());
    await waitFor(() => expect(result.current.throwBatch?.items[0]?.id).toBe("t4"));
    expect(result.current.throwBatch?.items[0]).toMatchObject({
      fromUserId: null,
      fromName: "?",
      targetName: "?",
      createdAt: null,
    });
    unmount();
  });

  it("uses the signed-in name as the target and the default send payload", async () => {
    const fetchFn = mockFetch_21((url) => {
      if (url === "/api/throws/inbox") {
        return json_19({ throws: [{ id: "t1", fromUserId: "f1", fromName: "Alex", type: "egg", count: 50 }] });
      }
      if (url === "/api/throws") return json_19({ ok: true });
      return json_19({}, 404);
    });
    const { result, unmount } = renderHook(() =>
      useThrowInbox({ authenticated: true, userId: "u1", userName: "Me" }),
    );
    await waitFor(() => expect(result.current.throwBatch?.items[0]?.id).toBe("t1"));
    expect(result.current.throwBatch?.items[0]).toMatchObject({ targetName: "Me", count: 20 });

    await act(async () => {
      await result.current.send({ toUser: { id: "u2" }, type: "egg" });
    });
    const body = JSON.parse(String(fetchFn.mock.calls.find((c) => String(c[0]).includes("/api/throws") && String(c[0]).endsWith("/throws"))?.[1]?.body));
    expect(body).toMatchObject({ toUserId: "u2", type: "egg", count: 1, source: "friend", matchId: null });
    unmount();
  });

  it("treats dismiss with no active batch as a no-op and ignores invalid inbox payloads", async () => {
    mockFetch_21((url) => {
      if (url === "/api/throws/inbox") return json_19({ throws: "nope" });
      return json_19({}, 404);
    });
    const { result, unmount } = renderHook(() => useThrowInbox({ authenticated: true, userId: "u1" }));
    await act(async () => result.current.dismiss());
    expect(result.current.throwBatch).toBeNull();
    unmount();
  });

  it("queues a late throw from the active sender and ignores duplicate polls", async () => {
    const intervals: Array<() => void> = [];
    vi.spyOn(globalThis, "setInterval").mockImplementation(((cb: () => void) => {
      intervals.push(cb);
      return intervals.length;
    }) as never);
    vi.spyOn(globalThis, "clearInterval").mockImplementation(() => undefined as never);
    let call = 0;
    mockFetch_21((url) => {
      if (url !== "/api/throws/inbox") return json_19({}, 404);
      call += 1;
      if (call === 1) {
        return json_19({ throws: [{ id: "t1", fromUserId: "f1", fromName: "Alex", type: "egg", count: 1 }] });
      }
      if (call === 2) {
        return json_19({
          throws: [
            { id: "t1", fromUserId: "f1", fromName: "Alex", type: "egg", count: 1 },
            { id: "t5", fromUserId: "f1", fromName: "Alex", type: "egg", count: 1 },
          ],
        });
      }
      return json_19({ throws: [{ id: "t1", fromUserId: "f1", fromName: "Alex", type: "egg", count: 1 }] });
    });
    const settle = async () => {
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 20));
      });
    };
    const { result, unmount } = renderHook(() => useThrowInbox({ authenticated: true, userId: "u1" }));
    await settle();
    expect(result.current.throwBatch?.items[0]?.id).toBe("t1");

    await act(async () => {
      intervals[0]();
    });
    await settle();
    expect(call).toBe(2);
    expect(result.current.throwBatch?.itemIds).toEqual(["t1"]);

    await act(async () => result.current.dismiss());
    await settle();
    expect(result.current.throwBatch?.items[0]?.id).toBe("t5");

    await act(async () => {
      intervals[0]();
    });
    await settle();
    expect(call).toBe(3);
    unmount();
  });

  it("shows translated and fallback load errors, but ignores 401 and silent poll failures", async () => {
    const failing = () => mockFetch_21((url) => {
      if (url === "/api/throws/inbox") return Promise.reject(new Error("boom"));
      return json_19({}, 404);
    });
    const showError = vi.fn();
    failing();
    const translated = renderHook(() =>
      useThrowInbox({ authenticated: true, userId: "u1", showError, translate: () => "custom error" }),
    );
    await flush();
    await waitFor(() => expect(showError).toHaveBeenCalledWith("custom error"));
    translated.unmount();

    const fallback = renderHook(() =>
      useThrowInbox({ authenticated: true, userId: "u1", showError }),
    );
    await flush();
    await waitFor(() => expect(showError).toHaveBeenCalledWith("Failed to load throw effects"));
    fallback.unmount();

    showError.mockClear();
    mockFetch_21((url) => {
      if (url === "/api/throws/inbox") return json_19({}, 401);
      return json_19({}, 404);
    });
    const unauthorized = renderHook(() =>
      useThrowInbox({ authenticated: true, userId: "u1", showError }),
    );
    await flush(20);
    expect(showError).not.toHaveBeenCalled();
    unauthorized.unmount();
  });

  it("does not show errors when showError is missing and ignores silent poll rejections", async () => {
    const intervals: Array<() => void> = [];
    vi.spyOn(globalThis, "setInterval").mockImplementation(((cb: () => void) => {
      intervals.push(cb);
      return intervals.length;
    }) as never);
    vi.spyOn(globalThis, "clearInterval").mockImplementation(() => undefined as never);
    let call = 0;
    mockFetch_21((url) => {
      if (url !== "/api/throws/inbox") return json_19({}, 404);
      call += 1;
      if (call === 1) return json_19({ throws: [] });
      return Promise.reject(new Error("poll failed"));
    });
    const showError = vi.fn();
    const { unmount } = renderHook(() => useThrowInbox({ authenticated: true, userId: "u1", showError }));
    await flush(20);
    expect(call).toBe(1);
    await act(async () => {
      intervals[0]();
    });
    await flush(20);
    expect(call).toBe(2);
    expect(showError).not.toHaveBeenCalled();
    unmount();

    mockFetch_21((url) => {
      if (url === "/api/throws/inbox") return Promise.reject(new Error("boom"));
      return json_19({}, 404);
    });
    const bare = renderHook(() => useThrowInbox({ authenticated: true, userId: "u1" }));
    await flush(20);
    bare.unmount();
  });

  it("ignores responses from a replaced or signed-out session", async () => {
    const resolvers: Array<(response: Response) => void> = [];
    mockFetch_21(() => new Promise<Response>((resolve) => resolvers.push(resolve)));
    const { result, rerender, unmount } = renderHook(
      ({ userId, authenticated }: { userId?: string; authenticated: boolean }) =>
        useThrowInbox({ authenticated, userId }),
      { initialProps: { userId: "u1" as string | undefined, authenticated: true } },
    );
    await waitFor(() => expect(resolvers).toHaveLength(1));
    rerender({ userId: "u2", authenticated: true });
    await waitFor(() => expect(resolvers).toHaveLength(2));
    await act(async () => {
      resolvers[0](json_19({ throws: [{ id: "old", fromUserId: "f1", fromName: "Old", type: "egg", count: 1 }] }));
    });
    expect(result.current.throwBatch).toBeNull();
    await act(async () => {
      resolvers[1](json_19({ throws: [{ id: "new", fromUserId: "f2", fromName: "New", type: "egg", count: 1 }] }));
    });
    await waitFor(() => expect(result.current.throwBatch?.items[0]?.id).toBe("new"));

    rerender({ userId: "u2", authenticated: false });
    await waitFor(() => expect(result.current.throwBatch).toBeNull());
    unmount();

    const pending: Array<(response: Response) => void> = [];
    mockFetch_21(() => new Promise<Response>((resolve) => pending.push(resolve)));
    const out = renderHook(
      ({ authenticated }: { authenticated: boolean }) => useThrowInbox({ authenticated, userId: "u3" }),
      { initialProps: { authenticated: true } },
    );
    await waitFor(() => expect(pending).toHaveLength(1));
    out.rerender({ authenticated: false });
    await act(async () => {
      pending[0](json_19({ throws: [{ id: "late", fromUserId: "f3", fromName: "Late", type: "egg", count: 1 }] }));
    });
    expect(out.result.current.throwBatch).toBeNull();
    out.unmount();
  });

  it("ignores a stale poll after sign-out", async () => {
    const intervals: Array<() => void> = [];
    vi.spyOn(globalThis, "setInterval").mockImplementation(((cb: () => void) => {
      intervals.push(cb);
      return intervals.length;
    }) as never);
    vi.spyOn(globalThis, "clearInterval").mockImplementation(() => undefined as never);
    const fetchFn = mockFetch_21((url) => {
      if (url === "/api/throws/inbox") return json_19({ throws: [] });
      return json_19({}, 404);
    });
    const { rerender, unmount } = renderHook(
      ({ authenticated, userId }: { authenticated: boolean; userId: string }) =>
        useThrowInbox({ authenticated, userId }),
      { initialProps: { authenticated: true, userId: "u1" } },
    );
    await flush(20);
    const callsBefore = fetchFn.mock.calls.length;
    expect(callsBefore).toBeGreaterThan(0);
    rerender({ authenticated: false, userId: "u1" });
    await act(async () => {
      intervals[0]();
    });
    await flush(20);
    expect(fetchFn.mock.calls.length).toBe(callsBefore);
    unmount();
  });

  it("appends only matching realtime throw events", async () => {
    mockFetch_21((url) => {
      if (url === "/api/throws/inbox") return json_19({ throws: [] });
      return json_19({}, 404);
    });
    const { result, unmount } = renderHook(() => useThrowInbox({ authenticated: true, userId: "u1" }));
    await waitFor(() => expect(realtime.handlers.get("throw:u1")).toBeDefined());
    expect(realtime.enabled.get("throw:u1")).toBe(true);
    const handler = realtime.handlers.get("throw:u1") as (event: unknown) => void;
    act(() => {
      handler({});
      handler({ type: "other" });
      handler({ type: "throw" });
      handler({ type: "throw", throw: { id: "x", toUserId: "u2" } });
      handler({ type: "throw", throw: { id: "r1", toUserId: "u1", fromUserId: "f9", type: "egg", count: 1 } });
    });
    expect(result.current.throwBatch).toBeNull();
    unmount();

    const guest = renderHook(() => useThrowInbox({ authenticated: false }));
    expect(realtime.handlers.has("throw:u1")).toBe(true);
    guest.unmount();
  });
});
});
