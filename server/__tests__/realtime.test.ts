// @vitest-environment node

import { env } from "cloudflare:workers";
import { afterEach, describe, expect, it, vi, afterAll, beforeAll, beforeEach } from "vitest";
import { broadcastRoom, originAllowed, RealtimeRoom } from "../realtime";
import type { Server } from "node:http";
import db, { normalizeQuestionnaire } from "../db";
import { createToken } from "../auth";
import { configuredApiOrigin, validateFetchUrl } from "../ssrf";

const pgState = vi.hoisted(() => ({ pending: null as null | { requester_id: string } }));

const mockedRealtime = vi.hoisted(() => ({ broadcastRoom: vi.fn() }));

vi.mock("../db", () => {
  const cache = new Map<string, ReturnType<typeof vi.fn>>();
  const db = new Proxy({}, {
    get(_target, prop: string) {
      if (!cache.has(prop)) cache.set(prop, vi.fn());
      return cache.get(prop);
    },
  });
  return {
    default: db,
    normalizeQuestionnaire: vi.fn((raw: unknown) => {
      if (raw === "bad") throw new Error("bad questionnaire");
      return { answers: raw };
    }),
  };
});

vi.mock("../pg", () => ({
  getDatabase: () => ({
    prepare: () => ({
      bind: () => ({ first: async () => pgState.pending }),
    }),
  }),
}));

vi.mock("../ssrf", () => ({
  configuredApiOrigin: vi.fn(() => null),
  fetchSafe: vi.fn(),
  validateFetchUrl: vi.fn((raw: unknown) => new URL(String(raw))),
}));

vi.mock("imagescript", () => ({
  Image: {
    decode: vi.fn(async () => ({
      encode: async () => new Uint8Array([137, 80, 78, 71]),
    })),
  },
}));

