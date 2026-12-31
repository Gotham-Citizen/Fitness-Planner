import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { usePkList, usePkMatch } from "../usePk";

const realtime = vi.hoisted(() => ({
  handlers: new Map<string, (event: unknown) => void>(),
  enabled: new Map<string, boolean>(),
}));

vi.mock("../useRealtimeRoom", () => ({
  useRealtimeRoom: (room: string | null, onEvent: (event: unknown) => void, enabled = true) => {
    if (!room) return;
    realtime.handlers.set(room, onEvent);
    realtime.enabled.set(room, enabled);
  },
}));

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

type Handler = (url: string, init?: RequestInit) => Response | Promise<Response>;

const mockFetch = (handler: Handler) => {
  const fn = vi.fn<typeof fetch>(async (input, init) => handler(String(input), init));
  vi.stubGlobal("fetch", fn);
  return fn;
};

beforeEach(() => {
  realtime.handlers.clear();
  realtime.enabled.clear();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const activeMatch = (id: string, opponentId = "f1") => ({
  id,
  status: "active",
  opponent: { id: opponentId },
});

describe("usePkList branches", () => {
  it("skips loading when unauthenticated and reports load failures", async () => {
    const fetchFn = mockFetch(() => json({}, 500));
    const unauthenticated = renderHook(() => usePkList({ authenticated: false }));
    await act(async () => {
      await expect(unauthenticated.result.current.refresh()).resolves.toEqual([]);
    });
    expect(fetchFn).not.toHaveBeenCalled();

    const showError = vi.fn();
    const authed = renderHook(() => usePkList({ authenticated: true, showError }));
    await waitFor(() => expect(showError).toHaveBeenCalledWith("Failed to load PK matches"));
    expect(authed.result.current.loading).toBe(false);

    // 401 load failures are handled by the auth-lost flow, not toast + error.
    showError.mockClear();
    mockFetch(() => json({ error: "Authentication required" }, 401));
    const expired = renderHook(() => usePkList({ authenticated: true, showError }));
    await waitFor(() => expect(expired.result.current.loading).toBe(false));
    await act(async () => {
      await expect(expired.result.current.refresh()).resolves.toEqual([]);
    });
    expect(showError).not.toHaveBeenCalled();
  });

  it("guards duplicate start requests and maps PK conflicts and fallback errors", async () => {
    let resolvePost: ((response: Response) => void) | undefined;
    const fetchFn = mockFetch((url, init) => {
      if (url === "/api/pk/matches" && !init?.method) return json({ matches: [] });
      if (url === "/api/pk/matches" && init?.method === "POST") {
        return new Promise<Response>((resolve) => {
          resolvePost = resolve;
        });
      }
      return json({}, 404);
    });
    const showError = vi.fn();
    const { result } = renderHook(() => usePkList({ authenticated: true, showError }));
    await waitFor(() => expect(result.current.loading).toBe(false));

    let first: Promise<unknown> | undefined;
    await act(async () => {
      first = result.current.start("f2");
      await expect(result.current.start("f2")).resolves.toBeNull();
    });
    await act(async () => {
      resolvePost?.(json({ match: activeMatch("m9", "f2") }));
      await expect(first).resolves.toMatchObject({ id: "m9" });
    });
    expect(fetchFn.mock.calls.filter(([, init]) => init?.method === "POST")).toHaveLength(1);

    // A coded conflict uses the conflict message from the server.
    mockFetch((url, init) => {
      if (url === "/api/pk/matches" && !init?.method) return json({ matches: [] });
      if (url === "/api/pk/matches" && init?.method === "POST") {
        return json({ error: "Already pending", code: "PK_CONFLICT" }, 409);
      }
      return json({}, 404);
    });
    const conflict = renderHook(() => usePkList({ authenticated: true, showError }));
    await waitFor(() => expect(conflict.result.current.loading).toBe(false));
    await act(async () => {
      await expect(conflict.result.current.start("f3")).rejects.toMatchObject({ status: 409 });
    });
    expect(showError).toHaveBeenLastCalledWith("Already pending");

    // A rejected request without a message uses the generic fallback.
    mockFetch((url, init) => {
      if (url === "/api/pk/matches" && !init?.method) return json({ matches: [] });
      if (url === "/api/pk/matches" && init?.method === "POST") return Promise.reject({ status: 500 });
      return json({}, 404);
    });
    const generic = renderHook(() => usePkList({ authenticated: true, showError }));
    await waitFor(() => expect(generic.result.current.loading).toBe(false));
    await act(async () => {
      await expect(generic.result.current.start("f4")).rejects.toEqual({ status: 500 });
    });
    expect(showError).toHaveBeenLastCalledWith("PK request failed");
  });

  it("explains an existing request and stays silent on 401 start failures", async () => {
    const fetchFn = mockFetch((url, init) => {
      if (url === "/api/pk/matches" && !init?.method) return json({ matches: [activeMatch("m1", "f1")] });
      if (url === "/api/pk/matches" && init?.method === "POST") {
        return json({ error: "Authentication required" }, 401);
      }
      return json({}, 404);
    });
    const showError = vi.fn();
    const { result } = renderHook(() => usePkList({ authenticated: true, showError }));
    await waitFor(() => expect(result.current.matches).toHaveLength(1));

    await act(async () => {
      await expect(result.current.start("f1")).resolves.toBeNull();
    });
    expect(showError).toHaveBeenCalledWith("You already sent a PK request to this friend.");
    expect(fetchFn.mock.calls.filter(([, init]) => init?.method === "POST")).toHaveLength(0);

    showError.mockClear();
    await act(async () => {
      await expect(result.current.start("f5")).rejects.toMatchObject({ status: 401 });
    });
    expect(showError).not.toHaveBeenCalled();
  });

  it("handles realtime list events and ignores empty payloads", async () => {
    let listCalls = 0;
    const fetchFn = mockFetch(() => {
      listCalls += 1;
      return json({ matches: [activeMatch("m1")] });
    });
    const showError = vi.fn();
    const onUserEvent = vi.fn();
    const { result } = renderHook(() =>
      usePkList({
        authenticated: true,
        userId: "u1",
        activeMatchId: "m-active",
        showError,
        onUserEvent,
      }),
    );
    await waitFor(() => expect(result.current.matches).toHaveLength(1));
    const handler = realtime.handlers.get("pk-user:u1");
    expect(handler).toBeTypeOf("function");
    expect(realtime.enabled.get("pk-user:u1")).toBe(true);

    await act(async () => {
      handler?.(null);
    });
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(onUserEvent).not.toHaveBeenCalled();

    await act(async () => {
      handler?.({ type: "pk-declined", matchId: "m-other", byName: "" });
    });
    await waitFor(() => expect(fetchFn).toHaveBeenCalledTimes(2));
    expect(showError).toHaveBeenCalledWith("Your challenge was declined");
    expect(onUserEvent).toHaveBeenCalledWith({ type: "pk-declined", matchId: "m-other", byName: "" });

    showError.mockClear();
    await act(async () => {
      handler?.({ type: "pk-declined", matchId: "m-active", byName: "Sam" });
    });
    await waitFor(() => expect(fetchFn).toHaveBeenCalledTimes(3));
    expect(showError).not.toHaveBeenCalled();
    expect(listCalls).toBe(3);
  });
  it("fills a missing decliner name in the translated decline message", async () => {
    mockFetch(() => json({ matches: [] }));
    const showError = vi.fn();
    const translate = vi.fn((key: string) => key);
    const { result } = renderHook(() =>
      usePkList({
        authenticated: true,
        userId: "u-named",
        activeMatchId: "m-active",
        showError,
        translate,
      }),
    );
    await waitFor(() => expect(result.current.loading).toBe(false));
    const handler = realtime.handlers.get("pk-user:u-named");
    await act(async () => {
      handler?.({ type: "pk-declined", matchId: "m-other", byName: "" });
    });
    expect(translate).toHaveBeenCalledWith("pk.opponentDeclined", { name: "?" });
    expect(showError).toHaveBeenCalledWith("pk.opponentDeclined");
  });
});

describe("usePkMatch branches", () => {
  it("closes the match on 404 and reports other load failures", async () => {
    mockFetch(() => json({ error: "Not found" }, 404));
    const showError = vi.fn();
    const missing = renderHook(() => usePkMatch({ matchId: "m1", showError }));
    await waitFor(() => expect(missing.result.current.closedReason).toEqual({ type: "ended" }));
    expect(missing.result.current.match).toBeNull();
    expect(showError).not.toHaveBeenCalled();
    expect(realtime.enabled.get("pk:m1")).toBe(false);

    showError.mockClear();
    mockFetch(() => json({ error: "Server down" }, 500));
    renderHook(() => usePkMatch({ matchId: "m2", showError }));
    await waitFor(() => expect(showError).toHaveBeenCalledWith("Failed to load PK match"));

    showError.mockClear();
    mockFetch(() => json({ error: "Authentication required" }, 401));
    const expired = renderHook(() => usePkMatch({ matchId: "m3", showError }));
    await act(async () => {
      await expect(expired.result.current.refresh()).resolves.toBeNull();
    });
    expect(showError).not.toHaveBeenCalled();
  });

  it("handles realtime events, self echoes and closed reasons", async () => {
    let fetchCalls = 0;
    const fetchFn = mockFetch((url, init) => {
      if (url === "/api/pk/matches/m1" && !init?.method) {
        fetchCalls += 1;
        return json({ match: activeMatch("m1") });
      }
      return json({}, 404);
    });
    const { result } = renderHook(() => usePkMatch({ matchId: "m1", selfId: "me" }));
    await waitFor(() => expect(result.current.match?.id).toBe("m1"));
    const handler = realtime.handlers.get("pk:m1");
    expect(handler).toBeTypeOf("function");

    await act(async () => {
      handler?.(null);
      handler?.({ type: "pk-progress", by: "me" });
    });
    expect(fetchFn).toHaveBeenCalledTimes(fetchCalls);

    const beforeRefresh = fetchFn.mock.calls.length;
    await act(async () => {
      handler?.({ type: "pk-progress", by: "other" });
    });
    await waitFor(() => expect(fetchFn.mock.calls.length).toBe(beforeRefresh + 1));
    expect(fetchCalls).toBe(beforeRefresh + 1);

    await act(async () => {
      handler?.({ type: "pk-cancelled", byName: "" });
    });
    expect(result.current.match).toBeNull();
    expect(result.current.closedReason).toEqual({ type: "cancelled", name: "" });

    // A separate match handles the declined event with the opponent's name.
    mockFetch(() => json({ match: activeMatch("m2") }));
    const declined = renderHook(() => usePkMatch({ matchId: "m2" }));
    await waitFor(() => expect(declined.result.current.match?.id).toBe("m2"));
    await act(async () => {
      realtime.handlers.get("pk:m2")?.({ type: "pk-declined", byName: "Sam" });
    });
    expect(declined.result.current.match).toBeNull();
    expect(declined.result.current.closedReason).toEqual({ type: "declined", name: "Sam" });
  });

  it("clears the match when respond returns no match and skips calls without a match id", async () => {
    mockFetch((url, init) => {
      if (url === "/api/pk/matches/m1" && !init?.method) return json({ match: activeMatch("m1") });
      if (url === "/api/pk/matches/m1/respond" && init?.method === "POST") {
        return json({ match: null });
      }
      return json({}, 404);
    });
    const { result } = renderHook(() => usePkMatch({ matchId: "m1" }));
    await waitFor(() => expect(result.current.match?.id).toBe("m1"));
    await act(async () => {
      await expect(result.current.respond(false)).resolves.toBeNull();
    });
    expect(result.current.match).toBeNull();

    const { result: empty } = renderHook(() => usePkMatch({ matchId: null }));
    await act(async () => {
      await expect(empty.current.respond(true)).resolves.toBeNull();
      await expect(empty.current.propose("e1")).resolves.toBeNull();
      await expect(empty.current.respondProposal("p1", true)).resolves.toBeNull();
      await expect(empty.current.ready()).resolves.toBeNull();
      await expect(empty.current.cancel()).resolves.toBeNull();
    });
  });
});

describe("usePk edge cases", () => {
  it("handles empty match payloads, statusless matches and raw error messages", async () => {
    mockFetch(() => json({}));
    const showError = vi.fn();
    const { result } = renderHook(() => usePkList({ authenticated: true, showError }));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.matches).toEqual([]);

    // A statusless match with no opponent does not block a new request.
    mockFetch((url, init) => {
      if (url === "/api/pk/matches" && !init?.method) {
        return json({ matches: [{ id: "x", status: null, opponent: null }, { id: "y", status: "finished" }] });
      }
      if (url === "/api/pk/matches" && init?.method === "POST") return json({});
      return json({}, 404);
    });
    const second = renderHook(() => usePkList({ authenticated: true, showError }));
    await waitFor(() => expect(second.result.current.matches).toHaveLength(2));
    await act(async () => {
      await expect(second.result.current.start("f2")).resolves.toBeNull();
    });

    // A translation that misses shows the raw server message.
    mockFetch((url, init) => {
      if (url === "/api/pk/matches" && !init?.method) return json({ matches: [] });
      if (url === "/api/pk/matches" && init?.method === "POST") {
        return Promise.reject({ status: 500, message: "Boom" });
      }
      return json({}, 404);
    });
    const emptyTranslate = vi.fn(() => "");
    const raw = renderHook(() =>
      usePkList({ authenticated: true, showError, translate: emptyTranslate }),
    );
    await waitFor(() => expect(raw.result.current.loading).toBe(false));
    await act(async () => {
      await expect(raw.result.current.start("f3")).rejects.toEqual({ status: 500, message: "Boom" });
    });
    expect(showError).toHaveBeenLastCalledWith("Boom");
  }, 15_000);

  it("blocks waiting matches, formats declined names and patches list rows", async () => {
    const matches = [
      { id: "m1", status: "waiting", opponent: { id: 5 } },
      { id: "m2", status: "active", opponent: { id: "f2" } },
    ];
    mockFetch((url, init) => {
      if (url === "/api/pk/matches" && !init?.method) return json({ matches });
      if (url.includes("/respond")) return json({ match: { id: "m2", status: "ready" } });
      if (url.includes("/cancel")) return json({ match: { id: "m1", status: "finished" } });
      return json({}, 404);
    });
    const showError = vi.fn();
    const translate = vi.fn((key: string, opts?: Record<string, unknown>) =>
      opts?.name ? `${key}:${opts.name}` : key,
    );
    const { result } = renderHook(() =>
      usePkList({ authenticated: true, userId: "u2", showError, translate }),
    );
    await waitFor(() => expect(result.current.matches).toHaveLength(2));

    // A numeric opponent id still counts as an existing open match.
    await act(async () => {
      await expect(result.current.start("5")).resolves.toBeNull();
    });
    expect(showError).toHaveBeenLastCalledWith("pk.requestExists");

    // Realtime declined event uses the translated name.
    await act(async () => {
      realtime.handlers.get("pk-user:u2")?.({ type: "pk-declined", matchId: "other", byName: "Sam" });
    });
    await waitFor(() => expect(showError).toHaveBeenCalledWith("pk.opponentDeclined:Sam"));

    // Responding updates the matching row and leaves the other row alone.
    await act(async () => {
      await result.current.respond("m1", true);
    });
    expect(result.current.matches.find((m) => m.id === "m2")?.status).toBe("ready");
    expect(result.current.matches.find((m) => m.id === "m1")?.status).toBe("waiting");

    // Cancel with a match reply merges it in.
    await act(async () => {
      await result.current.cancel("m1");
    });
    expect(result.current.matches.find((m) => m.id === "m1")?.status).toBe("finished");

    // Respond with no match removes the row; cancel with no match also removes it.
    mockFetch((url, init) => {
      if (url === "/api/pk/matches" && !init?.method) return json({ matches: [] });
      if (url.includes("/respond") || url.includes("/cancel")) return json({});
      return json({}, 404);
    });
    const removed = renderHook(() => usePkList({ authenticated: true }));
    await waitFor(() => expect(removed.result.current.matches).toEqual([]));
    await act(async () => {
      await expect(removed.result.current.respond("m9", false)).resolves.toBeNull();
      await expect(removed.result.current.cancel("m9")).resolves.toBeUndefined();
    });
  });

  it("handles match payload gaps, disabled refreshes and mutation replies", async () => {
    mockFetch(() => json({}));
    const disabled = renderHook(() => usePkMatch({ matchId: "m1", enabled: false }));
    await act(async () => {
      await expect(disabled.result.current.refresh()).resolves.toBeNull();
    });

    const empty = renderHook(() => usePkMatch({ matchId: "m2" }));
    await waitFor(() => expect(empty.result.current.match).toBeNull());
    await act(async () => {
      await expect(empty.result.current.refresh()).resolves.toBeNull();
    });

    mockFetch((url, init) => {
      if (url === "/api/pk/matches/m3" && !init?.method) return json({ match: activeMatch("m3") });
      if (url.includes("/exercises")) {
        if (url.includes("/respond")) return json({ match: { id: "m3", status: "ready" } });
        return json({});
      }
      if (url.includes("/respond")) return json({ match: { id: "m3", status: "active" } });
      if (url.includes("/ready")) return json({ match: { id: "m3" } });
      return json({}, 404);
    });
    const { result } = renderHook(() => usePkMatch({ matchId: "m3" }));
    await waitFor(() => expect(result.current.match?.id).toBe("m3"));
    await act(async () => {
      await expect(result.current.propose("ex1")).resolves.toBeNull();
      await expect(result.current.respondProposal("p1", true)).resolves.toMatchObject({ id: "m3" });
      await expect(result.current.ready()).resolves.toEqual({ match: { id: "m3" } });
      await expect(result.current.respond(true)).resolves.toMatchObject({ id: "m3" });
      expect(result.current.match?.id).toBe("m3");
    });
    // Realtime with no selfId does not treat a by value as an echo, and an empty
    // by value passes through too.
    await act(async () => {
      realtime.handlers.get("pk:m3")?.({ type: "pk-progress", by: "me" });
      realtime.handlers.get("pk:m3")?.({ type: "pk-progress", by: "" });
    });
    await waitFor(() => expect(result.current.match?.id).toBe("m3"));

    mockFetch((url) => {
      if (url.includes("/cancel")) return json({ match: null });
      return json({}, 404);
    });
    await act(async () => {
      await expect(result.current.cancel()).resolves.toBeNull();
    });
    expect(result.current.match).toBeNull();
  });

  it("removes a match from the server and filters a cancelled row", async () => {
    let matches = [
      { id: "m1", status: "finished" },
      { id: "m2", status: "active" },
    ];
    const fetchFn = mockFetch((url, init) => {
      if (url === "/api/pk/matches" && !init?.method) return json({ matches });
      if (url === "/api/pk/matches/m1" && init?.method === "DELETE") {
        matches = matches.filter((m) => m.id !== "m1");
        return json({ ok: true });
      }
      if (url.includes("/cancel")) return json({});
      return json({}, 404);
    });
    const { result } = renderHook(() => usePkList({ authenticated: true }));
    await waitFor(() => expect(result.current.matches).toHaveLength(2));

    await act(async () => {
      await result.current.remove("m1");
    });
    expect(result.current.matches.map((m) => m.id)).toEqual(["m2"]);
    expect(fetchFn).toHaveBeenCalledWith("/api/pk/matches/m1", expect.objectContaining({ method: "DELETE" }));

    // A cancel reply with no match filters the remaining row out locally.
    await act(async () => {
      await result.current.cancel("m2");
    });
    expect(result.current.matches).toEqual([]);
  });

  it("polls an active match on an interval", async () => {
    vi.useFakeTimers();
    let calls = 0;
    mockFetch((url, init) => {
      if (url === "/api/pk/matches/m4" && !init?.method) {
        calls += 1;
        return json({ match: activeMatch("m4") });
      }
      return json({}, 404);
    });
    const { result, unmount } = renderHook(() => usePkMatch({ matchId: "m4" }));
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(result.current.match?.id).toBe("m4");
    const initial = calls;
    await act(async () => {
      vi.advanceTimersByTime(4000);
      await Promise.resolve();
    });
    expect(calls).toBe(initial + 1);
    unmount();
    vi.useRealTimers();
  });
});

describe("usePkList missing opponent ids", () => {
  it("does not treat a match without an opponent id as an existing request", async () => {
    const fetchFn = mockFetch((url, init) => {
      if (url === "/api/pk/matches" && !init?.method) {
        return json({ matches: [{ id: "m0", status: "active", opponent: null }] });
      }
      if (url === "/api/pk/matches" && init?.method === "POST") {
        return json({ match: activeMatch("m9", "f1") });
      }
      return json({}, 404);
    });
    const { result } = renderHook(() => usePkList({ authenticated: true }));
    await waitFor(() => expect(result.current.matches).toHaveLength(1));
    await act(async () => {
      await expect(result.current.start("f1")).resolves.toMatchObject({ id: "m9" });
    });
    expect(fetchFn.mock.calls.filter(([, init]) => init?.method === "POST")).toHaveLength(1);
  });
});
