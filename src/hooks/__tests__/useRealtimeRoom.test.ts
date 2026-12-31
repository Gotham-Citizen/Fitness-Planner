import { act, cleanup,renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useRealtimeRoom } from "../useRealtimeRoom";

import "../../utils/i18n";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

type Handler = (url: string, init?: RequestInit) => Response | Promise<Response>;

const mockFetch = (handler: Handler) => {
  const fn = vi.fn<typeof fetch>(async (input, init) => handler(String(input), init));
  vi.stubGlobal("fetch", fn);
  return fn;
};

const json_17 = (body: unknown) =>
  new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });

const json_19 = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });





describe("useRealtimeRoom part 1", () => {
  beforeEach(() => {
  vi.useRealTimers();
});

  afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

  describe("realtime and throw inbox", () => {
it("connects, forwards messages and stops on disable", async () => {
    const handlers: Record<string, ((e: unknown) => void)[]> = {};
    const close = vi.fn();
     
    class FakeSocket {
      readyState = 1;
      addEventListener = (type: string, cb: (e: unknown) => void) => {
        handlers[type] = [...(handlers[type] || []), cb];
      };
      close = close;
    }
    vi.stubGlobal("WebSocket", FakeSocket as never);
    mockFetch(() => json({ ticket: "t1" }));
    const onEvent = vi.fn();
    const { unmount } = renderHook(() => useRealtimeRoom("room", onEvent, true));
    await waitFor(() => expect(handlers.message).toBeDefined());
    act(() => handlers.message.forEach((cb) => cb({ data: JSON.stringify({ type: "hello" }) })));
    expect(onEvent).toHaveBeenCalledWith({ type: "hello" });
    act(() => handlers.error.forEach((cb) => cb({})));
    expect(close).toHaveBeenCalled();
    unmount();
  });
  });
});

describe("useRealtimeRoom part 2", () => {
  afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

  describe("useRealtimeRoom reconnect and cleanup branches", () => {
  it("skips connecting when disabled, without a room or without WebSocket", () => {
    const fetchMock = vi.fn(async () => json_17({ ticket: "t1" }));
    vi.stubGlobal("fetch", fetchMock);
    const Socket = vi.fn();
    vi.stubGlobal("WebSocket", Socket as never);

    const disabled = renderHook(() => useRealtimeRoom("r1", vi.fn(), false));
    const noRoom = renderHook(() => useRealtimeRoom(null, vi.fn()));
    vi.stubGlobal("WebSocket", undefined);
    const noSocket = renderHook(() => useRealtimeRoom("r2", vi.fn()));

    expect(fetchMock).not.toHaveBeenCalled();
    expect(Socket).not.toHaveBeenCalled();
    disabled.unmount();
    noRoom.unmount();
    noSocket.unmount();
  });

  it("schedules reconnect after a ticket failure, handles socket events and ignores close after unmount", async () => {
    vi.useFakeTimers();
    let calls = 0;
    const fetchMock = vi.fn(async () => {
      calls += 1;
      if (calls === 1) throw new Error("ticket failed");
      return json_17({ ticket: "t1" });
    });
    vi.stubGlobal("fetch", fetchMock);

    const handlers: Record<string, (event: unknown) => void> = {};
    const close = vi.fn();
    const sockets: FakeSocket[] = [];
    class FakeSocket {
      static OPEN = 1;
      readyState = 1;
      // eslint-disable-next-line no-restricted-syntax
      constructor() {
        sockets.push(this);
      }
      addEventListener = (type: string, cb: (event: unknown) => void) => {
        handlers[type] = cb;
      };
      close = close;
    }
    vi.stubGlobal("WebSocket", FakeSocket as never);

    const onEvent = vi.fn();
    const { unmount } = renderHook(() => useRealtimeRoom("r4", onEvent));
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(calls).toBe(1);
    expect(sockets).toHaveLength(0);

    // The failed ticket schedules a reconnect after backoff.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000);
    });
    expect(calls).toBe(2);
    expect(sockets).toHaveLength(1);

    // Open resets the backoff; valid and malformed messages are handled; error closes the socket.
    act(() => {
      handlers.open?.({});
      handlers.message?.({ data: JSON.stringify({ type: "hello" }) });
      handlers.message?.({ data: "not json" });
      handlers.error?.({});
    });
    expect(onEvent).toHaveBeenCalledWith({ type: "hello" });
    expect(close).toHaveBeenCalled();

    // A late close event after unmount does not schedule another reconnect.
    const scheduleSpy = vi.spyOn(window, "setTimeout");
    unmount();
    scheduleSpy.mockClear();
    act(() => {
      handlers.close?.({});
    });
    expect(scheduleSpy).not.toHaveBeenCalled();
  });

  it("skips a missing ticket and unmounts with no timer or a closed socket", async () => {
    let mode: "empty" | "open" | "closed" = "empty";
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => (mode === "empty" ? json_17({}) : json_17({ ticket: "t1" }))),
    );
    const close = vi.fn();
    const sockets: FakeSocket[] = [];
    class FakeSocket {
      static OPEN = 1;
      readyState: number;
      // eslint-disable-next-line no-restricted-syntax
      constructor() {
        this.readyState = mode === "closed" ? 3 : 1;
        sockets.push(this);
      }
      addEventListener = vi.fn();
      close = close;
    }
    vi.stubGlobal("WebSocket", FakeSocket as never);

    const empty = renderHook(() => useRealtimeRoom("r5", vi.fn()));
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(sockets).toHaveLength(0);
    empty.unmount();

    // No pending reconnect timer: cleanup closes an open socket.
    mode = "open";
    const open = renderHook(() => useRealtimeRoom("r6", vi.fn()));
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(sockets).toHaveLength(1);
    open.unmount();
    expect(close).toHaveBeenCalledTimes(1);

    // A closed socket is already shut, so cleanup leaves it alone.
    mode = "closed";
    const closed = renderHook(() => useRealtimeRoom("r7", vi.fn()));
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(sockets).toHaveLength(2);
    closed.unmount();
    expect(close).toHaveBeenCalledTimes(1);
  });
});
});

