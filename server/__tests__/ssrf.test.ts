import { env } from "cloudflare:workers";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  assertPublicDestination,
  configuredApiOrigin,
  fetchSafe,
  validateFetchUrl,
} from "../ssrf";

const testEnv = env as unknown as Record<string, string | undefined>;
const savedEnv = {
  PUBLIC_API_ORIGIN: testEnv.PUBLIC_API_ORIGIN,
  GIF_COVER_HOSTS: testEnv.GIF_COVER_HOSTS,
};
const savedProcessEnv = {
  PUBLIC_API_ORIGIN: process.env.PUBLIC_API_ORIGIN,
  GIF_COVER_HOSTS: process.env.GIF_COVER_HOSTS,
};

const jsonResponse = (body: unknown, status = 200): Response =>
  ({
    ok: status >= 200 && status < 300,
    status,
    headers: new Headers({ "content-type": "application/json" }),
    json: async () => body,
  }) as unknown as Response;

const fetchResponse = (status: number, headers: Record<string, string> = {}): Response =>
  ({
    ok: status >= 200 && status < 300,
    status,
    headers: new Headers(headers),
  }) as unknown as Response;

const stubFetch = (handler: (url: string, init?: RequestInit) => Response | Promise<Response>) => {
  const mock = vi.fn((input: RequestInfo | URL, init?: RequestInit) =>
    handler(String(input), init),
  );
  vi.stubGlobal("fetch", mock);
  return mock;
};

const dnsFetch = (
  answers: { A?: string[]; AAAA?: string[] },
  target: (url: string, init?: RequestInit) => Response | Promise<Response> = () =>
    fetchResponse(200),
) =>
  stubFetch((url, init) => {
    if (!url.startsWith("https://cloudflare-dns.com/dns-query")) return target(url, init);
    const type = new URL(url).searchParams.get("type");
    const records = type === "A" ? answers.A ?? [] : answers.AAAA ?? [];
    return jsonResponse({
      Answer: records.map((data) => ({ type: type === "A" ? 1 : 28, data })),
    });
  });

