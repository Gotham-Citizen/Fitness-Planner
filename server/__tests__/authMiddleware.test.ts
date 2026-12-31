// @vitest-environment node

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const dbMock = vi.hoisted(() => ({ getUserTokenVersion: vi.fn() }));

vi.mock("../db", () => ({ default: dbMock }));
vi.mock("../auth", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../auth")>();
  return { ...actual, verifyToken: vi.fn(actual.verifyToken) };
});

import { createToken, verifyToken } from "../auth";
import { optionalAuth, requireAuth, requireCsrf } from "../authMiddleware";
import { CSRF_COOKIE, SESSION_COOKIE } from "../cookies";

const savedSecret = process.env.JWT_SECRET;

type TestRequest = {
  method: string;
  headers: Record<string, string | undefined>;
  get: (name: string) => string | undefined;
  userId?: string;
  authSource?: string | null;
};

const makeReq = (overrides: Partial<TestRequest> = {}): TestRequest => {
  const headers = overrides.headers ?? {};
  return {
    method: "GET",
    headers,
    get: (name) => headers[name.toLowerCase()],
    ...overrides,
  };
};

const makeRes = () => {
  const res = {
    statusCode: 200,
    body: undefined as unknown,
    status: vi.fn((code: number) => {
      res.statusCode = code;
      return res;
    }),
    json: vi.fn((payload: unknown) => {
      res.body = payload;
      return res;
    }),
  };
  return res;
};

