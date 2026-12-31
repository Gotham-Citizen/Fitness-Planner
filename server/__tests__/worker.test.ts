// @vitest-environment node

import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => {
  const nodeFetch = vi.fn();
  return {
    nodeFetch,
    nodeHandler: { fetch: nodeFetch as unknown },
    consumeRealtimeTicket: vi.fn(),
    resetDemoData: vi.fn(),
    roomFetch: vi.fn(),
    runWithDatabase: vi.fn((_env: unknown, fn: () => unknown) => fn()),
    runMonthlyReports: vi.fn(),
  };
});

vi.mock("cloudflare:node", () => ({
  httpServerHandler: () => state.nodeHandler,
}));

vi.mock("../app", () => ({
  createApp: () => ({ listen: vi.fn() }),
}));

vi.mock("../db", () => ({
  default: {
    consumeRealtimeTicket: state.consumeRealtimeTicket,
    resetDemoData: state.resetDemoData,
  },
}));

vi.mock("../pg", () => ({
  runWithDatabase: state.runWithDatabase,
}));

vi.mock("../reporting", () => ({
  MONTHLY_REPORT_CRON: "0 3 1 * *",
  runMonthlyReports: state.runMonthlyReports,
}));

const { default: worker } = await import("../worker");

const makeUpgrade = (query: string, origin?: string) =>
  new Request(`https://api.example.com/api/realtime?${query}`, {
    headers: {
      Upgrade: "websocket",
      ...(origin ? { Origin: origin } : {}),
    },
  });

const callFetch = (request: Request, env: Record<string, unknown> = {}) =>
  worker.fetch!(request as never, env as never, {} as never);

const callScheduled = (controller: { cron: string; scheduledTime: number }, env: Record<string, unknown>) =>
  worker.scheduled!(controller as never, env as never, {} as never);