describe("server ssrf", () => {
  beforeEach(() => {
    delete testEnv.PUBLIC_API_ORIGIN;
    delete testEnv.GIF_COVER_HOSTS;
    delete process.env.PUBLIC_API_ORIGIN;
    delete process.env.GIF_COVER_HOSTS;
  });

  afterEach(() => {
    if (savedEnv.PUBLIC_API_ORIGIN === undefined) delete testEnv.PUBLIC_API_ORIGIN;
    else testEnv.PUBLIC_API_ORIGIN = savedEnv.PUBLIC_API_ORIGIN;
    if (savedEnv.GIF_COVER_HOSTS === undefined) delete testEnv.GIF_COVER_HOSTS;
    else testEnv.GIF_COVER_HOSTS = savedEnv.GIF_COVER_HOSTS;
    if (savedProcessEnv.PUBLIC_API_ORIGIN === undefined) delete process.env.PUBLIC_API_ORIGIN;
    else process.env.PUBLIC_API_ORIGIN = savedProcessEnv.PUBLIC_API_ORIGIN;
    if (savedProcessEnv.GIF_COVER_HOSTS === undefined) delete process.env.GIF_COVER_HOSTS;
    else process.env.GIF_COVER_HOSTS = savedProcessEnv.GIF_COVER_HOSTS;
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("reads the configured API origin from env, then process env, and rejects bad values", () => {
    expect(configuredApiOrigin()).toBeNull();

    process.env.PUBLIC_API_ORIGIN = " https://api.example.com/ ";
    expect(configuredApiOrigin()?.href).toBe("https://api.example.com/");

    testEnv.PUBLIC_API_ORIGIN = "http://localhost:8787";
    process.env.PUBLIC_API_ORIGIN = "https://ignored.example.com";
    expect(configuredApiOrigin()?.href).toBe("http://localhost:8787/");

    process.env.PUBLIC_API_ORIGIN = "ftp://api.example.com";
    delete testEnv.PUBLIC_API_ORIGIN;
    expect(configuredApiOrigin()).toBeNull();

    process.env.PUBLIC_API_ORIGIN = "not a url";
    expect(configuredApiOrigin()).toBeNull();
  });

  it("allows only allowlisted public hosts and blocks credentials, protocols and local names", () => {
    expect(() => validateFetchUrl("https://cdn.example.com/a")).toThrow("host is not allowed");
    process.env.GIF_COVER_HOSTS = "cdn.example.com, media.example.org, bad.local, foo.localhost, ,";
    process.env.PUBLIC_API_ORIGIN = "http://localhost:8787";

    expect(validateFetchUrl("https://cdn.example.com/a?b=1").href).toBe(
      "https://cdn.example.com/a?b=1",
    );
    expect(validateFetchUrl("https://media.example.org/x").hostname).toBe("media.example.org");
    expect(() => validateFetchUrl("ftp://cdn.example.com/a")).toThrow("unsupported protocol");
    expect(() => validateFetchUrl("file:///etc/passwd")).toThrow("unsupported protocol");
    expect(() => validateFetchUrl("https://user:pass@cdn.example.com/a")).toThrow(
      "credentials are not allowed",
    );
    expect(() => validateFetchUrl("https://not-allowed.example.com/a")).toThrow(
      "host is not allowed",
    );
    expect(() => validateFetchUrl("http://bad.local/a")).toThrow("host is not allowed");
    expect(() => validateFetchUrl("http://foo.localhost/a")).toThrow("host is not allowed");
    expect(validateFetchUrl("http://localhost:8787/api/health").port).toBe("8787");
    expect(() => validateFetchUrl("http://localhost:9999/api/health")).toThrow(
      "host is not allowed",
    );
  });

  it("blocks private IP literals unless they match the configured local origin", () => {
    const privateHosts = [
      "0.0.0.0",
      "10.0.0.1",
      "127.0.0.1",
      "100.64.0.1",
      "169.254.1.1",
      "172.16.0.1",
      "192.0.0.1",
      "192.0.2.1",
      "192.168.1.1",
      "198.18.0.1",
      "198.51.100.1",
      "203.0.113.1",
      "224.0.0.1",
      "255.255.255.255",
    ];
    const ipv6Private = [
      "[::]",
      "[::1]",
      "[fc00::1]",
      "[fd00::1]",
      "[fe80::1]",
      "[ff02::1]",
      "[2001:db8::1]",
      "[::ffff:7f00:1]",
    ];
    const publicHosts = ["8.8.8.8", "1.1.1.1", "172.32.0.1", "100.63.0.1", "100.128.0.1", "[2606:4700::1]"];
    process.env.GIF_COVER_HOSTS = [...privateHosts, ...ipv6Private, ...publicHosts].join(",");

    for (const host of [...privateHosts, ...ipv6Private]) {
      expect(() => validateFetchUrl(`http://${host}/x`), host).toThrow("ip is not allowed");
    }

    for (const host of publicHosts) {
      expect(validateFetchUrl(`http://${host}/x`).hostname).toBe(host);
    }

    process.env.PUBLIC_API_ORIGIN = "http://127.0.0.1:8787";
    expect(validateFetchUrl("http://127.0.0.1:8787/api").port).toBe("8787");
    expect(() => validateFetchUrl("http://127.0.0.1:9999/api")).toThrow("ip is not allowed");
  });

  it("allows configured local destinations without DNS and rejects unconfigured local names", async () => {
    const fetchMock = stubFetch(() => {
      throw new Error("should not fetch");
    });

    await expect(assertPublicDestination(new URL("http://8.8.8.8/x"))).resolves.toBeUndefined();
    expect(fetchMock).not.toHaveBeenCalled();
    await expect(assertPublicDestination(new URL("http://127.0.0.1/x"))).rejects.toThrow(
      "ip is not allowed",
    );
    await expect(assertPublicDestination(new URL("http://localhost:8787/x"))).rejects.toThrow(
      "host is not allowed",
    );

    process.env.PUBLIC_API_ORIGIN = "http://localhost:8787";
    await expect(
      assertPublicDestination(new URL("http://localhost:8787/x")),
    ).resolves.toBeUndefined();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("resolves DNS over DoH and rejects private or mixed answers", async () => {
    const publicMock = dnsFetch({ A: ["93.184.216.34"], AAAA: [] });
    await expect(
      assertPublicDestination(new URL("https://cdn.example.com/gif")),
    ).resolves.toBeUndefined();
    expect(publicMock).toHaveBeenCalledTimes(2);
    const firstUrl = new URL(String(publicMock.mock.calls[0][0]));
    expect(firstUrl.origin + firstUrl.pathname).toBe("https://cloudflare-dns.com/dns-query");
    expect(firstUrl.searchParams.get("name")).toBe("cdn.example.com");
    expect(firstUrl.searchParams.get("type")).toBe("A");
    expect(publicMock.mock.calls[0][1]?.headers).toEqual({ Accept: "application/dns-json" });

    dnsFetch({ A: ["93.184.216.34", "10.0.0.5"], AAAA: [] });
    await expect(
      assertPublicDestination(new URL("https://cdn.example.com/gif")),
    ).rejects.toThrow("private address is not allowed");

    dnsFetch({ A: [], AAAA: ["fd00::1"] });
    await expect(
      assertPublicDestination(new URL("https://cdn.example.com/gif")),
    ).rejects.toThrow("private address is not allowed");

    // A private IPv4 address wrapped in an IPv4-mapped IPv6 answer.
    dnsFetch({ A: ["93.184.216.34"], AAAA: ["::ffff:10.0.0.1"] });
    await expect(
      assertPublicDestination(new URL("https://cdn.example.com/gif")),
    ).rejects.toThrow("private address is not allowed");

    // A public IPv4 address in the same mapped form still passes.
    dnsFetch({ A: ["93.184.216.34"], AAAA: ["::ffff:8.8.8.8"] });
    await expect(
      assertPublicDestination(new URL("https://cdn.example.com/gif")),
    ).resolves.toBeUndefined();

    // An octet above 255 is not a valid public IPv4 answer.
    dnsFetch({ A: ["999.1.1.1"], AAAA: [] });
    await expect(
      assertPublicDestination(new URL("https://cdn.example.com/gif")),
    ).rejects.toThrow("private address is not allowed");
  });

  it("rejects a DNS answer with an octet above 255", async () => {
    dnsFetch({ A: ["256.0.0.1"], AAAA: [] });
    await expect(
      assertPublicDestination(new URL("https://cdn.example.com/gif")),
    ).rejects.toThrow("private address is not allowed");
  });

  it("rejects a DoH response with no Answer field", async () => {
    stubFetch(() => jsonResponse({ Status: 0 }));
    await expect(
      assertPublicDestination(new URL("https://cdn.example.com/gif")),
    ).rejects.toThrow("no dns answers");
  });

  it("reads GIF_COVER_HOSTS from env, then falls back to process env", () => {
    process.env.GIF_COVER_HOSTS = "fallback.example.com";
    expect(validateFetchUrl("https://fallback.example.com/x").hostname).toBe(
      "fallback.example.com",
    );

    testEnv.GIF_COVER_HOSTS = "worker.example.com";
    expect(validateFetchUrl("https://worker.example.com/x").hostname).toBe("worker.example.com");
    expect(() => validateFetchUrl("https://fallback.example.com/x")).toThrow(
      "host is not allowed",
    );
  });

  it("rejects missing, malformed and failed DNS answers", async () => {
    stubFetch((url) => {
      const type = new URL(url).searchParams.get("type");
      if (type === "A") return jsonResponse({ Answer: [{ type: 5, data: "alias.example.com" }] });
      return jsonResponse({ Answer: [] });
    });
    await expect(
      assertPublicDestination(new URL("https://cdn.example.com/gif")),
    ).rejects.toThrow("no dns answers");

    // A null body has no Answer field at all.
    stubFetch(() => jsonResponse(null));
    await expect(
      assertPublicDestination(new URL("https://cdn.example.com/gif")),
    ).rejects.toThrow("no dns answers");

    stubFetch(() => jsonResponse({}, 500));
    await expect(
      assertPublicDestination(new URL("https://cdn.example.com/gif")),
    ).rejects.toThrow("dns lookup failed (A)");
  });

  it("allows private DNS answers for the configured API origin", async () => {
    process.env.PUBLIC_API_ORIGIN = "https://api.example.com";
    dnsFetch({ A: ["10.0.0.5"], AAAA: [] });
    await expect(
      assertPublicDestination(new URL("https://api.example.com/api")),
    ).resolves.toBeUndefined();
  });

  it("fetches a safe URL with manual redirects and verifies each redirect hop", async () => {
    process.env.GIF_COVER_HOSTS = "cdn.example.com, evil.example.org";
    const targetCalls: string[] = [];
    const fetchMock = dnsFetch(
      { A: ["93.184.216.34"], AAAA: [] },
      (url, init) => {
        targetCalls.push(url);
        if (url === "https://cdn.example.com/start") {
          return fetchResponse(302, { location: "/next" });
        }
        if (url === "https://cdn.example.com/next") {
          return fetchResponse(301, { location: "https://cdn.example.com/final" });
        }
        expect(init?.redirect).toBe("manual");
        expect(init?.headers).toEqual({ "User-Agent": "FitnessApp/1.0 (+gif-cover)" });
        expect(init?.cf).toEqual({ cacheTtl: 86400, cacheEverything: true });
        return fetchResponse(200);
      },
    );

    const response = await fetchSafe("https://cdn.example.com/start");
    expect(response.status).toBe(200);
    expect(targetCalls).toEqual([
      "https://cdn.example.com/start",
      "https://cdn.example.com/next",
      "https://cdn.example.com/final",
    ]);
    expect(fetchMock).toHaveBeenCalledTimes(9);
  });

  it("fails closed on redirects without a location, to blocked hosts, and on loops", async () => {
    process.env.GIF_COVER_HOSTS = "cdn.example.com, 10.0.0.1";

    dnsFetch({ A: ["93.184.216.34"], AAAA: [] }, () => fetchResponse(302));
    await expect(fetchSafe("https://cdn.example.com/x")).rejects.toThrow(
      "redirect without location",
    );

    const blockedTarget = vi.fn(() => fetchResponse(200));
    const blockedMock = dnsFetch({ A: ["93.184.216.34"], AAAA: [] }, (url) => {
      if (url === "https://cdn.example.com/x") {
        return fetchResponse(302, { location: "https://evil.example.org/secret" });
      }
      blockedTarget();
      return fetchResponse(200);
    });
    await expect(fetchSafe("https://cdn.example.com/x")).rejects.toThrow("host is not allowed");
    expect(blockedTarget).not.toHaveBeenCalled();
    expect(blockedMock.mock.calls.length).toBeGreaterThan(0);

    dnsFetch({ A: ["93.184.216.34"], AAAA: [] }, () =>
      fetchResponse(302, { location: "http://10.0.0.1/x" }),
    );
    await expect(fetchSafe("https://cdn.example.com/x")).rejects.toThrow("ip is not allowed");

    dnsFetch({ A: ["93.184.216.34"], AAAA: [] }, () =>
      fetchResponse(302, { location: "https://cdn.example.com/loop" }),
    );
    await expect(fetchSafe("https://cdn.example.com/x")).rejects.toThrow("too many redirects");
  });

  it("falls back to an AbortController signal when AbortSignal.timeout is missing", async () => {
    process.env.GIF_COVER_HOSTS = "cdn.example.com";
    dnsFetch({ A: ["93.184.216.34"], AAAA: [] });
    const original = AbortSignal.timeout;
    (AbortSignal as unknown as { timeout?: unknown }).timeout = undefined;
    try {
      await expect(fetchSafe("https://cdn.example.com/a.gif")).resolves.toBeDefined();
    } finally {
      (AbortSignal as unknown as { timeout?: unknown }).timeout = original;
    }
  });

  it("validates the initial URL before any fetch", async () => {
    const fetchMock = stubFetch(() => fetchResponse(200));
    await expect(fetchSafe("ftp://cdn.example.com/x")).rejects.toThrow("unsupported protocol");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