describe("useRealtimeRoom part 3", () => {
  beforeEach(() => {
  vi.useRealTimers();
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
  );
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

  afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

  describe("useRealtimeRoom branches", () => {
const flush = async () => {
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
  };

it("skips connecting without a ticket and after unmount", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json_19({})));
    const Socket = vi.fn();
    vi.stubGlobal("WebSocket", Socket as never);
    const first = renderHook(() => useRealtimeRoom("r1", vi.fn()));
    await flush();
    expect(Socket).not.toHaveBeenCalled();
    first.unmount();

    let resolveFetch: ((response: Response) => void) | null = null;
    vi.stubGlobal(
      "fetch",
      vi.fn(
        () =>
          new Promise<Response>((resolve) => {
            resolveFetch = resolve;
          }),
      ),
    );
    const second = renderHook(() => useRealtimeRoom("r2", vi.fn()));
    second.unmount();
    await act(async () => {
      resolveFetch?.(json_19({ ticket: "t1" }));
      await Promise.resolve();
    });
    await flush();
    expect(Socket).not.toHaveBeenCalled();
  });

it("clears the reconnect timer and closes an open socket on unmount", async () => {
    const handlers: Record<string, (event: unknown) => void> = {};
    const close = vi.fn();
    const sockets: FakeSocket[] = [];
    class FakeSocket {
      static OPEN = 1;
      readyState = 1;
      // eslint-disable-next-line no-restricted-syntax
      constructor() {
        sockets.push(this);
      }
      addEventListener = (type: string, cb: (event: unknown) => void) => {
        handlers[type] = cb;
      };
      close = close;
    }
    vi.stubGlobal("WebSocket", FakeSocket as never);
    vi.stubGlobal("fetch", vi.fn(async () => json_19({ ticket: "t1" })));
    const clearSpy = vi.spyOn(window, "clearTimeout");
    const { unmount } = renderHook(() => useRealtimeRoom("r3", vi.fn()));
    await flush();
    expect(sockets).toHaveLength(1);

    act(() => {
      handlers.close?.({});
    });
    expect(clearSpy).not.toHaveBeenCalled();
    unmount();
    expect(clearSpy).toHaveBeenCalled();
    expect(close).toHaveBeenCalled();
  });
  });
});