describe("server worker entry", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    state.nodeHandler.fetch = state.nodeFetch;
    state.nodeFetch.mockResolvedValue(new Response("ok", { status: 200 }));
    state.consumeRealtimeTicket.mockResolvedValue(true);
    state.resetDemoData.mockResolvedValue({ deletedUsers: 2 });
    state.roomFetch.mockResolvedValue(new Response("room", { status: 200 }));
    state.runMonthlyReports.mockResolvedValue({ sent: 0, failed: 0 });
    state.runWithDatabase.mockImplementation((_env: unknown, fn: () => unknown) => fn());
    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("forwards plain HTTP requests to the node handler", async () => {
    const request = new Request("https://api.example.com/api/health");
    const response = await callFetch(request, { CORS_ORIGIN: "https://app.example.com" });

    expect(response.status).toBe(200);
    expect(state.nodeFetch).toHaveBeenCalledWith(request, { CORS_ORIGIN: "https://app.example.com" }, {});
  });

  it("rejects realtime sockets from unknown origins", async () => {
    const response = await callFetch(
      makeUpgrade("room=pk:abc&ticket=t", "https://evil.example.org"),
      { CORS_ORIGIN: "https://app.example.com" },
    );

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({ error: "Origin not allowed" });
    expect(state.consumeRealtimeTicket).not.toHaveBeenCalled();
  });

  it("rejects invalid room names before consuming a ticket", async () => {
    const response = await callFetch(makeUpgrade("room=bad%20room&ticket=t"));

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({ error: "Invalid room" });
    expect(state.consumeRealtimeTicket).not.toHaveBeenCalled();
  });

  it("rejects an expired realtime ticket", async () => {
    state.consumeRealtimeTicket.mockResolvedValueOnce(false);
    const response = await callFetch(makeUpgrade("room=pk-user:u1&ticket=expired"));

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toEqual({ error: "Invalid or expired realtime ticket" });
    expect(state.consumeRealtimeTicket).toHaveBeenCalledWith("expired", "pk-user:u1");
  });

  it("returns 503 when the realtime binding is missing", async () => {
    const response = await callFetch(makeUpgrade("room=pk:abc&ticket=t"));

    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toEqual({ error: "Realtime unavailable" });
  });

  it("forwards a valid realtime socket to its room", async () => {
    const binding = {
      idFromName: vi.fn((name: string) => `id:${name}`),
      get: vi.fn(() => ({ fetch: state.roomFetch })),
    };
    const request = makeUpgrade("room=throw:room_1&ticket=good");
    const response = await callFetch(request, { PK_REALTIME: binding });

    expect(response.status).toBe(200);
    expect(binding.idFromName).toHaveBeenCalledWith("throw:room_1");
    expect(state.roomFetch).toHaveBeenCalledWith(request);
  });

  it("treats a Sec-WebSocket-Key request as realtime and returns 503 when the binding is partial", async () => {
    // No Upgrade header: the Sec-WebSocket-Key header alone marks the upgrade.
    const keyOnly = new Request("https://api.example.com/api/realtime?room=pk:m1&ticket=good", {
      headers: { "Sec-WebSocket-Key": "abc" },
    });
    const partialBinding = { idFromName: vi.fn((name: string) => name) };
    const response = await callFetch(keyOnly, { PK_REALTIME: partialBinding });

    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toEqual({ error: "Realtime unavailable" });
    expect(state.consumeRealtimeTicket).toHaveBeenCalledWith("good", "pk:m1");
    expect(state.nodeFetch).not.toHaveBeenCalled();
  });

  it("does not treat a Sec-WebSocket-Key header on another path as realtime", async () => {
    const request = new Request("https://api.example.com/api/health", {
      headers: { "Sec-WebSocket-Key": "abc" },
    });
    const response = await callFetch(request);

    expect(response.status).toBe(200);
    expect(state.nodeFetch).toHaveBeenCalledTimes(1);
    expect(state.consumeRealtimeTicket).not.toHaveBeenCalled();
  });

  it("forwards a non-websocket Upgrade on the realtime path to the node handler", async () => {
    const request = new Request("https://api.example.com/api/realtime?room=pk:m1&ticket=t", {
      headers: { Upgrade: "h2c" },
    });
    const response = await callFetch(request);

    expect(response.status).toBe(200);
    expect(state.nodeFetch).toHaveBeenCalledWith(request, {}, {});
    expect(state.consumeRealtimeTicket).not.toHaveBeenCalled();
  });

  it("rejects a realtime request with missing room or ticket query params", async () => {
    const noQuery = makeUpgrade("");
    const badRoom = await callFetch(noQuery);
    expect(badRoom.status).toBe(400);
    await expect(badRoom.json()).resolves.toEqual({ error: "Invalid room" });
    expect(state.consumeRealtimeTicket).not.toHaveBeenCalled();

    state.consumeRealtimeTicket.mockResolvedValueOnce(false);
    const noTicket = await callFetch(makeUpgrade("room=pk:m1"));
    expect(noTicket.status).toBe(401);
    await expect(noTicket.json()).resolves.toEqual({ error: "Invalid or expired realtime ticket" });
    expect(state.consumeRealtimeTicket).toHaveBeenCalledWith("", "pk:m1");
  });

  it("returns 503 when the node HTTP handler exposes no fetch", async () => {
    state.nodeHandler.fetch = undefined;
    vi.resetModules();
    const { default: freshWorker } = await import("../worker");
    const response = await freshWorker.fetch!(
      new Request("https://api.example.com/api/health") as never,
      {} as never,
      {} as never,
    );

    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toEqual({ error: "HTTP handler unavailable" });
    state.nodeHandler.fetch = state.nodeFetch;
    vi.resetModules();
  });

  it("runs the monthly report cron and logs failures without throwing", async () => {
    await callScheduled(
      { cron: "0 3 1 * *", scheduledTime: 1000 },
      { MONTHLY_REPORTS: "on", RESEND_API_KEY: "key", REPORT_FROM_EMAIL: "from@example.com" },
    );
    expect(state.runMonthlyReports).toHaveBeenCalledWith(
      { MONTHLY_REPORTS: "on", RESEND_API_KEY: "key", REPORT_FROM_EMAIL: "from@example.com" },
      1000,
    );

    state.runMonthlyReports.mockRejectedValueOnce(new Error("boom"));
    await expect(
      callScheduled({ cron: "0 3 1 * *", scheduledTime: 2000 }, {}),
    ).resolves.toBeUndefined();
    expect(console.error).toHaveBeenCalled();
    expect(state.resetDemoData).not.toHaveBeenCalled();
  });

  it("runs the monthly report cron even when DEMO_RESET is off", async () => {
    await callScheduled(
      { cron: "0 3 1 * *", scheduledTime: 3000 },
      { DEMO_RESET: "off" },
    );

    expect(state.runMonthlyReports).toHaveBeenCalledWith(
      { MONTHLY_REPORTS: undefined, RESEND_API_KEY: undefined, REPORT_FROM_EMAIL: undefined },
      3000,
    );
    expect(state.resetDemoData).not.toHaveBeenCalled();
  });

  it("skips the weekly demo reset when DEMO_RESET is off", async () => {
    await callScheduled({ cron: "0 3 * * 1", scheduledTime: 1000 }, { DEMO_RESET: "OFF" });

    expect(state.resetDemoData).not.toHaveBeenCalled();
  });

  it("treats a missing cron name and DEMO_RESET as the weekly reset path", async () => {
    await callScheduled(
      { cron: undefined as never, scheduledTime: 1000 },
      {},
    );

    expect(state.resetDemoData).toHaveBeenCalledTimes(1);
    expect(state.runMonthlyReports).not.toHaveBeenCalled();
    expect(console.log).toHaveBeenCalledWith(
      `Demo reset: cleared 2 user(s) at ${new Date(1000).toISOString()}`,
    );
  });

  it("runs the weekly demo reset and swallows errors", async () => {
    await callScheduled({ cron: "0 3 * * 1", scheduledTime: 1000 }, { DEMO_RESET: "on" });

    expect(state.resetDemoData).toHaveBeenCalledTimes(1);
    expect(console.log).toHaveBeenCalledWith(expect.stringContaining("cleared 2 user(s)"));

    state.resetDemoData.mockRejectedValueOnce(new Error("db down"));
    await expect(
      callScheduled({ cron: "0 3 * * 1", scheduledTime: 2000 }, { DEMO_RESET: "on" }),
    ).resolves.toBeUndefined();
    expect(console.error).toHaveBeenCalled();
  });
});
