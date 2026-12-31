// @vitest-environment node

import { env } from "cloudflare:workers";
import { SignJWT } from "jose";
import { afterEach, beforeEach, describe, expect, it, afterAll, beforeAll, vi } from "vitest";
import { createCsrfToken, createToken, hashPassword, tokensMatch, verifyPassword, verifyToken } from "../auth";
import type { Server } from "node:http";
import db, { normalizeQuestionnaire } from "../db";
import { configuredApiOrigin, validateFetchUrl } from "../ssrf";
import { createApp } from "../app";

const pgState = vi.hoisted(() => ({ pending: null as null | { requester_id: string } }));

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

vi.mock("../realtime", () => ({
  broadcastRoom: vi.fn(),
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

describe("auth (part 1)", () => {
const testEnv = env as unknown as Record<string, string | undefined>;

const savedEnvSecret = testEnv.JWT_SECRET;

const savedProcessSecret = process.env.JWT_SECRET;

const signWith = (payload: Record<string, unknown>, secret: string) =>
  new SignJWT(payload)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("1h")
    .sign(new TextEncoder().encode(secret));

describe("server auth", () => {
  beforeEach(() => {
    testEnv.JWT_SECRET = "auth-test-secret";
    delete process.env.JWT_SECRET;
  });

  afterEach(() => {
    if (savedEnvSecret === undefined) delete testEnv.JWT_SECRET;
    else testEnv.JWT_SECRET = savedEnvSecret;
    if (savedProcessSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = savedProcessSecret;
  });

  it("hashes passwords with a random salt and verifies the original password", async () => {
    const first = await hashPassword("correct horse battery staple");
    const second = await hashPassword("correct horse battery staple");

    expect(first).toMatch(/^pbkdf2:100000:[A-Za-z0-9+/=]+:[A-Za-z0-9+/=]+$/);
    expect(first).not.toBe(second);
    const [scheme, iterations, salt, hash] = first.split(":");
    expect(scheme).toBe("pbkdf2");
    expect(iterations).toBe("100000");
    expect(Buffer.from(salt, "base64")).toHaveLength(16);
    expect(Buffer.from(hash, "base64")).toHaveLength(32);

    await expect(verifyPassword("correct horse battery staple", first)).resolves.toBe(true);
    await expect(verifyPassword("correct horse battery staple", second)).resolves.toBe(true);
    await expect(verifyPassword("wrong password", first)).resolves.toBe(false);
  });

  it("rejects malformed, tampered and unparseable password hashes", async () => {
    const valid = await hashPassword("secret");
    const [scheme, iterations, salt, hash] = valid.split(":");
    const tamperedHash = Buffer.alloc(32).toString("base64");

    for (const malformed of [
      "",
      "not-a-hash",
      `bcrypt:${iterations}:${salt}:${hash}`,
      `pbkdf2:${iterations}:${salt}`,
      `pbkdf2:not-a-number:${salt}:${hash}`,
      `${scheme}:${iterations}:${salt}:${tamperedHash}`,
    ]) {
      await expect(verifyPassword("secret", malformed)).resolves.toBe(false);
    }
  });

  it("creates and verifies tokens with default and explicit versions", async () => {
    const defaultToken = await createToken("user-1");
    const versionedToken = await createToken("user-2", 4);

    expect(defaultToken.split(".")).toHaveLength(3);
    await expect(verifyToken(defaultToken)).resolves.toEqual({ userId: "user-1", version: 0 });
    await expect(verifyToken(versionedToken)).resolves.toEqual({ userId: "user-2", version: 4 });
  });

  it("falls back to the process secret and rejects tokens signed with another secret", async () => {
    delete testEnv.JWT_SECRET;
    process.env.JWT_SECRET = "process-secret";
    const token = await createToken("user-3");
    await expect(verifyToken(token)).resolves.toEqual({ userId: "user-3", version: 0 });

    const foreign = await signWith({ sub: "user-3", ver: 0 }, "other-secret");
    await expect(verifyToken(foreign)).rejects.toThrow();
  });

  it("fails closed when the JWT secret is missing or the subject is absent", async () => {
    delete testEnv.JWT_SECRET;
    delete process.env.JWT_SECRET;

    await expect(createToken("user-4")).rejects.toThrow("JWT_SECRET environment variable is not set");
    await expect(verifyToken("anything")).rejects.toThrow("JWT_SECRET environment variable is not set");

    testEnv.JWT_SECRET = "auth-test-secret";
    const noSubject = await signWith({ ver: 0 }, "auth-test-secret");
    await expect(verifyToken(noSubject)).rejects.toThrow("Invalid token subject");

    const noVersion = await signWith({ sub: "user-5" }, "auth-test-secret");
    await expect(verifyToken(noVersion)).resolves.toEqual({ userId: "user-5", version: 0 });
    await expect(verifyToken("not-a-jwt")).rejects.toThrow();
  });

  it("creates random CSRF tokens and compares tokens in constant time", () => {
    const first = createCsrfToken();
    const second = createCsrfToken();

    expect(first).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);
    expect(first).not.toBe(second);
    expect(tokensMatch(first, first)).toBe(true);
    expect(tokensMatch("same-length-a", "same-length-b")).toBe(false);
    expect(tokensMatch("short", "much-longer")).toBe(false);
    expect(tokensMatch(first, null)).toBe(false);
    expect(tokensMatch(undefined, second)).toBe(false);
    expect(tokensMatch(123, "123")).toBe(false);
  });
});
});

describe("auth (part 2)", () => {
const m = db as unknown as Record<string, ReturnType<typeof vi.fn>>;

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

beforeAll(async () => {
  process.env.JWT_SECRET = "test-secret-at-least-32-characters-long";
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

describe("auth routes", () => {
it("rejects invalid signup bodies with field-specific errors", async () => {
    const cases: Array<[Record<string, unknown>, string]> = [
      [{ email: "bad" }, "Valid email is required"],
      [{ email: "a@b.co", password: "123" }, "Password must be at least 8 characters"],
      [{ email: "a@b.co", password: "secret12", name: "x" }, "Please enter your name (2-30 characters)"],
      [{ email: "a@b.co", password: "secret12", name: "Al", gender: "robot" }, "Gender must be male, female, or other"],
      [{ email: "a@b.co", password: "secret12", name: "Al", bodyweight: 5 }, "bodyweight must be between 20 and 400"],
      [{ email: "a@b.co", password: "secret12", name: "Al", bodyweight: 70, bodyweightUnit: "stone" }, "bodyweightUnit must be kg or lbs"],
      [{ email: "a@b.co", password: "secret12", name: "Al", bodyweight: 70, memeMode: "fish" }, "memeMode must be off, cat, dog, or both"],
      [{ email: "a@b.co", password: "secret12", name: "Al", bodyweight: 70, language: "fr" }, "language must be en, zh, or es"],
      [{ email: "a@b.co", password: "secret12", name: "Al", bodyweight: 70, questionnaire: "bad" }, "bad questionnaire"],
    ];
    for (const [body, error] of cases) {
      const res = await api("/api/auth/signup", { body, token: null });
      expect(res.status).toBe(400);
      expect(res.json).toEqual({ error });
    }
  });

it("rejects profile updates with nothing to change or invalid fields", async () => {
    const nothing = await api("/api/auth/profile", { method: "PUT", body: {} });
    expect(nothing.status).toBe(400);
    expect(nothing.json).toEqual({ error: "Nothing to update" });

    const cases: Array<[Record<string, unknown>, string]> = [
      [{ name: "x" }, "Please enter your name (2-30 characters)"],
      [{ email: "bad" }, "Valid email is required"],
      [{ gender: "robot" }, "Gender must be male, female, other, or empty to clear"],
      [{ bodyweight: -1 }, "bodyweight must be a positive number"],
      [{ bodyweightUnit: "stone" }, "bodyweightUnit must be kg or lbs"],
      [{ unit: "stone" }, "unit must be kg or lbs"],
      [{ effortScale: "max" }, "effortScale must be rir, rpe, or off"],
      [{ timerSound: "horn" }, "timerSound must be off, beep, chime, or bell"],
      [{ memeMode: "fish" }, "memeMode must be off, cat, dog, or both"],
      [{ theme: "neon" }, "theme must be one of"],
      [{ language: "fr" }, "language must be en, zh, or es"],
      [{ plan: [] }, "plan must be an object"],
      [{ plan: { daysPerWeek: 0 } }, "daysPerWeek must be an integer from 1 to 7"],
      [{ plan: { daysPerWeek: 3 } }, "goal, experience and equipment are required"],
      [{ plan: { daysPerWeek: 3, goal: "run", experience: "beginner", equipment: "none" } }, "goal must be one of"],
      [{ plan: { daysPerWeek: 3, goal: "strength", experience: "pro", equipment: "none" } }, "experience must be one of"],
      [{ plan: { daysPerWeek: 3, goal: "strength", experience: "beginner", equipment: "none", sessionMinutes: -5 } }, "sessionMinutes must be a positive number"],
    ];
    for (const [body, error] of cases) {
      const res = await api("/api/auth/profile", { method: "PUT", body });
      expect(res.status).toBe(400);
      expect((res.json as { error: string }).error).toContain(error);
    }
  });
  });
});
