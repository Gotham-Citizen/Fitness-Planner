import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError, authHeaders, fetchCsrfToken, getApiBase, getCsrfToken, isObject, notifyAuthLost, parseExerciseCollection, parseUser, realtimeWebSocketUrl, refreshCsrfToken, request, setCsrfToken } from "../client";

describe("client (part 1)", () => {
const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  setCsrfToken(null);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const lastCall = () => fetchMock.mock.calls[fetchMock.mock.calls.length - 1];

describe("api client", () => {
it("exposes base helpers", () => {
    expect(getApiBase()).toBe("");
    expect(realtimeWebSocketUrl("room1", "t1")).toBe("ws://localhost:3000/api/realtime?room=room1&ticket=t1");
  });

it("sets and reads the CSRF token and headers", () => {
    setCsrfToken("abc");
    expect(getCsrfToken()).toBe("abc");
    expect(authHeaders("POST")).toEqual({ "X-CSRF-Token": "abc" });
    expect(authHeaders("GET")).toEqual({});
    setCsrfToken("");
    expect(getCsrfToken()).toBeNull();
  });

it("validates objects, users and exercise collections", () => {
    expect(isObject({})).toBe(true);
    expect(isObject([])).toBe(false);
    expect(isObject(null)).toBe(false);
    expect(parseUser({ id: "u1" })).toEqual({ id: "u1" });
    expect(() => parseUser({})).toThrow("Invalid account response");
    expect(() => parseExerciseCollection({})).toThrow("Invalid exercise response");
    expect(parseExerciseCollection([{ id: "1" }, { nope: true }])).toEqual([{ id: "1" }]);
  });

it("sends requests with JSON bodies and credentials", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ ok: true }));
    const result = await request<{ ok: boolean }>("/thing", { method: "POST", body: { a: 1 } });
    expect(result).toEqual({ ok: true });
    const [url, init] = lastCall();
    expect(url).toBe("/api/thing");
    expect(init?.method).toBe("POST");
    expect(init?.body).toBe(JSON.stringify({ a: 1 }));
    expect(init?.credentials).toBe("include");
  });

it("throws ApiError with parsed error fields", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({
      error: "Bad request",
      code: "BAD",
      existing: { id: "x" },
      incompleteCount: 2,
      incompleteIds: ["a", "b"],
    }, 400));
    await expect(request("/thing")).rejects.toMatchObject({
      message: "Bad request",
      status: 400,
      code: "BAD",
      existing: { id: "x" },
      incompleteCount: 2,
      incompleteIds: ["a", "b"],
    });
    expect(new ApiError("msg").status).toBe(0);
    expect(new ApiError("msg", { code: "X", existing: 1 }).code).toBe("X");
  });

it("falls back to the default message when the error body is not JSON", async () => {
    fetchMock.mockResolvedValueOnce(new Response("nope", { status: 500 }));
    await expect(request("/thing")).rejects.toMatchObject({ message: "Request failed (500)" });
  });

it("maps timeouts to ApiError", async () => {
    const err = new Error("timeout");
    err.name = "TimeoutError";
    fetchMock.mockRejectedValueOnce(err);
    await expect(request("/thing")).rejects.toMatchObject({ code: "TIMEOUT" });
  });

it("passes network errors through", async () => {
    fetchMock.mockRejectedValueOnce(new Error("network down"));
    await expect(request("/thing")).rejects.toThrow("network down");
  });

it("dispatches auth lost on 401 except for login/signup", async () => {
    const listener = vi.fn();
    window.addEventListener("fitplan:auth-lost", listener);
    fetchMock.mockResolvedValueOnce(jsonResponse({ error: "nope" }, 401));
    await expect(request("/friends")).rejects.toThrow("nope");
    expect(listener).toHaveBeenCalledTimes(1);
    notifyAuthLost("/auth/login");
    expect(listener).toHaveBeenCalledTimes(1);
    window.removeEventListener("fitplan:auth-lost", listener);
  });

it("retries once after a CSRF failure", async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ error: "CSRF token missing or invalid" }, 403))
      .mockResolvedValueOnce(jsonResponse({ csrfToken: "fresh" }))
      .mockResolvedValueOnce(jsonResponse({ ok: true }));
    const result = await request("/thing", { method: "POST" });
    expect(result).toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(getCsrfToken()).toBe("fresh");
  });

it("does not retry CSRF failures for the csrf endpoint", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ error: "CSRF token missing or invalid" }, 403));
    await expect(request("/auth/csrf")).rejects.toThrow("CSRF token missing or invalid");
  });

it("coalesces concurrent CSRF token fetches", async () => {
    fetchMock.mockImplementation(async () => jsonResponse({ csrfToken: "tok" }));
    const [a, b] = await Promise.all([fetchCsrfToken(), fetchCsrfToken()]);
    expect(a).toBe("tok");
    expect(b).toBe("tok");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await refreshCsrfToken();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
  });
});

describe("client (part 2)", () => {
describe("api client coverage edges", () => {
afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    vi.resetModules();
  });

it("builds websocket urls for http and https origins", async () => {
    const url = realtimeWebSocketUrl("room-1", "ticket-1");
    expect(url).toContain("/api/realtime");

    const originalWindow = globalThis.window;
    try {
      vi.stubGlobal("window", undefined);
      expect(() => realtimeWebSocketUrl("room-1", "ticket-1")).toThrow();
    } finally {
      vi.stubGlobal("window", originalWindow);
    }

    vi.stubEnv("NEXT_PUBLIC_API_BASE", "https://api.example.com");
    vi.resetModules();
    const httpsClient = await import("../client");
    expect(httpsClient.realtimeWebSocketUrl("room-1", "ticket-1")).toContain("wss://");
  });

it("rejects an invalid csrf token response", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({}), { status: 200 })));
    await expect(refreshCsrfToken()).rejects.toThrow("Invalid CSRF response");
  });

it("works without AbortSignal.timeout", async () => {
    const original = AbortSignal.timeout;
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (AbortSignal as any).timeout = undefined;
      vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ ok: true }), { status: 200 })));
      const result = await request<{ ok: boolean }>("/ping");
      expect(result.ok).toBe(true);
    } finally {
      AbortSignal.timeout = original;
    }
  });
  });
});