describe("server auth middleware", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.JWT_SECRET = "middleware-test-secret-long-enough";
    dbMock.getUserTokenVersion.mockResolvedValue(0);
  });

  afterEach(() => {
    if (savedSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = savedSecret;
  });

  it("rejects missing, invalid and revoked session tokens", async () => {
    const res = makeRes();
    const next = vi.fn();
    await requireAuth(makeReq() as never, res as never, next);
    expect(res.statusCode).toBe(401);
    expect(next).not.toHaveBeenCalled();

    const invalidRes = makeRes();
    await requireAuth(
      makeReq({ headers: { cookie: `${SESSION_COOKIE}=not-a-token` } }) as never,
      invalidRes as never,
      next,
    );
    expect(invalidRes.statusCode).toBe(401);

    const token = await createToken("user-1", 2);
    dbMock.getUserTokenVersion.mockResolvedValueOnce(1);
    const revokedRes = makeRes();
    await requireAuth(
      makeReq({ headers: { cookie: `${SESSION_COOKIE}=${token}` } }) as never,
      revokedRes as never,
      next,
    );
    expect(revokedRes.statusCode).toBe(401);

    dbMock.getUserTokenVersion.mockResolvedValueOnce(null);
    const missingUserRes = makeRes();
    await requireAuth(
      makeReq({ headers: { cookie: `${SESSION_COOKIE}=${token}` } }) as never,
      missingUserRes as never,
      next,
    );
    expect(missingUserRes.statusCode).toBe(401);
  });

  it("accepts a valid cookie token and a valid bearer token", async () => {
    const token = await createToken("user-1", 0);
    const cookieReq = makeReq({ headers: { cookie: `${SESSION_COOKIE}=${token}` } });
    const next = vi.fn();
    await requireAuth(cookieReq as never, makeRes() as never, next);
    expect(next).toHaveBeenCalledTimes(1);
    expect(cookieReq.userId).toBe("user-1");
    expect(cookieReq.authSource).toBe("cookie");

    const bearerReq = makeReq({ headers: { authorization: `Bearer ${token}` } });
    await requireAuth(bearerReq as never, makeRes() as never, next);
    expect(bearerReq.userId).toBe("user-1");
    expect(bearerReq.authSource).toBe("bearer");

    const optionalReq = makeReq({ headers: { authorization: `Bearer ${token}` } });
    await optionalAuth(optionalReq as never, makeRes() as never, next);
    expect(optionalReq.userId).toBe("user-1");

    const anonymousReq = makeReq();
    await optionalAuth(anonymousReq as never, makeRes() as never, next);
    expect(anonymousReq.userId).toBeUndefined();
  });

  it("lets optionalAuth continue anonymously with invalid or revoked credentials", async () => {
    const next = vi.fn();
    const invalidReq = makeReq({ headers: { authorization: "Bearer not-a-token" } });
    await optionalAuth(invalidReq as never, makeRes() as never, next);
    expect(next).toHaveBeenCalledTimes(1);
    expect(invalidReq.userId).toBeUndefined();

    const token = await createToken("user-2", 3);
    dbMock.getUserTokenVersion.mockResolvedValueOnce(1);
    const revokedReq = makeReq({ headers: { cookie: `${SESSION_COOKIE}=${token}` } });
    await optionalAuth(revokedReq as never, makeRes() as never, next);
    expect(next).toHaveBeenCalledTimes(2);
    expect(revokedReq.userId).toBeUndefined();

    const basicReq = makeReq({ headers: { authorization: "Basic abc" } });
    await optionalAuth(basicReq as never, makeRes() as never, next);
    expect(next).toHaveBeenCalledTimes(3);
    expect(basicReq.userId).toBeUndefined();
  });

  it("rejects a verified token that has no user id", async () => {
    vi.mocked(verifyToken).mockResolvedValueOnce({ userId: "", version: 0 });
    const res = makeRes();
    const next = vi.fn();
    await requireAuth(
      makeReq({ headers: { cookie: `${SESSION_COOKIE}=token-without-subject` } }) as never,
      res as never,
      next,
    );
    expect(res.statusCode).toBe(401);
    expect(next).not.toHaveBeenCalled();
  });

  it("prefers the session cookie over a bearer header", async () => {
    const token = await createToken("user-3", 0);
    const req = makeReq({
      headers: {
        cookie: `${SESSION_COOKIE}=${token}`,
        authorization: "Bearer not-a-token",
      },
    });
    const next = vi.fn();
    await requireAuth(req as never, makeRes() as never, next);
    expect(next).toHaveBeenCalledTimes(1);
    expect(req.userId).toBe("user-3");
    expect(req.authSource).toBe("cookie");
  });

  it("enforces double-submit CSRF checks for unsafe cookie requests", () => {
    const next = vi.fn();
    requireCsrf(makeReq({ method: "GET" }) as never, makeRes() as never, next);
    expect(next).toHaveBeenCalledTimes(1);

    requireCsrf(
      makeReq({ method: "POST", headers: { authorization: "Bearer abc" } }) as never,
      makeRes() as never,
      next,
    );
    expect(next).toHaveBeenCalledTimes(2);

    const missingRes = makeRes();
    requireCsrf(
      makeReq({ method: "POST", headers: { cookie: `${SESSION_COOKIE}=token` } }) as never,
      missingRes as never,
      next,
    );
    expect(missingRes.statusCode).toBe(403);
    expect(missingRes.body).toEqual({ error: "CSRF token missing or invalid" });

    const mismatchRes = makeRes();
    requireCsrf(
      makeReq({
        method: "PUT",
        headers: {
          cookie: `${SESSION_COOKIE}=token; ${CSRF_COOKIE}=abc`,
          "x-csrf-token": "wrong",
        },
      }) as never,
      mismatchRes as never,
      next,
    );
    expect(mismatchRes.statusCode).toBe(403);

    const okRes = makeRes();
    requireCsrf(
      makeReq({
        method: "DELETE",
        headers: {
          cookie: `${SESSION_COOKIE}=token; ${CSRF_COOKIE}=abc`,
          "x-csrf-token": "abc",
        },
      }) as never,
      okRes as never,
      next,
    );
    expect(next).toHaveBeenCalledTimes(3);
    expect(okRes.statusCode).toBe(200);
  });
});
