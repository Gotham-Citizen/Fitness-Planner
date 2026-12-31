// @vitest-environment node

import type { Server } from "node:http";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createApp } from "../app";

const savedCors = process.env.CORS_ORIGIN;
let server: Server;
let baseUrl = "";

describe("server app public routes", () => {
  beforeAll(async () => {
    process.env.CORS_ORIGIN = "https://app.example.com";
    const app = createApp();
    await new Promise<void>((resolve) => {
      server = app.listen(0, "127.0.0.1", () => resolve());
    });
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("server has no port");
    baseUrl = `http://127.0.0.1:${address.port}`;
  });

  afterAll(async () => {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
    if (savedCors === undefined) delete process.env.CORS_ORIGIN;
    else process.env.CORS_ORIGIN = savedCors;
  });

  it("serves health checks with security headers and CORS", async () => {
    const res = await fetch(`${baseUrl}/api/health`, {
      headers: { Origin: "https://app.example.com" },
    });
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ ok: true });
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("x-frame-options")).toBe("DENY");
    expect(res.headers.get("referrer-policy")).toBe("no-referrer");
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(res.headers.get("vary")).toBe("Origin");
    expect(res.headers.get("access-control-allow-origin")).toBe("https://app.example.com");
    expect(res.headers.get("access-control-allow-credentials")).toBe("true");
  });

  it("answers preflight and skips CORS for unknown origins", async () => {
    const preflight = await fetch(`${baseUrl}/api/health`, {
      method: "OPTIONS",
      headers: { Origin: "https://app.example.com" },
    });
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get("access-control-allow-methods")).toBe("GET, POST, PUT, DELETE, OPTIONS");

    const unknown = await fetch(`${baseUrl}/api/health`, {
      headers: { Origin: "https://evil.example.org" },
    });
    expect(unknown.status).toBe(200);
    expect(unknown.headers.get("access-control-allow-origin")).toBeNull();
    expect(unknown.headers.get("access-control-allow-credentials")).toBeNull();
  });

  it("creates and reuses the CSRF cookie", async () => {
    const first = await fetch(`${baseUrl}/api/auth/csrf`);
    expect(first.status).toBe(200);
    const firstBody = (await first.json()) as { csrfToken: string };
    expect(firstBody.csrfToken.length).toBeGreaterThan(10);
    const setCookie = first.headers.get("set-cookie") ?? "";
    expect(setCookie).toContain("fitplan_csrf=");
    expect(setCookie).toContain("HttpOnly");

    const second = await fetch(`${baseUrl}/api/auth/csrf`, {
      headers: { Cookie: `fitplan_csrf=${firstBody.csrfToken}` },
    });
    expect(second.status).toBe(200);
    await expect(second.json()).resolves.toEqual({ csrfToken: firstBody.csrfToken });
    expect(second.headers.get("set-cookie")).toBeNull();
  });

  it("rejects unsafe requests without a CSRF token and unknown routes with 404", async () => {
    const blocked = await fetch(`${baseUrl}/api/auth/logout`, { method: "POST" });
    expect(blocked.status).toBe(403);
    await expect(blocked.json()).resolves.toEqual({ error: "CSRF token missing or invalid" });

    const protectedRes = await fetch(`${baseUrl}/api/auth/me`);
    expect(protectedRes.status).toBe(401);
    await expect(protectedRes.json()).resolves.toEqual({ error: "Authentication required" });

    const missing = await fetch(`${baseUrl}/api/does-not-exist`);
    expect(missing.status).toBe(404);
    await expect(missing.json()).resolves.toEqual({ error: "Not found", path: "/api/does-not-exist" });
  });
});
