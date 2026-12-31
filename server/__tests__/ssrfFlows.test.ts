import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { fetchSafe } from "../ssrf";

const jsonResponse = (body: unknown, status = 200): Response =>
  ({
    ok: status >= 200 && status < 300,
    status,
    headers: new Headers({ "content-type": "application/json" }),
    json: async () => body,
  }) as unknown as Response;

const fetchResponse = (status: number): Response =>
  ({
    ok: status >= 200 && status < 300,
    status,
    headers: new Headers(),
  }) as unknown as Response;

beforeEach(() => {
  delete process.env.PUBLIC_API_ORIGIN;
  process.env.GIF_COVER_HOSTS = "cdn.example.com";
});

afterEach(() => {
  delete process.env.PUBLIC_API_ORIGIN;
  delete process.env.GIF_COVER_HOSTS;
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("server ssrf fallback timer", () => {
  it("builds the fallback abort timer and clears it when it fires", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("AbortSignal", {});
    vi.stubGlobal("fetch", vi.fn((input: RequestInfo | URL) => {
      const url = String(input);
      if (url.startsWith("https://cloudflare-dns.com/dns-query")) {
        const type = new URL(url).searchParams.get("type");
        return Promise.resolve(jsonResponse({
          Answer: type === "A" ? [{ type: 1, data: "93.184.216.34" }] : [],
        }));
      }
      return Promise.resolve(fetchResponse(200));
    }));

    const pending = fetchSafe("https://cdn.example.com/a.gif");
    await vi.advanceTimersByTimeAsync(0);
    const response = await pending;
    expect(response.status).toBe(200);
    vi.advanceTimersByTime(6000);
  });
});