describe("realtime (part 1)", () => {
const savedCors = process.env.CORS_ORIGIN;

const testEnv = env as unknown as Record<string, unknown>;

const savedRealtime = testEnv.PK_REALTIME;

const savedEnvCors = testEnv.CORS_ORIGIN;

describe("server realtime", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    if (savedCors === undefined) delete process.env.CORS_ORIGIN;
    else process.env.CORS_ORIGIN = savedCors;
    if (savedRealtime === undefined) delete testEnv.PK_REALTIME;
    else testEnv.PK_REALTIME = savedRealtime;
    if (savedEnvCors === undefined) delete testEnv.CORS_ORIGIN;
    else testEnv.CORS_ORIGIN = savedEnvCors;
  });

  it("checks request origins against the allowlist and local dev hosts", () => {
    expect(originAllowed(new Request("https://app.example.com/api"), { CORS_ORIGIN: "https://app.example.com" })).toBe(true);
    expect(originAllowed(new Request("https://app.example.com/api"), {})).toBe(true);
    expect(
      originAllowed(
        new Request("https://app.example.com/api", { headers: { Origin: "https://other.example.com/" } }),
        { CORS_ORIGIN: "https://app.example.com/" },
      ),
    ).toBe(false);
    expect(
      originAllowed(
        new Request("https://app.example.com/api", { headers: { Origin: "https://app.example.com/" } }),
        { CORS_ORIGIN: "https://app.example.com" },
      ),
    ).toBe(true);
    expect(
      originAllowed(
        new Request("http://localhost:3000/api", { headers: { Origin: "http://localhost:5173" } }),
        { CORS_ORIGIN: "https://app.example.com" },
      ),
    ).toBe(true);
    expect(
      originAllowed(
        new Request("https://app.example.com/api", { headers: { Origin: "http://localhost:5173" } }),
        { CORS_ORIGIN: "https://app.example.com" },
      ),
    ).toBe(false);
    expect(
      originAllowed(
        new Request("https://app.example.com/api", { headers: { Origin: "not a url" } }),
        { CORS_ORIGIN: "https://app.example.com" },
      ),
    ).toBe(false);
  });

  it("broadcasts to rooms best-effort", () => {
    expect(() => broadcastRoom(undefined, "room-1", { ok: true })).not.toThrow();

    const fetch = vi.fn(async () => new Response(null, { status: 200 }));
    const binding = {
      idFromName: vi.fn((name: string) => `id:${name}`),
      get: vi.fn(() => ({ fetch })),
    };
    broadcastRoom({ PK_REALTIME: binding }, "room 1", { score: 7 });
    expect(binding.idFromName).toHaveBeenCalledWith("room 1");
    expect(binding.get).toHaveBeenCalledWith("id:room 1");
    expect(fetch).toHaveBeenCalledWith(
      "https://realtime.internal/room%201",
      expect.objectContaining({
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "broadcast", message: { score: 7 } }),
      }),
    );

    const rejecting = vi.fn(async () => {
      throw new Error("offline");
    });
    expect(() =>
      broadcastRoom(
        { PK_REALTIME: { idFromName: () => "id", get: () => ({ fetch: rejecting }) } },
        "room-1",
        "msg",
      ),
    ).not.toThrow();

    const broken = {
      idFromName: () => "id",
      get: () => {
        throw new Error("no stub");
      },
    };
    expect(() => broadcastRoom({ PK_REALTIME: broken }, "room-1", "msg")).not.toThrow();
  });

  it("falls back to the worker env binding and CORS origin", () => {
    const send = vi.fn(async () => new Response(null, { status: 200 }));
    const binding = {
      idFromName: vi.fn((name: string) => `env:${name}`),
      get: vi.fn(() => ({ fetch: send })),
    };
    testEnv.PK_REALTIME = binding;
    testEnv.CORS_ORIGIN = "https://env.example.com/";

    broadcastRoom(undefined, "env-room", { ok: true });
    expect(binding.idFromName).toHaveBeenCalledWith("env-room");
    expect(binding.get).toHaveBeenCalledWith("env:env-room");
    expect(send).toHaveBeenCalledWith(
      "https://realtime.internal/env-room",
      expect.objectContaining({ method: "POST" }),
    );

    const request = new Request("https://api.example.com/api", {
      headers: { Origin: "https://env.example.com" },
    });
    expect(originAllowed(request, {})).toBe(true);
    expect(
      originAllowed(
        new Request("https://api.example.com/api", {
          headers: { Origin: "http://127.0.0.1:5173" },
        }),
        { CORS_ORIGIN: "https://other.example.com" },
      ),
    ).toBe(false);
    expect(
      originAllowed(
        new Request("http://127.0.0.1:8787/api", {
          headers: { Origin: "http://127.0.0.1:5173" },
        }),
        { CORS_ORIGIN: "https://other.example.com" },
      ),
    ).toBe(true);
    expect(
      originAllowed(
        new Request("http://[::1]:8787/api", {
          headers: { Origin: "http://[::1]:5173" },
        }),
        { CORS_ORIGIN: "https://other.example.com" },
      ),
    ).toBe(true);
  });

  it("reads the process env CORS origin and allows an empty allowlist to reject", () => {
    delete testEnv.CORS_ORIGIN;
    process.env.CORS_ORIGIN = "https://proc.example.com";
    expect(
      originAllowed(
        new Request("https://api.example.com/api", { headers: { Origin: "https://proc.example.com" } }),
        {},
      ),
    ).toBe(true);

    delete process.env.CORS_ORIGIN;
    expect(
      originAllowed(
        new Request("https://api.example.com/api", { headers: { Origin: "https://nobody.example.com" } }),
        {},
      ),
    ).toBe(false);
  });

  it("accepts a websocket upgrade and announces the connection", async () => {
    const client = { id: "client-socket" };
    const server = { send: vi.fn() };
    vi.stubGlobal(
      "WebSocketPair",
      class {
        0 = client;
        1 = server;
      },
    );
    vi.stubGlobal(
      "Response",
      class {
        status: number;
        webSocket: unknown;
        constructor(_body: unknown, init?: { status?: number; webSocket?: unknown }) {
          this.status = init?.status ?? 200;
          this.webSocket = init?.webSocket;
        }
      },
    );

    const state = { acceptWebSocket: vi.fn(), getWebSockets: vi.fn(() => []) };
    const room = new RealtimeRoom(state);
    const response = await room.fetch(
      new Request("https://realtime.internal/room", {
        headers: { Upgrade: "WebSocket" },
      }),
    );

    expect(response.status).toBe(101);
    expect((response as unknown as { webSocket: unknown }).webSocket).toBe(client);
    expect(state.acceptWebSocket).toHaveBeenCalledWith(server);
    expect(room.sockets.has(server)).toBe(true);
    expect(server.send).toHaveBeenCalledWith(JSON.stringify({ type: "connected" }));
  });

  it("manages room sockets, broadcasts and ping frames", async () => {
    const restored = { send: vi.fn() };
    const state = {
      acceptWebSocket: vi.fn(),
      getWebSockets: vi.fn(() => [restored]),
    };
    const room = new RealtimeRoom(state);
    room.broadcast({ hello: "world" });
    expect(restored.send).toHaveBeenCalledWith(JSON.stringify({ hello: "world" }));

    const good = { send: vi.fn() };
    const bad = {
      send: vi.fn(() => {
        throw new Error("closed");
      }),
    };
    room.sockets.add(good);
    room.sockets.add(bad);
    room.broadcast("payload");
    expect(good.send).toHaveBeenCalledWith(JSON.stringify("payload"));
    expect(room.sockets.has(bad)).toBe(false);

    const socket = { send: vi.fn() };
    await room.webSocketMessage(socket, "ping");
    expect(socket.send).toHaveBeenCalledWith("pong");
    await room.webSocketMessage(socket, JSON.stringify({ type: "ping", at: 123 }));
    expect(socket.send).toHaveBeenLastCalledWith(JSON.stringify({ type: "pong", at: 123 }));
    await room.webSocketMessage(socket, JSON.stringify({ type: "ping" }));
    expect(socket.send).toHaveBeenLastCalledWith(JSON.stringify({ type: "pong", at: null }));
    await room.webSocketMessage(socket, JSON.stringify({ type: "pong" }));
    await room.webSocketMessage(socket, "not json");
    await room.webSocketMessage(socket, new ArrayBuffer(2));
    expect(socket.send).toHaveBeenCalledTimes(3);

    await room.webSocketClose(socket);
    await room.webSocketError(good);
    expect(room.sockets.has(good)).toBe(false);
  });

  it("starts empty when getWebSockets is missing", () => {
    const state = { acceptWebSocket: vi.fn() };
    const room = new RealtimeRoom(state as never);
    expect(room.sockets.size).toBe(0);
    const added = { send: vi.fn() };
    room.sockets.add(added);
    room.broadcast({ ok: true });
    expect(added.send).toHaveBeenCalledWith(JSON.stringify({ ok: true }));
  });

  it("handles broadcast and unknown HTTP requests", async () => {
    const state = { acceptWebSocket: vi.fn(), getWebSockets: vi.fn(() => []) };
    const room = new RealtimeRoom(state);
    const broadcastSpy = vi.spyOn(room, "broadcast");

    const res = await room.fetch(
      new Request("https://realtime.internal/room", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "broadcast", message: { ping: 1 } }),
      }),
    );
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ ok: true });
    expect(broadcastSpy).toHaveBeenCalledWith({ ping: 1 });

    const badBody = await room.fetch(
      new Request("https://realtime.internal/room", {
        method: "POST",
        body: "not-json",
      }),
    );
    expect(badBody.status).toBe(200);
    expect(broadcastSpy).toHaveBeenCalledTimes(1);

    const missing = await room.fetch(new Request("https://realtime.internal/room"));
    expect(missing.status).toBe(404);
  });
});
});

describe("realtime (part 2)", () => {
const m = db as unknown as Record<string, ReturnType<typeof vi.fn>>;

const broadcast = mockedRealtime.broadcastRoom;

const originMock = vi.mocked(configuredApiOrigin);

const validateUrl = vi.mocked(validateFetchUrl);

let server: Server;

let baseUrl = "";

let token = "";

interface ApiOptions {
  method?: string;
  token?: string | null;
  body?: unknown;
  raw?: BodyInit;
  headers?: Record<string, string>;
}

const api = async (path: string, opts: ApiOptions = {}) => {
  const headers: Record<string, string> = { ...(opts.headers ?? {}) };
  if (opts.token !== null) headers.Authorization = `Bearer ${opts.token ?? token}`;
  let body: BodyInit | undefined;
  if (opts.raw !== undefined) {
    body = opts.raw;
  } else if (opts.body !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(opts.body);
  }
  const method = opts.method ?? (body !== undefined ? "POST" : "GET");
  // Anonymous unsafe requests still need the double-submit CSRF pair.
  if (opts.token === null && ["POST", "PUT", "DELETE"].includes(method)) {
    headers.Cookie = "fitplan_csrf=csrf-anon";
    headers["X-CSRF-Token"] = "csrf-anon";
  }
  const res = await fetch(`${baseUrl}${path}`, { method, headers, body });
  const text = await res.text();
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { status: res.status, headers: res.headers, json, text };
};

const user = (overrides: Record<string, unknown> = {}) => ({
  id: "user-1",
  email: "user@example.com",
  name: "User",
  createdAt: "2026-01-01T00:00:00.000Z",
  ...overrides,
});

beforeAll(async () => {
  process.env.JWT_SECRET = "test-secret-at-least-32-characters-long";
  vi.doMock("../realtime", () => ({ broadcastRoom: mockedRealtime.broadcastRoom }));
  const { createApp } = await import("../app");
  const app = createApp();
  await new Promise<void>((resolve) => {
    server = app.listen(0, "127.0.0.1", () => resolve());
  });
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("server has no port");
  baseUrl = `http://127.0.0.1:${address.port}`;
  token = await createToken("user-1", 0);
});

afterAll(async () => {
  await new Promise<void>((resolve, reject) => {
    server.close((err) => (err ? reject(err) : resolve()));
  });
});

beforeEach(() => {
  vi.resetAllMocks();
  pgState.pending = null;
  m.getUserTokenVersion.mockResolvedValue(0);
  originMock.mockReturnValue(null);
  validateUrl.mockImplementation((raw: unknown) => new URL(String(raw)));
  vi.mocked(normalizeQuestionnaire).mockImplementation((raw: unknown) => {
    if (raw === "bad") throw new Error("bad questionnaire");
    return { answers: raw } as never;
  });
});

describe("friend routes", () => {
it("sends friend requests and maps coded errors", async () => {
    expect((await api("/api/friends/requests", { body: {} })).status).toBe(400);
    expect((await api("/api/friends/requests", { body: { email: "bad" } })).status).toBe(400);

    m.getUserByEmail.mockResolvedValueOnce(null);
    const missing = await api("/api/friends/requests", { body: { email: "x@y.co" } });
    expect(missing.status).toBe(404);

    m.getUserByFriendCode.mockResolvedValueOnce(user({ id: "u2" }));
    m.createFriendRequest.mockResolvedValueOnce([{ id: "r1" }]);
    const ok = await api("/api/friends/requests", { body: { code: "C2" } });
    expect(ok.status).toBe(201);
    expect(broadcast).toHaveBeenCalledWith(
      expect.anything(), "pk-user:u2", { type: "friend-request" },
    );

    const mappings: Array<[string, number]> = [
      ["FRIEND_SELF", 400],
      ["FRIEND_NOT_FOUND", 404],
      ["FRIEND_EXISTS", 409],
    ];
    for (const [code, status] of mappings) {
      m.getUserByEmail.mockResolvedValueOnce(user({ id: "u2" }));
      m.createFriendRequest.mockRejectedValueOnce({ code, message: "friend error" });
      const res = await api("/api/friends/requests", { body: { email: "x@y.co" } });
      expect(res.status).toBe(status);
      expect(res.json).toEqual({ error: "friend error", code });
    }

    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    m.getUserByEmail.mockResolvedValueOnce(user({ id: "u2" }));
    m.createFriendRequest.mockRejectedValueOnce({ code: "OTHER", message: "unknown" });
    expect((await api("/api/friends/requests", { body: { email: "x@y.co" } })).status).toBe(500);
    errorSpy.mockRestore();
  });

it("accepts a friend request and notifies the requester", async () => {
    pgState.pending = { requester_id: "u2" };
    m.respondFriendRequest.mockResolvedValueOnce({ friends: [] });
    const ok = await api("/api/friends/requests/r1/accept", { method: "POST" });
    expect(ok.status).toBe(200);
    expect(broadcast).toHaveBeenCalledWith(
      expect.anything(), "pk-user:u2", { type: "friend-accepted" },
    );

    vi.resetAllMocks();
    m.getUserTokenVersion.mockResolvedValue(0);
    pgState.pending = { requester_id: "user-1" };
    m.respondFriendRequest.mockResolvedValueOnce({ friends: [] });
    await api("/api/friends/requests/r1/accept", { method: "POST" });
    expect(broadcast).not.toHaveBeenCalled();

    m.respondFriendRequest.mockResolvedValueOnce(null);
    expect((await api("/api/friends/requests/r1/accept", { method: "POST" })).status).toBe(404);
  });
  });

describe("pk routes", () => {
it("creates, lists and reads pk matches", async () => {
    expect((await api("/api/pk/matches", { body: {} })).status).toBe(400);

    m.createPkMatch.mockResolvedValueOnce({ id: "m1" });
    const created = await api("/api/pk/matches", { body: { friendId: "u2" } });
    expect(created.status).toBe(201);
    expect(created.json).toEqual({ match: { id: "m1" } });
    expect(broadcast).toHaveBeenCalledWith(expect.anything(), "pk:m1", { type: "changed", matchId: "m1", by: "user-1" });
    expect(broadcast).toHaveBeenCalledWith(expect.anything(), "pk-user:u2", { type: "pk-invited", matchId: "m1" });

    m.createPkMatch.mockResolvedValueOnce(null);
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    expect((await api("/api/pk/matches", { body: { friendId: "u2" } })).status).toBe(500);
    errorSpy.mockRestore();

    m.listPkMatches.mockResolvedValueOnce([{ id: "m1" }]);
    expect((await api("/api/pk/matches")).json).toEqual({ matches: [{ id: "m1" }] });

    m.getPkMatch.mockResolvedValueOnce(null);
    expect((await api("/api/pk/matches/m1")).status).toBe(404);
    m.getPkMatch.mockResolvedValueOnce({ id: "m1" });
    expect((await api("/api/pk/matches/m1")).json).toEqual({ match: { id: "m1" } });
  });

it("deletes a pk match and broadcasts to both users", async () => {
    m.deletePkMatchForUser.mockResolvedValueOnce(null);
    expect((await api("/api/pk/matches/m1", { method: "DELETE" })).status).toBe(404);

    m.deletePkMatchForUser.mockResolvedValueOnce({ otherIds: ["u2"] });
    const ok = await api("/api/pk/matches/m1", { method: "DELETE" });
    expect(ok.json).toEqual({ ok: true });
    expect(broadcast).toHaveBeenCalledWith(expect.anything(), "pk-user:user-1", { type: "pk-removed", matchId: "m1" });
    expect(broadcast).toHaveBeenCalledWith(expect.anything(), "pk-user:u2", { type: "pk-removed", matchId: "m1" });
  });

it("responds to a pk invite, including the deleted path", async () => {
    expect((await api("/api/pk/matches/m1/respond", { body: { accept: "yes" } })).status).toBe(400);

    m.respondPkMatch.mockResolvedValueOnce({ match: null, deleted: true, otherId: "u2" });
    m.getUserById.mockResolvedValueOnce(null);
    const deleted = await api("/api/pk/matches/m1/respond", { body: { accept: false } });
    expect(deleted.json).toEqual({ match: null });
    expect(broadcast).toHaveBeenCalledWith(expect.anything(), "pk:m1", {
      type: "pk-declined", matchId: "m1", by: "user-1", byName: "",
    });
    expect(broadcast).toHaveBeenCalledWith(expect.anything(), "pk-user:u2", {
      type: "pk-declined", matchId: "m1", by: "user-1", byName: "",
    });

    m.respondPkMatch.mockResolvedValueOnce({ match: null, deleted: true, otherId: "u2" });
    m.getUserById.mockResolvedValueOnce(user({ name: "", email: "actor@example.com" }));
    const named = await api("/api/pk/matches/m1/respond", { body: { accept: false } });
    expect(named.json).toEqual({ match: null });
    expect(broadcast).toHaveBeenCalledWith(expect.anything(), "pk:m1", expect.objectContaining({ byName: "actor@example.com" }));

    m.respondPkMatch.mockResolvedValueOnce({ match: { id: "m1" }, deleted: false, otherId: "u2" });
    const accepted = await api("/api/pk/matches/m1/respond", { body: { accept: true } });
    expect(accepted.json).toEqual({ match: { id: "m1" } });

    m.respondPkMatch.mockResolvedValueOnce({ match: null, deleted: false, otherId: "u2" });
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    expect((await api("/api/pk/matches/m1/respond", { body: { accept: true } })).status).toBe(500);
    errorSpy.mockRestore();
  });

it("cancels a pk match, active or deleted", async () => {
    m.cancelPkMatch.mockResolvedValueOnce({ match: null, deleted: true, otherId: "u2" });
    m.getUserById.mockResolvedValueOnce(user({ name: "Actor" }));
    const deleted = await api("/api/pk/matches/m1/cancel", { method: "POST" });
    expect(deleted.json).toEqual({ match: null });
    expect(broadcast).toHaveBeenCalledWith(expect.anything(), "pk:m1", {
      type: "pk-cancelled", matchId: "m1", by: "user-1", byName: "Actor",
    });

    m.cancelPkMatch.mockResolvedValueOnce({ match: { id: "m1" }, deleted: false, otherId: "u2" });
    const active = await api("/api/pk/matches/m1/cancel", { method: "POST" });
    expect(active.json).toEqual({ match: { id: "m1" } });

    m.cancelPkMatch.mockResolvedValueOnce({ match: null, deleted: false, otherId: "u2" });
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    expect((await api("/api/pk/matches/m1/cancel", { method: "POST" })).status).toBe(500);
    errorSpy.mockRestore();
  });
  });

describe("throw, points and realtime ticket routes", () => {
it("creates and lists throws and marks them played", async () => {
    m.createThrow.mockResolvedValueOnce({ toUserId: "u2", fromUserId: "user-1" });
    const res = await api("/api/throws", {
      body: { toUserId: "u2", type: "egg", count: "3", source: "match", matchId: "m1" },
    });
    expect(res.status).toBe(201);
    expect(m.createThrow).toHaveBeenCalledWith("user-1", {
      toUserId: "u2", type: "egg", count: "3", source: "match", matchId: "m1",
    });
    expect(broadcast).toHaveBeenCalledWith(expect.anything(), "throw:u2", {
      type: "throw", throw: { toUserId: "u2", fromUserId: "user-1" },
    });

    m.createThrow.mockResolvedValueOnce({ toUserId: "u2", fromUserId: "user-1" });
    await api("/api/throws", { body: { count: 2, source: 5, matchId: 6 } });
    expect(m.createThrow).toHaveBeenLastCalledWith("user-1", {
      toUserId: undefined, type: undefined, count: 2, source: null, matchId: null,
    });

    m.listThrowInbox.mockResolvedValueOnce([{ id: "t1" }]);
    expect((await api("/api/throws/inbox")).json).toEqual({ throws: [{ id: "t1" }] });

    m.markThrowPlayed.mockResolvedValueOnce(false);
    expect((await api("/api/throws/t1/played", { method: "POST" })).status).toBe(404);
    m.markThrowPlayed.mockResolvedValueOnce(true);
    expect((await api("/api/throws/t1/played", { method: "POST" })).json).toEqual({ ok: true });

    m.createThrow.mockRejectedValueOnce({ code: "INCOMPLETE_SETS", message: "x", incompleteCount: 1, incompleteIds: ["a"] });
    const mapped = await api("/api/throws", { body: {} });
    expect(mapped.status).toBe(400);
    expect(mapped.json).toEqual({ error: "x", code: "INCOMPLETE_SETS", incompleteCount: 1, incompleteIds: ["a"] });
  });
  });

describe("route error propagation and edge branches", () => {
it("covers fallback input, query and broadcast branches", async () => {
    const badLogin = await api("/api/auth/login", {
      token: null, body: { email: 12, password: 34 },
    });
    expect(badLogin.status).toBe(400);

    const arrayBody = await api("/api/auth/profile", { method: "PUT", body: [] });
    expect(arrayBody.status).toBe(400);
    expect(arrayBody.json).toEqual({ error: "Nothing to update" });

    const invalidProfileBodies: Record<string, unknown>[] = [
      { name: 5 },
      { email: 5 },
      { bodyweightUnit: "" },
      { unit: "" },
      { effortScale: "" },
      { timerSound: "" },
      { memeMode: null },
      { theme: null },
      { language: null },
    ];
    for (const body of invalidProfileBodies) {
      const res = await api("/api/auth/profile", { method: "PUT", body });
      expect(res.status).toBe(400);
    }

    m.getUserByFriendCode.mockResolvedValueOnce(null);
    const missingCode = await api("/api/friends/requests", { body: { code: "NOPE" } });
    expect(missingCode.status).toBe(404);

    pgState.pending = { requester_id: "u2" };
    m.respondFriendRequest.mockResolvedValueOnce(null);
    const missingRequest = await api("/api/friends/requests/r1", { method: "DELETE" });
    expect(missingRequest.status).toBe(404);
    pgState.pending = null;

    m.listExercisesPage.mockResolvedValueOnce({ items: [], total: 0 });
    await api("/api/exercises?limit=5&lang=en&lang=zh&sort=alpha&sort=beta");
    expect(m.listExercisesPage).toHaveBeenLastCalledWith("user-1", expect.objectContaining({
      lang: "en", sort: "default",
    }));

    const jsonMedia = await api("/api/media", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: { not: "bytes" },
    });
    expect(jsonMedia.status).toBe(400);

    const noIp = await api("/api/gif-cover", { token: null });
    expect(noIp.status).toBe(400);

    m.cancelPkMatch.mockResolvedValueOnce({ match: null, deleted: true, otherId: "u2" });
    m.getUserById.mockResolvedValueOnce(user({ name: "", email: "" }));
    const cancelled = await api("/api/pk/matches/m1/cancel", { method: "POST" });
    expect(cancelled.json).toEqual({ match: null });
    expect(broadcast).toHaveBeenCalledWith(expect.anything(), "pk:m1", expect.objectContaining({ byName: "" }));
  });
  });
});
