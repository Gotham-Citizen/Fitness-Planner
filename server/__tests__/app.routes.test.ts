// @vitest-environment node

import { request as httpRequest, type Server } from "node:http";
import { connect } from "node:net";

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi, type Mock } from "vitest";

import { createApp } from "../app";
import { createToken, hashPassword } from "../auth";
import db from "../db";
import { broadcastRoom } from "../realtime";
import { configuredApiOrigin, fetchSafe, validateFetchUrl } from "../ssrf";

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

const friendState = vi.hoisted(() => ({ pending: null as null | { requester_id: string } }));

vi.mock("../pg", () => ({
  getDatabase: () => ({
    prepare: () => ({
      bind: () => ({ first: async () => friendState.pending }),
    }),
  }),
}));

vi.mock("../realtime", () => ({
  broadcastRoom: vi.fn(),
}));

vi.mock("../ssrf", () => ({
  configuredApiOrigin: vi.fn(() => new URL("https://api.example.com")),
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

const mockDb = db as unknown as Record<string, Mock>;
const GIF_BYTES = Buffer.from("GIF89a" + "0".repeat(20));
const savedSecret = process.env.JWT_SECRET;
const USER_ID = "user-1";
let server: Server;
let baseUrl = "";
let bearer = "";

const call = (
  method: string,
  path: string,
  body?: unknown,
  headers: Record<string, string> = {},
) =>
  fetch(`${baseUrl}${path}`, {
    method,
    headers: { "content-type": "application/json", ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

// Bearer tokens skip the cookie CSRF check, so authed calls need no CSRF header.
const authed = () => ({ Authorization: `Bearer ${bearer}` });

// Signup and login are unsafe requests without a bearer, so they need a CSRF
// cookie and a matching header.
const withCsrf = async () => {
  const res = await fetch(`${baseUrl}/api/auth/csrf`);
  const { csrfToken } = (await res.json()) as { csrfToken: string };
  return { Cookie: `fitplan_csrf=${csrfToken}`, "x-csrf-token": csrfToken };
};

const userRow = async (overrides: Record<string, unknown> = {}) => ({
  id: USER_ID,
  email: "a@example.com",
  name: "Alex",
  passwordHash: await hashPassword("secret12"),
  createdAt: "2026-01-01T00:00:00.000Z",
  friendCode: "ABC123",
  ...overrides,
});

describe("server app routes: auth and account", () => {
  beforeAll(async () => {
    process.env.JWT_SECRET = "routes-test-secret-at-least-32-characters";
    bearer = await createToken(USER_ID, 0);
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
    if (savedSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = savedSecret;
  });

  beforeEach(() => {
    vi.clearAllMocks();
    mockDb.getUserTokenVersion.mockResolvedValue(0);
  });

  describe("signup", () => {
    const valid = {
      email: " New@Example.com ",
      password: "secret12",
      name: "Sam",
      bodyweight: 80,
    };

    it("rejects an invalid email", async () => {
      const res = await call("POST", "/api/auth/signup", { ...valid, email: "nope" }, await withCsrf());
      expect(res.status).toBe(400);
      await expect(res.json()).resolves.toEqual({ error: "Valid email is required" });
    });

    it("rejects a short password", async () => {
      const res = await call("POST", "/api/auth/signup", { ...valid, password: "short" }, await withCsrf());
      expect(res.status).toBe(400);
      await expect(res.json()).resolves.toEqual({ error: "Password must be at least 8 characters" });
    });

    it("rejects a short name", async () => {
      const res = await call("POST", "/api/auth/signup", { ...valid, name: "S" }, await withCsrf());
      expect(res.status).toBe(400);
      await expect(res.json()).resolves.toEqual({ error: "Please enter your name (2-30 characters)" });
    });

    it("rejects an unknown gender", async () => {
      const res = await call("POST", "/api/auth/signup", { ...valid, gender: "robot" }, await withCsrf());
      expect(res.status).toBe(400);
      await expect(res.json()).resolves.toEqual({ error: "Gender must be male, female, or other" });
    });

    it("rejects a bodyweight outside 20-400", async () => {
      const res = await call("POST", "/api/auth/signup", { ...valid, bodyweight: 5 }, await withCsrf());
      expect(res.status).toBe(400);
      await expect(res.json()).resolves.toEqual({ error: "bodyweight must be between 20 and 400" });
    });

    it("rejects an unknown bodyweight unit", async () => {
      const res = await call("POST", "/api/auth/signup", { ...valid, bodyweightUnit: "stone" }, await withCsrf());
      expect(res.status).toBe(400);
      await expect(res.json()).resolves.toEqual({ error: "bodyweightUnit must be kg or lbs" });
    });

    it("rejects an unknown meme mode", async () => {
      const res = await call("POST", "/api/auth/signup", { ...valid, memeMode: "bird" }, await withCsrf());
      expect(res.status).toBe(400);
      await expect(res.json()).resolves.toEqual({ error: "memeMode must be off, cat, dog, or both" });
    });

    it("rejects an unknown language", async () => {
      const res = await call("POST", "/api/auth/signup", { ...valid, language: "fr" }, await withCsrf());
      expect(res.status).toBe(400);
      await expect(res.json()).resolves.toEqual({ error: "language must be en, zh, or es" });
    });

    it("returns the questionnaire validation message", async () => {
      const res = await call("POST", "/api/auth/signup", { ...valid, questionnaire: "bad" }, await withCsrf());
      expect(res.status).toBe(400);
      await expect(res.json()).resolves.toEqual({ error: "bad questionnaire" });
    });

    it("returns 409 when the email is already registered", async () => {
      mockDb.getUserByEmail.mockResolvedValueOnce(await userRow());
      const res = await call("POST", "/api/auth/signup", valid, await withCsrf());
      expect(res.status).toBe(409);
      await expect(res.json()).resolves.toEqual({ error: "Email already registered" });
    });

    it("creates the account and sets session cookies", async () => {
      mockDb.getUserByEmail.mockResolvedValueOnce(null);
      mockDb.createUser.mockResolvedValueOnce(
        await userRow({ email: "new@example.com", name: "Sam" }),
      );
      const res = await call(
        "POST",
        "/api/auth/signup",
        { ...valid, gender: "Female", language: "ES", memeMode: "cat", questionnaire: { goal: "x" } },
        await withCsrf(),
      );
      expect(res.status).toBe(201);
      const body = (await res.json()) as { user: { id: string }; csrfToken: string };
      expect(body.user.id).toBe(USER_ID);
      expect(body.csrfToken.length).toBeGreaterThan(10);
      expect(res.headers.get("set-cookie")).toContain("fitplan_session=");
      expect(mockDb.getUserByEmail).toHaveBeenCalledWith("new@example.com");
      const args = mockDb.createUser.mock.calls[0];
      expect(args[0]).toBe("new@example.com");
      expect(args[2]).toBe("female");
      expect(args[4]).toBe("es");
      expect(args[5]).toEqual({ answers: { goal: "x" } });
      expect(args[6]).toBe(80);
      expect(args[7]).toBe("kg");
      expect(args[8]).toBe("cat");
    });
  });

  describe("login", () => {
    it("rejects a missing email or password", async () => {
      const res = await call("POST", "/api/auth/login", { email: "a@example.com" }, await withCsrf());
      expect(res.status).toBe(400);
      await expect(res.json()).resolves.toEqual({ error: "Email and password are required" });
    });

    it("rejects an unknown account", async () => {
      mockDb.getUserByEmail.mockResolvedValueOnce(null);
      const res = await call("POST", "/api/auth/login", { email: "a@example.com", password: "secret12" }, await withCsrf());
      expect(res.status).toBe(401);
      await expect(res.json()).resolves.toEqual({ error: "Invalid email or password" });
    });

    it("rejects a wrong password", async () => {
      mockDb.getUserByEmail.mockResolvedValueOnce(await userRow());
      const res = await call("POST", "/api/auth/login", { email: "a@example.com", password: "wrong-pass" }, await withCsrf());
      expect(res.status).toBe(401);
      await expect(res.json()).resolves.toEqual({ error: "Invalid email or password" });
    });

    it("logs in and returns a safe user with defaults", async () => {
      mockDb.getUserByEmail.mockResolvedValueOnce(await userRow());
      mockDb.getUserTokenVersion.mockResolvedValueOnce(null);
      const res = await call("POST", "/api/auth/login", { email: " A@Example.com ", password: "secret12" }, await withCsrf());
      expect(res.status).toBe(200);
      const body = (await res.json()) as { user: Record<string, unknown>; csrfToken: string };
      expect(body.user).toMatchObject({
        id: USER_ID,
        email: "a@example.com",
        bodyweightUnit: "kg",
        unit: "kg",
        effortScale: "rir",
        timerSound: "beep",
        memeMode: "off",
        theme: "dark",
        language: "en",
        friendCode: "ABC123",
      });
      expect(body.user).not.toHaveProperty("passwordHash");
      expect(body.csrfToken.length).toBeGreaterThan(10);
      expect(res.headers.get("set-cookie")).toContain("fitplan_session=");
      expect(mockDb.ensureFriendCode).not.toHaveBeenCalled();
    });

    it("backfills a missing friend code", async () => {
      mockDb.getUserByEmail.mockResolvedValueOnce(await userRow({ friendCode: undefined }));
      mockDb.ensureFriendCode.mockResolvedValueOnce("NEW999");
      const res = await call("POST", "/api/auth/login", { email: "a@example.com", password: "secret12" }, await withCsrf());
      expect(res.status).toBe(200);
      const body = (await res.json()) as { user: { friendCode: string } };
      expect(body.user.friendCode).toBe("NEW999");
      expect(mockDb.ensureFriendCode).toHaveBeenCalledWith(USER_ID);
    });
  });

  describe("logout", () => {
    it("revokes tokens and clears session cookies", async () => {
      mockDb.revokeUserTokens.mockResolvedValueOnce(undefined);
      const res = await call("POST", "/api/auth/logout", undefined, authed());
      expect(res.status).toBe(200);
      await expect(res.json()).resolves.toEqual({ ok: true });
      expect(mockDb.revokeUserTokens).toHaveBeenCalledWith(USER_ID);
      expect(res.headers.get("set-cookie")).toContain("fitplan_session=");
    });
  });

  describe("me", () => {
    it("returns 404 when the user no longer exists", async () => {
      mockDb.getUserById.mockResolvedValueOnce(null);
      const res = await call("GET", "/api/auth/me", undefined, authed());
      expect(res.status).toBe(404);
      await expect(res.json()).resolves.toEqual({ error: "User not found" });
      expect(mockDb.ensureFriendCode).toHaveBeenCalledWith(USER_ID);
    });

    it("returns the current user", async () => {
      mockDb.getUserById.mockResolvedValueOnce({ id: USER_ID, email: "a@example.com" });
      const res = await call("GET", "/api/auth/me", undefined, authed());
      expect(res.status).toBe(200);
      await expect(res.json()).resolves.toEqual({ user: { id: USER_ID, email: "a@example.com" } });
    });

    it("rejects a token whose version is revoked", async () => {
      mockDb.getUserTokenVersion.mockResolvedValueOnce(5);
      const res = await call("GET", "/api/auth/me", undefined, authed());
      expect(res.status).toBe(401);
    });
  });

  describe("profile update", () => {
    const put = (body: unknown) => call("PUT", "/api/auth/profile", body, authed());

    it("rejects an empty update", async () => {
      const res = await put({});
      expect(res.status).toBe(400);
      await expect(res.json()).resolves.toEqual({ error: "Nothing to update" });
    });

    it("rejects an invalid name", async () => {
      const res = await put({ name: " A " });
      expect(res.status).toBe(400);
      await expect(res.json()).resolves.toEqual({ error: "Please enter your name (2-30 characters)" });
    });

    it("rejects an invalid email", async () => {
      const res = await put({ email: "bad" });
      expect(res.status).toBe(400);
      await expect(res.json()).resolves.toEqual({ error: "Valid email is required" });
    });

    it("rejects an invalid gender", async () => {
      const res = await put({ gender: "robot" });
      expect(res.status).toBe(400);
      await expect(res.json()).resolves.toEqual({ error: "Gender must be male, female, other, or empty to clear" });
    });

    it("rejects a non-positive bodyweight", async () => {
      const res = await put({ bodyweight: -3 });
      expect(res.status).toBe(400);
      await expect(res.json()).resolves.toEqual({ error: "bodyweight must be a positive number" });
    });

    it("rejects an invalid bodyweight unit", async () => {
      const res = await put({ bodyweightUnit: "stone" });
      expect(res.status).toBe(400);
      await expect(res.json()).resolves.toEqual({ error: "bodyweightUnit must be kg or lbs" });
    });

    it("rejects an invalid unit", async () => {
      const res = await put({ unit: "oz" });
      expect(res.status).toBe(400);
      await expect(res.json()).resolves.toEqual({ error: "unit must be kg or lbs" });
    });

    it("rejects an invalid effort scale", async () => {
      const res = await put({ effortScale: "fun" });
      expect(res.status).toBe(400);
      await expect(res.json()).resolves.toEqual({ error: "effortScale must be rir, rpe, or off" });
    });

    it("rejects an invalid timer sound", async () => {
      const res = await put({ timerSound: "horn" });
      expect(res.status).toBe(400);
      await expect(res.json()).resolves.toEqual({ error: "timerSound must be off, beep, chime, or bell" });
    });

    it("rejects an invalid meme mode", async () => {
      const res = await put({ memeMode: "bird" });
      expect(res.status).toBe(400);
      await expect(res.json()).resolves.toEqual({ error: "memeMode must be off, cat, dog, or both" });
    });

    it("rejects an invalid theme", async () => {
      const res = await put({ theme: "neon" });
      expect(res.status).toBe(400);
      const body = (await res.json()) as { error: string };
      expect(body.error).toMatch(/^theme must be one of: /);
    });

    it("rejects an invalid language", async () => {
      const res = await put({ language: "fr" });
      expect(res.status).toBe(400);
      await expect(res.json()).resolves.toEqual({ error: "language must be en, zh, or es" });
    });

    it("rejects a plan that is not an object", async () => {
      const res = await put({ plan: "lift" });
      expect(res.status).toBe(400);
      await expect(res.json()).resolves.toEqual({ error: "plan must be an object" });
    });

    it("rejects a plan with days outside 1-7", async () => {
      const res = await put({ plan: { daysPerWeek: 9, goal: "x", experience: "y", equipment: "z" } });
      expect(res.status).toBe(400);
      await expect(res.json()).resolves.toEqual({ error: "daysPerWeek must be an integer from 1 to 7" });
    });

    it("rejects a plan missing required fields", async () => {
      const res = await put({ plan: { daysPerWeek: 3 } });
      expect(res.status).toBe(400);
      await expect(res.json()).resolves.toEqual({ error: "goal, experience and equipment are required" });
    });

    it("rejects an unknown plan goal", async () => {
      const res = await put({ plan: { daysPerWeek: 3, goal: "fly", experience: "beginner", equipment: "gym" } });
      expect(res.status).toBe(400);
      const body = (await res.json()) as { error: string };
      expect(body.error).toMatch(/^goal must be one of: /);
    });

    it("rejects an unknown plan experience", async () => {
      const res = await put({ plan: { daysPerWeek: 3, goal: "strength", experience: "god", equipment: "gym" } });
      expect(res.status).toBe(400);
      const body = (await res.json()) as { error: string };
      expect(body.error).toMatch(/^experience must be one of: /);
    });

    it("rejects invalid session minutes", async () => {
      const res = await put({
        plan: { daysPerWeek: 3, goal: "strength", experience: "beginner", equipment: "gym", sessionMinutes: -5 },
      });
      expect(res.status).toBe(400);
      await expect(res.json()).resolves.toEqual({ error: "sessionMinutes must be a positive number" });
    });

    it("saves valid fields and returns the user", async () => {
      mockDb.updateUserProfile.mockResolvedValueOnce({ id: USER_ID, name: "Alex" });
      const res = await put({
        name: " Alex ",
        email: " Alex@Example.com ",
        gender: "",
        bodyweight: "82",
        bodyweightUnit: "LBS",
        unit: "LBS",
        effortScale: "RPE",
        timerSound: "CHIME",
        timerPlaySound: true,
        timerVibrate: false,
        timerFlash: true,
        showMuscleBubbles: false,
        memeMode: "Both",
        theme: "light",
        language: "ZH",
        schedule: { days: [] },
        plan: {
          goal: "strength",
          experience: "beginner",
          daysPerWeek: 3,
          equipment: "gym",
          sessionMinutes: "45",
          generatePlan: 1,
        },
      });
      expect(res.status).toBe(200);
      await expect(res.json()).resolves.toEqual({ user: { id: USER_ID, name: "Alex" } });
      const updates = mockDb.updateUserProfile.mock.calls[0][1];
      expect(updates).toMatchObject({
        name: "Alex",
        email: "alex@example.com",
        gender: null,
        bodyweight: 82,
        bodyweightUnit: "lbs",
        unit: "lbs",
        effortScale: "rpe",
        timerSound: "chime",
        timerPlaySound: 1,
        timerVibrate: 0,
        timerFlash: 1,
        showMuscleBubbles: 0,
        memeMode: "both",
        theme: "light",
        language: "zh",
        schedule: { days: [] },
        plan: {
          goal: "strength",
          experience: "beginner",
          daysPerWeek: 3,
          equipment: "gym",
          sessionMinutes: 45,
          generatePlan: true,
        },
      });
    });

    it("clears the plan and bodyweight when set to null", async () => {
      mockDb.updateUserProfile.mockResolvedValueOnce({ id: USER_ID });
      const res = await put({ plan: null, bodyweight: null, gender: null });
      expect(res.status).toBe(200);
      expect(mockDb.updateUserProfile.mock.calls[0][1]).toEqual({ plan: null, bodyweight: null, gender: null });
    });

    it("accepts an empty session length and a gender value", async () => {
      mockDb.updateUserProfile.mockResolvedValueOnce({ id: USER_ID });
      const res = await put({
        gender: "Other",
        plan: { daysPerWeek: 2, goal: "strength", experience: "beginner", equipment: "gym", sessionMinutes: "" },
      });
      expect(res.status).toBe(200);
      const updates = mockDb.updateUserProfile.mock.calls[0][1] as { plan: { sessionMinutes: null } };
      expect(updates.plan.sessionMinutes).toBeNull();
    });

    it("returns 404 when the user is missing", async () => {
      mockDb.updateUserProfile.mockResolvedValueOnce(null);
      const res = await put({ name: "Alex" });
      expect(res.status).toBe(404);
      await expect(res.json()).resolves.toEqual({ error: "User not found" });
    });

    it("returns 409 when the email is taken", async () => {
      mockDb.updateUserProfile.mockRejectedValueOnce(Object.assign(new Error("taken"), { code: "EMAIL_TAKEN" }));
      const res = await put({ email: "taken@example.com" });
      expect(res.status).toBe(409);
      await expect(res.json()).resolves.toEqual({ error: "Email already in use" });
    });

    it("returns 400 for schedule validation errors", async () => {
      mockDb.updateUserProfile.mockRejectedValueOnce(new Error("schedule has no days"));
      const res = await put({ schedule: {} });
      expect(res.status).toBe(400);
      await expect(res.json()).resolves.toEqual({ error: "schedule has no days" });
    });

    it("passes other database errors to the error handler", async () => {
      mockDb.updateUserProfile.mockRejectedValueOnce(new Error("db down"));
      const res = await put({ name: "Alex" });
      expect(res.status).toBe(500);
    });
  });

  describe("account delete", () => {
    it("returns 404 when the user is missing", async () => {
      mockDb.deleteUser.mockResolvedValueOnce(false);
      const res = await call("DELETE", "/api/auth/me", undefined, authed());
      expect(res.status).toBe(404);
      await expect(res.json()).resolves.toEqual({ error: "User not found" });
    });

    it("deletes the account", async () => {
      mockDb.deleteUser.mockResolvedValueOnce(true);
      const res = await call("DELETE", "/api/auth/me", undefined, authed());
      expect(res.status).toBe(200);
      await expect(res.json()).resolves.toEqual({ ok: true });
      expect(mockDb.deleteUser).toHaveBeenCalledWith(USER_ID);
    });
  });

  describe("exercises", () => {
    it("returns public exercises as a full array with a cache header", async () => {
      mockDb.getExercises.mockResolvedValueOnce([{ id: "ex-1" }]);
      const res = await call("GET", "/api/exercises");
      expect(res.status).toBe(200);
      expect(res.headers.get("cache-control")).toBe("public, max-age=60, stale-while-revalidate=300");
      await expect(res.json()).resolves.toEqual([{ id: "ex-1" }]);
      expect(mockDb.getExercises).toHaveBeenCalledWith(null, { publicOnly: true, customOnly: false });
    });

    it("returns the signed-in user's exercises without a public cache", async () => {
      mockDb.getExercises.mockResolvedValueOnce([]);
      const res = await call("GET", "/api/exercises?custom=1", undefined, authed());
      expect(res.status).toBe(200);
      expect(res.headers.get("cache-control")).toBe("no-store");
      expect(mockDb.getExercises).toHaveBeenCalledWith(USER_ID, { publicOnly: false, customOnly: true });
    });

    it("returns a paginated page with normalized query values", async () => {
      mockDb.listExercisesPage.mockResolvedValueOnce({ items: [], total: 0 });
      const res = await call("GET", "/api/exercises?limit=20&offset=0&lang=zh&sort=alpha&custom=true&difficulty=easy", undefined, authed());
      expect(res.status).toBe(200);
      await expect(res.json()).resolves.toEqual({ items: [], total: 0 });
      expect(mockDb.listExercisesPage).toHaveBeenCalledWith(USER_ID, expect.objectContaining({
        limit: "20",
        offset: "0",
        difficulty: "easy",
        sort: "alpha",
        lang: "zh",
        custom: true,
      }));
    });

    it("falls back to default language and sort for unknown values", async () => {
      mockDb.listExercisesPage.mockResolvedValueOnce({ items: [], total: 0 });
      await call("GET", "/api/exercises?limit=5&lang=fr&sort=random");
      expect(mockDb.listExercisesPage).toHaveBeenCalledWith(null, expect.objectContaining({ lang: "en", sort: "default" }));
    });

    it("creates an exercise with trimmed values and a null gif when empty", async () => {
      mockDb.createExercise.mockResolvedValueOnce({ id: "ex-2" });
      const res = await call("POST", "/api/exercises", {
        name: " Curl ",
        category: "Arms",
        target: "Biceps",
        equipment: " Dumbbell ",
        instructions: " Lift slowly ",
        instructionsLang: "es",
        instructionSteps: [" Step one ", "   ", "Step two"],
      }, authed());
      expect(res.status).toBe(201);
      await expect(res.json()).resolves.toEqual({ id: "ex-2" });
      expect(mockDb.createExercise).toHaveBeenCalledWith(USER_ID, {
        name: "Curl",
        category: "Arms",
        target: "Biceps",
        equipment: "Dumbbell",
        gifUrl: null,
        instructionSteps: ["Step one", "Step two"],
        instructions: "Lift slowly",
        instructionsLang: "es",
      });
    });

    it("requires name, category and target on create", async () => {
      const res = await call("POST", "/api/exercises", { name: "Curl" }, authed());
      expect(res.status).toBe(400);
      await expect(res.json()).resolves.toEqual({ error: "name, category, and target are required" });
    });

    it("rejects a gif url that is not http(s)", async () => {
      const res = await call("POST", "/api/exercises", { name: "A", category: "B", target: "C", gifUrl: "ftp://x" }, authed());
      expect(res.status).toBe(400);
      await expect(res.json()).resolves.toEqual({ error: "gifUrl must be an http(s) URL" });
    });

    it("rejects a gif url that is too long", async () => {
      const res = await call("POST", "/api/exercises", { name: "A", category: "B", target: "C", gifUrl: `https://x.com/${"a".repeat(1000)}` }, authed());
      expect(res.status).toBe(400);
      await expect(res.json()).resolves.toEqual({ error: "gifUrl is too long" });
    });

    it("rejects instructions that are too long", async () => {
      const res = await call("POST", "/api/exercises", { name: "A", category: "B", target: "C", instructions: "x".repeat(4001) }, authed());
      expect(res.status).toBe(400);
      await expect(res.json()).resolves.toEqual({ error: "instructions are too long (max 4000 characters)" });
    });

    it("rejects more than 20 instruction steps", async () => {
      const res = await call("POST", "/api/exercises", { name: "A", category: "B", target: "C", instructionSteps: Array(21).fill("x") }, authed());
      expect(res.status).toBe(400);
      await expect(res.json()).resolves.toEqual({ error: "instructionSteps must contain at most 20 entries" });
    });

    it("rejects a step that is not a string", async () => {
      const res = await call("POST", "/api/exercises", { name: "A", category: "B", target: "C", instructionSteps: [1] }, authed());
      expect(res.status).toBe(400);
      await expect(res.json()).resolves.toEqual({ error: "each instruction step must be a string" });
    });

    it("rejects a step that is too long", async () => {
      const res = await call("POST", "/api/exercises", { name: "A", category: "B", target: "C", instructionSteps: ["x".repeat(501)] }, authed());
      expect(res.status).toBe(400);
      await expect(res.json()).resolves.toEqual({ error: "each instruction step is too long (max 500 characters)" });
    });

    it("returns one exercise or 404", async () => {
      mockDb.getExercise.mockResolvedValueOnce({ id: "ex-1" });
      const found = await call("GET", "/api/exercises/ex-1");
      expect(found.status).toBe(200);
      await expect(found.json()).resolves.toEqual({ id: "ex-1" });

      mockDb.getExercise.mockResolvedValueOnce(null);
      const missing = await call("GET", "/api/exercises/nope", undefined, authed());
      expect(missing.status).toBe(404);
      await expect(missing.json()).resolves.toEqual({ error: "Exercise not found" });
      expect(mockDb.getExercise).toHaveBeenLastCalledWith("nope", USER_ID);
    });

    it("updates the name, instructions and language", async () => {
      mockDb.updateExercise.mockResolvedValueOnce({ id: "ex-1" });
      const res = await call("PUT", "/api/exercises/ex-1", { name: " New ", instructions: "Go", instructionsLang: "zh" }, authed());
      expect(res.status).toBe(200);
      await expect(res.json()).resolves.toEqual({ id: "ex-1" });
      expect(mockDb.updateExercise).toHaveBeenCalledWith(USER_ID, "ex-1", {
        name: "New",
        instructions: "Go",
        instructionsLang: "zh",
      });
    });

    it("defaults an unknown instruction language to en on update", async () => {
      mockDb.updateExercise.mockResolvedValueOnce({ id: "ex-1" });
      await call("PUT", "/api/exercises/ex-1", { instructionsLang: "fr" }, authed());
      expect(mockDb.updateExercise).toHaveBeenCalledWith(USER_ID, "ex-1", { instructionsLang: "en" });
    });

    it("rejects an empty name on update", async () => {
      const res = await call("PUT", "/api/exercises/ex-1", { name: "   " }, authed());
      expect(res.status).toBe(400);
      await expect(res.json()).resolves.toEqual({ error: "name is required" });
    });

    it("rejects an update with no known fields", async () => {
      const res = await call("PUT", "/api/exercises/ex-1", { other: 1 }, authed());
      expect(res.status).toBe(400);
      await expect(res.json()).resolves.toEqual({ error: "Nothing to update" });
    });

    it("returns 404 when updating a missing exercise", async () => {
      mockDb.updateExercise.mockResolvedValueOnce(null);
      const res = await call("PUT", "/api/exercises/ex-1", { name: "A" }, authed());
      expect(res.status).toBe(404);
      await expect(res.json()).resolves.toEqual({ error: "Exercise not found" });
    });

    it("deletes an exercise or returns 404", async () => {
      mockDb.deleteExercise.mockResolvedValueOnce(true);
      const ok = await call("DELETE", "/api/exercises/ex-1", undefined, authed());
      expect(ok.status).toBe(200);
      await expect(ok.json()).resolves.toEqual({ ok: true });

      mockDb.deleteExercise.mockResolvedValueOnce(false);
      const missing = await call("DELETE", "/api/exercises/ex-1", undefined, authed());
      expect(missing.status).toBe(404);
      await expect(missing.json()).resolves.toEqual({ error: "Exercise not found" });
    });
  });

  describe("media", () => {
    it("stores a GIF and returns its public url", async () => {
      mockDb.createMedia.mockResolvedValueOnce({ id: "media-1" });
      const res = await fetch(`${baseUrl}/api/media`, {
        method: "POST",
        headers: { ...authed(), "content-type": "image/gif" },
        body: GIF_BYTES,
      });
      expect(res.status).toBe(201);
      await expect(res.json()).resolves.toEqual({
        id: "media-1",
        url: "https://api.example.com/api/media/media-1",
      });
      expect(mockDb.createMedia).toHaveBeenCalledWith(USER_ID, "image/gif", GIF_BYTES.toString("base64"));
    });

    it("rejects an empty upload", async () => {
      const res = await fetch(`${baseUrl}/api/media`, {
        method: "POST",
        headers: { ...authed(), "content-type": "image/gif" },
        body: "",
      });
      expect(res.status).toBe(400);
      await expect(res.json()).resolves.toEqual({ error: "GIF file body is required (Content-Type image/gif)" });
    });

    it("rejects a file that is not a GIF", async () => {
      const res = await fetch(`${baseUrl}/api/media`, {
        method: "POST",
        headers: { ...authed(), "content-type": "image/png" },
        body: Buffer.from("\x89PNG\r\n\x1a\n"),
      });
      expect(res.status).toBe(400);
      await expect(res.json()).resolves.toEqual({ error: "Only GIF files are supported" });
    });

    it("rejects a GIF over 1.4 MB", async () => {
      const big = Buffer.concat([Buffer.from("GIF89a"), Buffer.alloc(1400001)]);
      const res = await fetch(`${baseUrl}/api/media`, {
        method: "POST",
        headers: { ...authed(), "content-type": "image/gif" },
        body: big,
      });
      expect(res.status).toBe(413);
      await expect(res.json()).resolves.toEqual({ error: "GIF is too large (max 1.4 MB)" });
    });

    it("uses the local host for media urls when no origin is configured", async () => {
      vi.mocked(configuredApiOrigin).mockReturnValueOnce(null);
      mockDb.createMedia.mockResolvedValueOnce({ id: "media-2" });
      const res = await fetch(`${baseUrl}/api/media`, {
        method: "POST",
        headers: { ...authed(), "content-type": "image/gif" },
        body: GIF_BYTES,
      });
      expect(res.status).toBe(201);
      const body = (await res.json()) as { url: string };
      expect(body.url).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/api\/media\/media-2$/);
    });

    it("serves stored media bytes with cache headers", async () => {
      mockDb.getMedia.mockResolvedValueOnce({ data: GIF_BYTES.toString("base64"), content_type: "image/gif" });
      const res = await call("GET", "/api/media/media-1");
      expect(res.status).toBe(200);
      expect(res.headers.get("content-type")).toBe("image/gif");
      expect(res.headers.get("cache-control")).toBe("public, max-age=86400");
      expect(Buffer.from(await res.arrayBuffer()).equals(GIF_BYTES)).toBe(true);
    });

    it("defaults the content type when none is stored", async () => {
      mockDb.getMedia.mockResolvedValueOnce({ data: GIF_BYTES.toString("base64"), content_type: "" });
      const res = await call("GET", "/api/media/media-1");
      expect(res.headers.get("content-type")).toBe("image/gif");
    });

    it("returns 404 for unknown media", async () => {
      mockDb.getMedia.mockResolvedValueOnce(null);
      const res = await call("GET", "/api/media/missing");
      expect(res.status).toBe(404);
      await expect(res.json()).resolves.toEqual({ error: "Media not found" });
    });
  });

  describe("gif cover", () => {
    const coverPath = (url: string) => `/api/gif-cover?url=${encodeURIComponent(url)}`;
    const upstream = (bytes: Buffer, status = 200) => ({
      ok: status < 400,
      status,
      arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    });

    it("rejects a missing url", async () => {
      const res = await call("GET", "/api/gif-cover");
      expect(res.status).toBe(400);
      await expect(res.json()).resolves.toEqual({ error: "url must be an http(s) URL under 1000 characters" });
    });

    it("rejects a url that is too long", async () => {
      const res = await call("GET", coverPath(`https://x.com/${"a".repeat(1000)}`));
      expect(res.status).toBe(400);
    });

    it("rejects a host that fails the safety check", async () => {
      vi.mocked(validateFetchUrl).mockImplementationOnce(() => {
        throw new Error("host is not allowed");
      });
      const res = await call("GET", coverPath("https://bad.example.com/a.gif"));
      expect(res.status).toBe(400);
      await expect(res.json()).resolves.toEqual({ error: "url host is not allowed" });
    });

    it("maps a blocked redirect to a client error", async () => {
      vi.mocked(fetchSafe).mockRejectedValueOnce(new Error("redirect blocked"));
      const res = await call("GET", coverPath("https://cdn.example.com/a.gif"));
      expect(res.status).toBe(400);
      await expect(res.json()).resolves.toEqual({ error: "url is not allowed" });
    });

    it("returns 502 when the upstream fails", async () => {
      vi.mocked(fetchSafe).mockResolvedValueOnce(upstream(Buffer.alloc(0), 404) as never);
      const res = await call("GET", coverPath("https://cdn.example.com/missing.gif"));
      expect(res.status).toBe(502);
      await expect(res.json()).resolves.toEqual({ error: "upstream 404" });
    });

    it("rejects an upstream file over 4 MB", async () => {
      const big = Buffer.concat([Buffer.from("GIF89a"), Buffer.alloc(4 * 1024 * 1024)]);
      vi.mocked(fetchSafe).mockResolvedValueOnce(upstream(big) as never);
      const res = await call("GET", coverPath("https://cdn.example.com/big.gif"));
      expect(res.status).toBe(413);
      await expect(res.json()).resolves.toEqual({ error: "gif is too large" });
    });

    it("rejects an upstream file that is not a GIF", async () => {
      vi.mocked(fetchSafe).mockResolvedValueOnce(upstream(Buffer.from("<html>")) as never);
      const res = await call("GET", coverPath("https://cdn.example.com/page.gif"));
      expect(res.status).toBe(415);
      await expect(res.json()).resolves.toEqual({ error: "not a gif" });
    });

    it("returns the first frame as a PNG", async () => {
      vi.mocked(fetchSafe).mockResolvedValueOnce(upstream(GIF_BYTES) as never);
      const res = await call("GET", coverPath("https://cdn.example.com/ok.gif"));
      expect(res.status).toBe(200);
      expect(res.headers.get("content-type")).toBe("image/png");
      expect(res.headers.get("cache-control")).toBe("public, max-age=86400");
      expect(Buffer.from(await res.arrayBuffer()).subarray(0, 4)).toEqual(Buffer.from([137, 80, 78, 71]));
    });

    it("passes unknown fetch errors to the error handler", async () => {
      vi.mocked(fetchSafe).mockRejectedValueOnce(new Error("socket reset"));
      const res = await call("GET", coverPath("https://cdn.example.com/x.gif"));
      expect(res.status).toBe(500);
    });

    it("limits each client to 30 cover requests a minute", async () => {
      const headers = { "cf-connecting-ip": "198.51.100.7" };
      vi.mocked(fetchSafe).mockResolvedValue(upstream(GIF_BYTES) as never);
      for (let i = 0; i < 30; i += 1) {
        await call("GET", coverPath("https://cdn.example.com/rate.gif"), undefined, headers);
      }
      const limited = await call("GET", coverPath("https://cdn.example.com/rate.gif"), undefined, headers);
      expect(limited.status).toBe(429);
      await expect(limited.json()).resolves.toEqual({ error: "Too many cover requests" });
      vi.mocked(fetchSafe).mockReset();
    });
  });

  describe("workout lists", () => {
    it("returns the user's workout lists", async () => {
      mockDb.listWorkoutLists.mockResolvedValueOnce([{ id: "wl-1", name: "Push" }]);
      const res = await call("GET", "/api/workoutlists", undefined, authed());
      await expect(res.json()).resolves.toEqual([{ id: "wl-1", name: "Push" }]);
      expect(mockDb.listWorkoutLists).toHaveBeenCalledWith(USER_ID);
    });

    it("creates a list with a trimmed name and one exercise id", async () => {
      mockDb.createWorkoutList.mockResolvedValueOnce({ id: "wl-2", name: "Legs" });
      const res = await call("POST", "/api/workoutlists", { name: " Legs ", exerciseId: "ex-1" }, authed());
      expect(res.status).toBe(201);
      await expect(res.json()).resolves.toEqual({ id: "wl-2", name: "Legs" });
      expect(mockDb.createWorkoutList).toHaveBeenCalledWith(USER_ID, "Legs", "ex-1", null);
    });

    it("creates a list with a full exercise sequence and keeps only valid entries", async () => {
      mockDb.createWorkoutList.mockResolvedValueOnce({ id: "wl-3" });
      await call("POST", "/api/workoutlists", {
        name: "Push",
        exercises: [
          { exerciseId: "ex-1", restSecs: "90", prescribedSets: 3, prescribedReps: "8-10" },
          { restSecs: 60 },
          null,
          { exerciseId: "" },
        ],
      }, authed());
      expect(mockDb.createWorkoutList).toHaveBeenCalledWith(USER_ID, "Push", null, [
        { exerciseId: "ex-1", restSecs: 90, prescribedSets: 3, prescribedReps: "8-10" },
      ]);
    });

    it("requires a non-empty name on create", async () => {
      const res = await call("POST", "/api/workoutlists", { name: "   " }, authed());
      expect(res.status).toBe(400);
      await expect(res.json()).resolves.toEqual({ error: "name is required" });
      expect(mockDb.createWorkoutList).not.toHaveBeenCalled();
    });

    it("rejects more than 30 exercises on create", async () => {
      const exercises = Array.from({ length: 31 }, (_, i) => ({ exerciseId: `ex-${i}` }));
      const res = await call("POST", "/api/workoutlists", { name: "Big", exercises }, authed());
      expect(res.status).toBe(400);
      await expect(res.json()).resolves.toEqual({ error: "exercises must contain at most 30 entries" });
      expect(mockDb.createWorkoutList).not.toHaveBeenCalled();
    });

    it("returns the existing list when the name is taken on create", async () => {
      mockDb.createWorkoutList.mockRejectedValueOnce({
        code: "WORKOUT_NAME_CONFLICT",
        message: "",
        existing: { id: "wl-1" },
      });
      const res = await call("POST", "/api/workoutlists", { name: "Push" }, authed());
      expect(res.status).toBe(409);
      await expect(res.json()).resolves.toEqual({
        error: "A workout with this name already exists",
        existing: { id: "wl-1" },
      });
    });

    it("renames a list with a trimmed name", async () => {
      mockDb.renameWorkoutList.mockResolvedValueOnce({ id: "wl-1", name: "Pull" });
      const res = await call("PUT", "/api/workoutlists/wl-1", { name: " Pull " }, authed());
      await expect(res.json()).resolves.toEqual({ id: "wl-1", name: "Pull" });
      expect(mockDb.renameWorkoutList).toHaveBeenCalledWith(USER_ID, "wl-1", "Pull");
    });

    it("requires a name on rename", async () => {
      const res = await call("PUT", "/api/workoutlists/wl-1", { name: "  " }, authed());
      expect(res.status).toBe(400);
      await expect(res.json()).resolves.toEqual({ error: "name is required" });
      expect(mockDb.renameWorkoutList).not.toHaveBeenCalled();
    });

    it("returns 404 when renaming a missing list", async () => {
      mockDb.renameWorkoutList.mockResolvedValueOnce(null);
      const res = await call("PUT", "/api/workoutlists/wl-9", { name: "Pull" }, authed());
      expect(res.status).toBe(404);
      await expect(res.json()).resolves.toEqual({ error: "Workout list not found" });
    });

    it("returns the existing list when the name is taken on rename", async () => {
      mockDb.renameWorkoutList.mockRejectedValueOnce({
        code: "WORKOUT_NAME_CONFLICT",
        message: "Name taken",
        existing: { id: "wl-2" },
      });
      const res = await call("PUT", "/api/workoutlists/wl-1", { name: "Legs" }, authed());
      expect(res.status).toBe(409);
      await expect(res.json()).resolves.toEqual({ error: "Name taken", existing: { id: "wl-2" } });
    });

    it("deletes a list or returns 404", async () => {
      mockDb.deleteWorkoutList.mockResolvedValueOnce(true);
      const ok = await call("DELETE", "/api/workoutlists/wl-1", undefined, authed());
      await expect(ok.json()).resolves.toEqual({ ok: true });
      expect(mockDb.deleteWorkoutList).toHaveBeenCalledWith(USER_ID, "wl-1");

      mockDb.deleteWorkoutList.mockResolvedValueOnce(false);
      const missing = await call("DELETE", "/api/workoutlists/wl-9", undefined, authed());
      expect(missing.status).toBe(404);
      await expect(missing.json()).resolves.toEqual({ error: "Workout list not found" });
    });

    it("adds an exercise with a prescription", async () => {
      mockDb.addExerciseToList.mockResolvedValueOnce({ id: "wl-1" });
      const res = await call("POST", "/api/workoutlists/wl-1/exercises", {
        exerciseId: "ex-1",
        restSecs: 90,
        prescribedSets: "4",
        prescribedReps: 10,
      }, authed());
      await expect(res.json()).resolves.toEqual({ id: "wl-1" });
      expect(mockDb.addExerciseToList).toHaveBeenCalledWith(USER_ID, "wl-1", "ex-1", {
        restSecs: 90,
        prescribedSets: 4,
        prescribedReps: "10",
      });
    });

    it("adds an exercise with no prescription as null", async () => {
      mockDb.addExerciseToList.mockResolvedValueOnce({ id: "wl-1" });
      await call("POST", "/api/workoutlists/wl-1/exercises", { exerciseId: "ex-1" }, authed());
      expect(mockDb.addExerciseToList).toHaveBeenCalledWith(USER_ID, "wl-1", "ex-1", null);
    });

    it("requires an exercise id on add", async () => {
      const res = await call("POST", "/api/workoutlists/wl-1/exercises", {}, authed());
      expect(res.status).toBe(400);
      await expect(res.json()).resolves.toEqual({ error: "exerciseId is required" });
      expect(mockDb.addExerciseToList).not.toHaveBeenCalled();
    });

    it("returns 404 when the list or exercise is missing on add", async () => {
      mockDb.addExerciseToList.mockResolvedValueOnce(null);
      const res = await call("POST", "/api/workoutlists/wl-1/exercises", { exerciseId: "ex-1" }, authed());
      expect(res.status).toBe(404);
      await expect(res.json()).resolves.toEqual({ error: "Workout list or exercise not found" });
    });

    it("removes an exercise from a list", async () => {
      mockDb.removeExerciseFromList.mockResolvedValueOnce({ id: "wl-1", exercises: [] });
      const res = await call("DELETE", "/api/workoutlists/wl-1/exercises/ex-1", undefined, authed());
      await expect(res.json()).resolves.toEqual({ id: "wl-1", exercises: [] });
      expect(mockDb.removeExerciseFromList).toHaveBeenCalledWith(USER_ID, "wl-1", "ex-1");
    });

    it("returns 404 when removing from a missing list", async () => {
      mockDb.removeExerciseFromList.mockResolvedValueOnce(null);
      const res = await call("DELETE", "/api/workoutlists/wl-9/exercises/ex-1", undefined, authed());
      expect(res.status).toBe(404);
      await expect(res.json()).resolves.toEqual({ error: "Workout list not found" });
    });

    it("reorders the exercises in a list", async () => {
      mockDb.reorderListExercises.mockResolvedValueOnce({ id: "wl-1" });
      const res = await call("PUT", "/api/workoutlists/wl-1/exercises/reorder", { order: ["ex-2", "ex-1"] }, authed());
      await expect(res.json()).resolves.toEqual({ id: "wl-1" });
      expect(mockDb.reorderListExercises).toHaveBeenCalledWith(USER_ID, "wl-1", ["ex-2", "ex-1"]);
    });

    it("rejects an empty or missing reorder list", async () => {
      const res = await call("PUT", "/api/workoutlists/wl-1/exercises/reorder", { order: [] }, authed());
      expect(res.status).toBe(400);
      await expect(res.json()).resolves.toEqual({ error: "order must be a non-empty array of exercise ids" });
    });

    it("rejects a reorder list with a non-string id", async () => {
      const res = await call("PUT", "/api/workoutlists/wl-1/exercises/reorder", { order: ["ex-1", 2] }, authed());
      expect(res.status).toBe(400);
      await expect(res.json()).resolves.toEqual({ error: "order must contain exercise ids" });
      expect(mockDb.reorderListExercises).not.toHaveBeenCalled();
    });

    it("rejects a reorder list that does not match the exercises", async () => {
      mockDb.reorderListExercises.mockResolvedValueOnce(null);
      const res = await call("PUT", "/api/workoutlists/wl-1/exercises/reorder", { order: ["ex-1"] }, authed());
      expect(res.status).toBe(400);
      await expect(res.json()).resolves.toEqual({ error: "order must match the workouts exercises exactly" });
    });

    it("updates only the exercise settings that were sent", async () => {
      mockDb.updateExerciseSettings.mockResolvedValueOnce({ id: "wl-1" });
      const res = await call("PUT", "/api/workoutlists/wl-1/exercises/ex-1", {
        restSecs: 60,
        restEnabled: true,
        prescribedReps: "5",
      }, authed());
      await expect(res.json()).resolves.toEqual({ id: "wl-1" });
      expect(mockDb.updateExerciseSettings).toHaveBeenCalledWith(USER_ID, "wl-1", "ex-1", {
        restSecs: 60,
        restEnabled: true,
        prescribedReps: "5",
      });
    });

    it("rejects a settings update with no known fields", async () => {
      const res = await call("PUT", "/api/workoutlists/wl-1/exercises/ex-1", { other: 1 }, authed());
      expect(res.status).toBe(400);
      await expect(res.json()).resolves.toEqual({ error: "Nothing to update" });
      expect(mockDb.updateExerciseSettings).not.toHaveBeenCalled();
    });

    it("returns 404 when the settings target is missing", async () => {
      mockDb.updateExerciseSettings.mockResolvedValueOnce(null);
      const res = await call("PUT", "/api/workoutlists/wl-1/exercises/ex-1", { restSecs: 60 }, authed());
      expect(res.status).toBe(404);
      await expect(res.json()).resolves.toEqual({ error: "Workout list or exercise not found" });
    });

    it("returns a validation message from the database for a bad rest time", async () => {
      mockDb.updateExerciseSettings.mockRejectedValueOnce(new Error("restSecs must be between 0 and 600"));
      const res = await call("PUT", "/api/workoutlists/wl-1/exercises/ex-1", { restSecs: 9999 }, authed());
      expect(res.status).toBe(400);
      await expect(res.json()).resolves.toEqual({ error: "restSecs must be between 0 and 600" });
    });
  });

  describe("friends", () => {
    const FRIEND_ID = "friend-2";

    beforeEach(() => {
      friendState.pending = null;
    });

    it("lists friendships for the signed-in user", async () => {
      mockDb.listFriendships.mockResolvedValueOnce({ friends: [], requests: [] });
      const res = await call("GET", "/api/friends", undefined, authed());
      expect(res.status).toBe(200);
      await expect(res.json()).resolves.toEqual({ friends: [], requests: [] });
      expect(mockDb.listFriendships).toHaveBeenCalledWith(USER_ID);
    });

    describe("lookup", () => {
      it("requires a friend code or email", async () => {
        const res = await call("GET", "/api/friends/lookup", undefined, authed());
        expect(res.status).toBe(400);
        await expect(res.json()).resolves.toEqual({ error: "A friend code or email is required" });
      });

      it("rejects an invalid email", async () => {
        const res = await call("GET", "/api/friends/lookup?email=bad", undefined, authed());
        expect(res.status).toBe(400);
        await expect(res.json()).resolves.toEqual({ error: "Valid email is required" });
      });

      it("finds a user by friend code and returns public fields", async () => {
        mockDb.getUserByFriendCode.mockResolvedValueOnce({
          id: FRIEND_ID,
          email: "b@example.com",
          name: null,
          friendCode: "XYZ789",
          gender: "Female",
          passwordHash: "secret-hash",
        });
        const res = await call("GET", "/api/friends/lookup?code=%20XYZ789%20", undefined, authed());
        expect(res.status).toBe(200);
        await expect(res.json()).resolves.toEqual({
          user: { id: FRIEND_ID, name: "b@example.com", friendCode: "XYZ789", gender: "female" },
        });
        expect(mockDb.getUserByFriendCode).toHaveBeenCalledWith("XYZ789");
      });

      it("finds a user by email", async () => {
        mockDb.getUserByEmail.mockResolvedValueOnce({ id: FRIEND_ID, email: "b@example.com", name: "Bo", friendCode: "XYZ789", gender: null });
        const res = await call("GET", "/api/friends/lookup?email=B@Example.com", undefined, authed());
        expect(res.status).toBe(200);
        const body = (await res.json()) as { user: { name: string; gender: null } };
        expect(body.user.name).toBe("Bo");
        expect(body.user.gender).toBeNull();
        expect(mockDb.getUserByEmail).toHaveBeenCalledWith("b@example.com");
      });

      it("returns 404 for a missing user", async () => {
        mockDb.getUserByFriendCode.mockResolvedValueOnce(null);
        const res = await call("GET", "/api/friends/lookup?code=NOPE", undefined, authed());
        expect(res.status).toBe(404);
        await expect(res.json()).resolves.toEqual({ error: "User not found", code: "FRIEND_NOT_FOUND" });
      });

      it("does not let a user look up itself", async () => {
        mockDb.getUserByEmail.mockResolvedValueOnce({ id: USER_ID, email: "a@example.com" });
        const res = await call("GET", "/api/friends/lookup?email=a@example.com", undefined, authed());
        expect(res.status).toBe(404);
        await expect(res.json()).resolves.toEqual({ error: "User not found", code: "FRIEND_NOT_FOUND" });
      });
    });

    describe("send request", () => {
      it("requires an email or friend code", async () => {
        const res = await call("POST", "/api/friends/requests", {}, authed());
        expect(res.status).toBe(400);
        await expect(res.json()).resolves.toEqual({ error: "An email or friend code is required" });
      });

      it("rejects an invalid email", async () => {
        const res = await call("POST", "/api/friends/requests", { email: "bad" }, authed());
        expect(res.status).toBe(400);
        await expect(res.json()).resolves.toEqual({ error: "Valid email is required" });
      });

      it("creates a request by email and wakes the addressee", async () => {
        mockDb.getUserByEmail.mockResolvedValueOnce({ id: FRIEND_ID });
        mockDb.createFriendRequest.mockResolvedValueOnce({ friends: [], requests: [1] });
        const res = await call("POST", "/api/friends/requests", { email: " B@Example.com " }, authed());
        expect(res.status).toBe(201);
        await expect(res.json()).resolves.toEqual({ friends: [], requests: [1] });
        expect(mockDb.createFriendRequest).toHaveBeenCalledWith(USER_ID, FRIEND_ID);
        expect(broadcastRoom).toHaveBeenCalledWith(expect.anything(), `pk-user:${FRIEND_ID}`, { type: "friend-request" });
      });

      it("creates a request by friend code", async () => {
        mockDb.getUserByFriendCode.mockResolvedValueOnce({ id: FRIEND_ID });
        mockDb.createFriendRequest.mockResolvedValueOnce({ friends: [], requests: [] });
        const res = await call("POST", "/api/friends/requests", { code: " XYZ789 " }, authed());
        expect(res.status).toBe(201);
        expect(mockDb.getUserByFriendCode).toHaveBeenCalledWith("XYZ789");
      });

      it("returns 404 when no user matches", async () => {
        mockDb.getUserByFriendCode.mockResolvedValueOnce(null);
        const res = await call("POST", "/api/friends/requests", { code: "NOPE" }, authed());
        expect(res.status).toBe(404);
        await expect(res.json()).resolves.toEqual({ error: "No user found for that email or code", code: "FRIEND_NOT_FOUND" });
      });

      it("maps known friend errors to their status", async () => {
        mockDb.getUserByFriendCode.mockResolvedValueOnce({ id: FRIEND_ID });
        mockDb.createFriendRequest.mockRejectedValueOnce(Object.assign(new Error("already friends"), { code: "FRIEND_EXISTS" }));
        const res = await call("POST", "/api/friends/requests", { code: "XYZ789" }, authed());
        expect(res.status).toBe(409);
        await expect(res.json()).resolves.toEqual({ error: "already friends", code: "FRIEND_EXISTS" });
      });

      it("passes unknown errors to the error handler", async () => {
        mockDb.getUserByFriendCode.mockResolvedValueOnce({ id: FRIEND_ID });
        mockDb.createFriendRequest.mockRejectedValueOnce(new Error("db down"));
        const res = await call("POST", "/api/friends/requests", { code: "XYZ789" }, authed());
        expect(res.status).toBe(500);
      });
    });

    describe("accept request", () => {
      it("returns 404 when the request is not found", async () => {
        mockDb.respondFriendRequest.mockResolvedValueOnce(null);
        const res = await call("POST", "/api/friends/requests/req-1/accept", undefined, authed());
        expect(res.status).toBe(404);
        await expect(res.json()).resolves.toEqual({ error: "Friend request not found" });
      });

      it("accepts the request and tells the requester", async () => {
        friendState.pending = { requester_id: FRIEND_ID };
        mockDb.respondFriendRequest.mockResolvedValueOnce({ friends: [FRIEND_ID], requests: [] });
        const res = await call("POST", "/api/friends/requests/req-1/accept", undefined, authed());
        expect(res.status).toBe(200);
        await expect(res.json()).resolves.toEqual({ friends: [FRIEND_ID], requests: [] });
        expect(mockDb.respondFriendRequest).toHaveBeenCalledWith(USER_ID, "req-1", true);
        expect(broadcastRoom).toHaveBeenCalledWith(expect.anything(), `pk-user:${FRIEND_ID}`, { type: "friend-accepted" });
      });

      it("does not notify when the requester is the same user", async () => {
        friendState.pending = { requester_id: USER_ID };
        mockDb.respondFriendRequest.mockResolvedValueOnce({ friends: [], requests: [] });
        const res = await call("POST", "/api/friends/requests/req-1/accept", undefined, authed());
        expect(res.status).toBe(200);
        expect(broadcastRoom).not.toHaveBeenCalled();
      });

      it("does not notify when no pending row is found", async () => {
        mockDb.respondFriendRequest.mockResolvedValueOnce({ friends: [], requests: [] });
        const res = await call("POST", "/api/friends/requests/req-1/accept", undefined, authed());
        expect(res.status).toBe(200);
        expect(broadcastRoom).not.toHaveBeenCalled();
      });
    });

    describe("cancel or decline request", () => {
      it("returns 404 when the request does not exist", async () => {
        const res = await call("DELETE", "/api/friends/requests/req-1", undefined, authed());
        expect(res.status).toBe(404);
        await expect(res.json()).resolves.toEqual({ error: "Friend request not found" });
      });

      it("cancels a request the user sent", async () => {
        friendState.pending = { requester_id: USER_ID };
        mockDb.cancelFriendRequest.mockResolvedValueOnce({ friends: [], requests: [] });
        const res = await call("DELETE", "/api/friends/requests/req-1", undefined, authed());
        expect(res.status).toBe(200);
        await expect(res.json()).resolves.toEqual({ friends: [], requests: [] });
        expect(mockDb.cancelFriendRequest).toHaveBeenCalledWith(USER_ID, "req-1");
      });

      it("declines a request sent to the user", async () => {
        friendState.pending = { requester_id: FRIEND_ID };
        mockDb.respondFriendRequest.mockResolvedValueOnce({ friends: [], requests: [] });
        const res = await call("DELETE", "/api/friends/requests/req-1", undefined, authed());
        expect(res.status).toBe(200);
        expect(mockDb.respondFriendRequest).toHaveBeenCalledWith(USER_ID, "req-1", false);
      });

      it("returns 404 when the db finds nothing to remove", async () => {
        friendState.pending = { requester_id: FRIEND_ID };
        mockDb.respondFriendRequest.mockResolvedValueOnce(null);
        const res = await call("DELETE", "/api/friends/requests/req-1", undefined, authed());
        expect(res.status).toBe(404);
        await expect(res.json()).resolves.toEqual({ error: "Friend request not found" });
      });
    });

    describe("remove friend", () => {
      it("returns 404 when the friend is not found", async () => {
        mockDb.removeFriend.mockResolvedValueOnce(null);
        const res = await call("DELETE", `/api/friends/${FRIEND_ID}`, undefined, authed());
        expect(res.status).toBe(404);
        await expect(res.json()).resolves.toEqual({ error: "Friend not found" });
      });

      it("removes the friend", async () => {
        mockDb.removeFriend.mockResolvedValueOnce({ friends: [], requests: [] });
        const res = await call("DELETE", `/api/friends/${FRIEND_ID}`, undefined, authed());
        expect(res.status).toBe(200);
        await expect(res.json()).resolves.toEqual({ friends: [], requests: [] });
        expect(mockDb.removeFriend).toHaveBeenCalledWith(USER_ID, FRIEND_ID);
      });
    });
  });

  describe("questionnaire", () => {
    const put = (body: unknown) => call("PUT", "/api/auth/questionnaire", body, authed());

    it("rejects a bodyweight outside the allowed range", async () => {
      const res = await put({ answers: { bodyweight: 10 } });
      expect(res.status).toBe(400);
      await expect(res.json()).resolves.toEqual({ error: "bodyweight must be between 20 and 400" });
    });

    it("rejects an unknown bodyweight unit", async () => {
      const res = await put({ answers: { bodyweight: 80, bodyweightUnit: "stone" } });
      expect(res.status).toBe(400);
      await expect(res.json()).resolves.toEqual({ error: "bodyweightUnit must be kg or lbs" });
    });

    it("saves answers without the bodyweight fields", async () => {
      mockDb.updateUserProfile.mockResolvedValueOnce({ id: USER_ID });
      mockDb.saveQuestionnaire.mockResolvedValueOnce({ id: USER_ID, questionnaire: { goal: "strength" } });
      const res = await put({ answers: { bodyweight: 80, bodyweightUnit: "LBS", goal: "strength" } });
      expect(res.status).toBe(200);
      await expect(res.json()).resolves.toEqual({ user: { id: USER_ID, questionnaire: { goal: "strength" } } });
      expect(mockDb.updateUserProfile).toHaveBeenCalledWith(USER_ID, { bodyweight: 80, bodyweightUnit: "lbs" });
      expect(mockDb.saveQuestionnaire).toHaveBeenCalledWith(USER_ID, { goal: "strength" });
    });

    it("treats a non-object answers value as empty and defaults the unit to kg", async () => {
      mockDb.updateUserProfile.mockResolvedValueOnce({ id: USER_ID });
      mockDb.saveQuestionnaire.mockResolvedValueOnce({ id: USER_ID });
      const res = await put({ answers: ["x"] });
      expect(res.status).toBe(400);
      mockDb.updateUserProfile.mockClear();
      const ok = await put({ answers: { bodyweight: 70 } });
      expect(ok.status).toBe(200);
      expect(mockDb.updateUserProfile).toHaveBeenCalledWith(USER_ID, { bodyweight: 70, bodyweightUnit: "kg" });
    });

    it("returns 404 when the user is missing", async () => {
      mockDb.updateUserProfile.mockResolvedValueOnce({ id: USER_ID });
      mockDb.saveQuestionnaire.mockResolvedValueOnce(null);
      const res = await put({ answers: { bodyweight: 80 } });
      expect(res.status).toBe(404);
      await expect(res.json()).resolves.toEqual({ error: "User not found" });
    });

    it("returns 400 when a required value is missing", async () => {
      mockDb.updateUserProfile.mockResolvedValueOnce({ id: USER_ID });
      mockDb.saveQuestionnaire.mockRejectedValueOnce(new Error("goal is required"));
      const res = await put({ answers: { bodyweight: 80 } });
      expect(res.status).toBe(400);
      await expect(res.json()).resolves.toEqual({ error: "goal is required" });
    });

    it("passes other database errors to the error handler", async () => {
      mockDb.updateUserProfile.mockRejectedValueOnce(new Error("db down"));
      const res = await put({ answers: { bodyweight: 80 } });
      expect(res.status).toBe(500);
    });
  });

  describe("workout sessions and sets", () => {
    const SESSION_ID = "sess-1";
    const SET_ID = "set-1";

    it("starts a session for a workout list", async () => {
      mockDb.createSession.mockResolvedValueOnce({ id: SESSION_ID });
      const res = await call("POST", "/api/workoutlists/wl-1/sessions", undefined, authed());
      expect(res.status).toBe(201);
      await expect(res.json()).resolves.toEqual({ id: SESSION_ID });
      expect(mockDb.createSession).toHaveBeenCalledWith(USER_ID, "wl-1");
    });

    it("returns 404 when starting a session for a missing list", async () => {
      mockDb.createSession.mockResolvedValueOnce(null);
      const res = await call("POST", "/api/workoutlists/wl-9/sessions", undefined, authed());
      expect(res.status).toBe(404);
      await expect(res.json()).resolves.toEqual({ error: "Workout list not found" });
    });

    it("lists the sessions of a workout list", async () => {
      mockDb.listSessionsForList.mockResolvedValueOnce([{ id: SESSION_ID }]);
      const res = await call("GET", "/api/workoutlists/wl-1/sessions", undefined, authed());
      expect(res.status).toBe(200);
      await expect(res.json()).resolves.toEqual([{ id: SESSION_ID }]);
      expect(mockDb.listSessionsForList).toHaveBeenCalledWith(USER_ID, "wl-1");
    });

    it("returns 404 when listing sessions for a missing list", async () => {
      mockDb.listSessionsForList.mockResolvedValueOnce(null);
      const res = await call("GET", "/api/workoutlists/wl-9/sessions", undefined, authed());
      expect(res.status).toBe(404);
      await expect(res.json()).resolves.toEqual({ error: "Workout list not found" });
    });

    it("lists all sessions for the journal", async () => {
      mockDb.listAllSessionsForUser.mockResolvedValueOnce([{ id: SESSION_ID }]);
      const res = await call("GET", "/api/sessions", undefined, authed());
      expect(res.status).toBe(200);
      await expect(res.json()).resolves.toEqual([{ id: SESSION_ID }]);
      expect(mockDb.listAllSessionsForUser).toHaveBeenCalledWith(USER_ID);
    });

    it("returns one owned session or 404", async () => {
      mockDb.getOwnedSession.mockResolvedValueOnce({ id: SESSION_ID });
      const found = await call("GET", `/api/sessions/${SESSION_ID}`, undefined, authed());
      expect(found.status).toBe(200);
      await expect(found.json()).resolves.toEqual({ id: SESSION_ID });

      mockDb.getOwnedSession.mockResolvedValueOnce(null);
      const missing = await call("GET", "/api/sessions/nope", undefined, authed());
      expect(missing.status).toBe(404);
      await expect(missing.json()).resolves.toEqual({ error: "Session not found" });
    });

    describe("log set", () => {
      const logPath = `/api/sessions/${SESSION_ID}/sets`;

      it("requires an exercise id", async () => {
        const res = await call("POST", logPath, { setNumber: 1 }, authed());
        expect(res.status).toBe(400);
        await expect(res.json()).resolves.toEqual({ error: "exerciseId is required" });
        expect(mockDb.logSet).not.toHaveBeenCalled();
      });

      it("requires a set number", async () => {
        const res = await call("POST", logPath, { exerciseId: "ex-1" }, authed());
        expect(res.status).toBe(400);
        await expect(res.json()).resolves.toEqual({ error: "setNumber is required" });
      });

      it("rejects a set number that is not a number", async () => {
        const res = await call("POST", logPath, { exerciseId: "ex-1", setNumber: "two" }, authed());
        expect(res.status).toBe(400);
        await expect(res.json()).resolves.toEqual({ error: "setNumber is required" });
      });

      it("logs a set with normalized values and returns the session", async () => {
        mockDb.logSet.mockResolvedValueOnce({ id: SESSION_ID });
        const res = await call("POST", logPath, {
          exerciseId: "ex-1",
          setNumber: "2",
          reps: "8",
          weight: "",
          weightUnit: null,
          rir: 2,
          effortScale: "rpe",
        }, authed());
        expect(res.status).toBe(200);
        await expect(res.json()).resolves.toEqual({ id: SESSION_ID });
        expect(mockDb.logSet).toHaveBeenCalledWith(USER_ID, SESSION_ID, "ex-1", 2, 8, null, null, 2, "rpe");
      });

      it("prefers effort_scale over effortScale", async () => {
        mockDb.logSet.mockResolvedValueOnce({ id: SESSION_ID });
        await call("POST", logPath, { exerciseId: "ex-1", setNumber: 1, effort_scale: "rir", effortScale: "rpe" }, authed());
        expect(mockDb.logSet.mock.calls[0][8]).toBe("rir");
      });

      it("returns 404 when the session is missing or completed", async () => {
        mockDb.logSet.mockResolvedValueOnce(null);
        const res = await call("POST", logPath, { exerciseId: "ex-1", setNumber: 1 }, authed());
        expect(res.status).toBe(404);
        await expect(res.json()).resolves.toEqual({ error: "Session not found or already completed" });
      });

      it("returns 400 for an invalid rir value", async () => {
        mockDb.logSet.mockRejectedValueOnce(new Error("rir must be between 0 and 5"));
        const res = await call("POST", logPath, { exerciseId: "ex-1", setNumber: 1, rir: 9 }, authed());
        expect(res.status).toBe(400);
        await expect(res.json()).resolves.toEqual({ error: "rir must be between 0 and 5" });
      });

      it("passes other database errors to the error handler", async () => {
        mockDb.logSet.mockRejectedValueOnce(new Error("db down"));
        const res = await call("POST", logPath, { exerciseId: "ex-1", setNumber: 1 }, authed());
        expect(res.status).toBe(500);
      });
    });

    describe("delete set", () => {
      it("deletes a set and returns the session", async () => {
        mockDb.deleteSet.mockResolvedValueOnce({ id: SESSION_ID });
        const res = await call("DELETE", `/api/sessions/${SESSION_ID}/sets/${SET_ID}`, undefined, authed());
        expect(res.status).toBe(200);
        await expect(res.json()).resolves.toEqual({ id: SESSION_ID });
        expect(mockDb.deleteSet).toHaveBeenCalledWith(USER_ID, SESSION_ID, SET_ID);
      });

      it("returns 404 when the session is missing or completed", async () => {
        mockDb.deleteSet.mockResolvedValueOnce(null);
        const res = await call("DELETE", `/api/sessions/${SESSION_ID}/sets/${SET_ID}`, undefined, authed());
        expect(res.status).toBe(404);
        await expect(res.json()).resolves.toEqual({ error: "Session not found or already completed" });
      });

      it("passes database errors to the error handler", async () => {
        mockDb.deleteSet.mockRejectedValueOnce(new Error("db down"));
        const res = await call("DELETE", `/api/sessions/${SESSION_ID}/sets/${SET_ID}`, undefined, authed());
        expect(res.status).toBe(500);
      });
    });

    describe("update set", () => {
      const putPath = `/api/sessions/${SESSION_ID}/sets/${SET_ID}`;

      it("updates a set and falls back to effortScale", async () => {
        mockDb.updateSet.mockResolvedValueOnce({ id: SESSION_ID });
        const res = await call("PUT", putPath, { reps: 5, weight: 100, weightUnit: "kg", rir: 1, effortScale: "rpe" }, authed());
        expect(res.status).toBe(200);
        await expect(res.json()).resolves.toEqual({ id: SESSION_ID });
        expect(mockDb.updateSet).toHaveBeenCalledWith(USER_ID, SESSION_ID, SET_ID, 5, 100, "kg", 1, "rpe");
      });

      it("returns 404 when the session is missing or completed", async () => {
        mockDb.updateSet.mockResolvedValueOnce(null);
        const res = await call("PUT", putPath, { reps: 5 }, authed());
        expect(res.status).toBe(404);
        await expect(res.json()).resolves.toEqual({ error: "Session not found or already completed" });
      });

      it("returns 400 for an invalid rir value", async () => {
        mockDb.updateSet.mockRejectedValueOnce(new Error("rir must be between 0 and 5"));
        const res = await call("PUT", putPath, { rir: 9 }, authed());
        expect(res.status).toBe(400);
        await expect(res.json()).resolves.toEqual({ error: "rir must be between 0 and 5" });
      });

      it("passes other database errors to the error handler", async () => {
        mockDb.updateSet.mockRejectedValueOnce(new Error("db down"));
        const res = await call("PUT", putPath, { reps: 5 }, authed());
        expect(res.status).toBe(500);
      });
    });

    describe("complete session", () => {
      const completePath = `/api/sessions/${SESSION_ID}/complete`;

      it("completes a session", async () => {
        mockDb.completeSession.mockResolvedValueOnce({ id: SESSION_ID, completed: true });
        const res = await call("PUT", completePath, undefined, authed());
        expect(res.status).toBe(200);
        await expect(res.json()).resolves.toEqual({ id: SESSION_ID, completed: true });
        expect(mockDb.completeSession).toHaveBeenCalledWith(USER_ID, SESSION_ID);
      });

      it("returns 404 when the session is missing", async () => {
        mockDb.completeSession.mockResolvedValueOnce(null);
        const res = await call("PUT", completePath, undefined, authed());
        expect(res.status).toBe(404);
        await expect(res.json()).resolves.toEqual({ error: "Session not found" });
      });

      it("reports the unfinished sets when some are incomplete", async () => {
        mockDb.completeSession.mockRejectedValueOnce(Object.assign(new Error("Finish the open sets"), {
          code: "INCOMPLETE_SETS",
          incompleteCount: 2,
          incompleteIds: ["set-1", "set-2"],
        }));
        const res = await call("PUT", completePath, undefined, authed());
        expect(res.status).toBe(400);
        await expect(res.json()).resolves.toEqual({
          error: "Finish the open sets",
          code: "INCOMPLETE_SETS",
          incompleteCount: 2,
          incompleteIds: ["set-1", "set-2"],
        });
      });

      it("rejects an empty session with default counts", async () => {
        mockDb.completeSession.mockRejectedValueOnce(Object.assign(new Error("Log a set first"), {
          code: "EMPTY_SESSION",
        }));
        const res = await call("PUT", completePath, undefined, authed());
        expect(res.status).toBe(400);
        await expect(res.json()).resolves.toEqual({
          error: "Log a set first",
          code: "EMPTY_SESSION",
          incompleteCount: 0,
          incompleteIds: [],
        });
      });

      it("passes other database errors to the error handler", async () => {
        mockDb.completeSession.mockRejectedValueOnce(new Error("db down"));
        const res = await call("PUT", completePath, undefined, authed());
        expect(res.status).toBe(500);
      });
    });
  });

  describe("bodyweight and session cleanup", () => {
    it("sets the bodyweight on a session and defaults the unit to kg", async () => {
      mockDb.updateSessionBodyweight.mockResolvedValueOnce({ id: "sess-1" });
      const res = await call("PUT", "/api/sessions/sess-1/bodyweight", { bodyweight: 80 }, authed());
      expect(res.status).toBe(200);
      await expect(res.json()).resolves.toEqual({ id: "sess-1" });
      expect(mockDb.updateSessionBodyweight).toHaveBeenCalledWith(USER_ID, "sess-1", 80, "kg");
    });

    it("returns 404 when the session bodyweight target is missing", async () => {
      mockDb.updateSessionBodyweight.mockResolvedValueOnce(null);
      const res = await call("PUT", "/api/sessions/sess-9/bodyweight", {}, authed());
      expect(res.status).toBe(404);
      await expect(res.json()).resolves.toEqual({ error: "Session not found" });
    });

    it("returns 400 for a bodyweight validation error", async () => {
      mockDb.updateSessionBodyweight.mockRejectedValueOnce(new Error("bodyweight must be positive"));
      const res = await call("PUT", "/api/sessions/sess-1/bodyweight", { bodyweight: -1 }, authed());
      expect(res.status).toBe(400);
      await expect(res.json()).resolves.toEqual({ error: "bodyweight must be positive" });
    });

    it("passes other session bodyweight errors to the error handler", async () => {
      mockDb.updateSessionBodyweight.mockRejectedValueOnce(new Error("db down"));
      const res = await call("PUT", "/api/sessions/sess-1/bodyweight", { bodyweight: 80 }, authed());
      expect(res.status).toBe(500);
    });

    it("lists weigh-ins", async () => {
      mockDb.listWeighIns.mockResolvedValueOnce([{ id: "w-1" }]);
      const res = await call("GET", "/api/bodyweight", undefined, authed());
      expect(res.status).toBe(200);
      await expect(res.json()).resolves.toEqual([{ id: "w-1" }]);
      expect(mockDb.listWeighIns).toHaveBeenCalledWith(USER_ID);
    });

    it("passes weigh-in list errors to the error handler", async () => {
      mockDb.listWeighIns.mockRejectedValueOnce(new Error("db down"));
      const res = await call("GET", "/api/bodyweight", undefined, authed());
      expect(res.status).toBe(500);
    });

    it("requires a weight to log a weigh-in", async () => {
      const res = await call("POST", "/api/bodyweight", { weight: "" }, authed());
      expect(res.status).toBe(400);
      await expect(res.json()).resolves.toEqual({ error: "weight is required" });
      expect(mockDb.logWeighIn).not.toHaveBeenCalled();
    });

    it("logs a weigh-in with the default unit and no date", async () => {
      mockDb.logWeighIn.mockResolvedValueOnce({ id: "w-2" });
      const res = await call("POST", "/api/bodyweight", { weight: 79.5 }, authed());
      expect(res.status).toBe(201);
      await expect(res.json()).resolves.toEqual({ id: "w-2" });
      expect(mockDb.logWeighIn).toHaveBeenCalledWith(USER_ID, 79.5, "kg", null);
    });

    it("logs a weigh-in with a unit and a date", async () => {
      mockDb.logWeighIn.mockResolvedValueOnce({ id: "w-3" });
      await call("POST", "/api/bodyweight", { weight: 170, unit: "lbs", loggedAt: "2026-12-01" }, authed());
      expect(mockDb.logWeighIn).toHaveBeenCalledWith(USER_ID, 170, "lbs", "2026-12-01");
    });

    it("returns 400 for a weight or date validation error", async () => {
      mockDb.logWeighIn.mockRejectedValueOnce(new Error("logged_at is invalid"));
      const res = await call("POST", "/api/bodyweight", { weight: 80 }, authed());
      expect(res.status).toBe(400);
      await expect(res.json()).resolves.toEqual({ error: "logged_at is invalid" });
    });

    it("passes other weigh-in errors to the error handler", async () => {
      mockDb.logWeighIn.mockRejectedValueOnce(new Error("db down"));
      const res = await call("POST", "/api/bodyweight", { weight: 80 }, authed());
      expect(res.status).toBe(500);
    });

    it("deletes a weigh-in or returns 404", async () => {
      mockDb.deleteWeighIn.mockResolvedValueOnce({ ok: true });
      const ok = await call("DELETE", "/api/bodyweight/w-1", undefined, authed());
      expect(ok.status).toBe(200);
      await expect(ok.json()).resolves.toEqual({ ok: true });
      expect(mockDb.deleteWeighIn).toHaveBeenCalledWith(USER_ID, "w-1");

      mockDb.deleteWeighIn.mockResolvedValueOnce(null);
      const missing = await call("DELETE", "/api/bodyweight/w-9", undefined, authed());
      expect(missing.status).toBe(404);
      await expect(missing.json()).resolves.toEqual({ error: "Weigh-in not found" });
    });

    it("passes weigh-in delete errors to the error handler", async () => {
      mockDb.deleteWeighIn.mockRejectedValueOnce(new Error("db down"));
      const res = await call("DELETE", "/api/bodyweight/w-1", undefined, authed());
      expect(res.status).toBe(500);
    });

    it("sets a target weight and clears it when empty", async () => {
      mockDb.setTargetWeight.mockResolvedValueOnce({ id: USER_ID, targetWeight: 75 });
      const set = await call("PUT", "/api/bodyweight/goal", { targetWeight: "75" }, authed());
      await expect(set.json()).resolves.toEqual({ user: { id: USER_ID, targetWeight: 75 } });
      expect(mockDb.setTargetWeight).toHaveBeenCalledWith(USER_ID, 75);

      mockDb.setTargetWeight.mockResolvedValueOnce({ id: USER_ID, targetWeight: null });
      await call("PUT", "/api/bodyweight/goal", { targetWeight: "" }, authed());
      expect(mockDb.setTargetWeight).toHaveBeenLastCalledWith(USER_ID, null);
    });

    it("returns 400 for a target weight validation error", async () => {
      mockDb.setTargetWeight.mockRejectedValueOnce(new Error("target weight must be positive"));
      const res = await call("PUT", "/api/bodyweight/goal", { targetWeight: -5 }, authed());
      expect(res.status).toBe(400);
      await expect(res.json()).resolves.toEqual({ error: "target weight must be positive" });
    });

    it("passes other target weight errors to the error handler", async () => {
      mockDb.setTargetWeight.mockRejectedValueOnce(new Error("db down"));
      const res = await call("PUT", "/api/bodyweight/goal", { targetWeight: 75 }, authed());
      expect(res.status).toBe(500);
    });

    it("deletes a session or returns 404", async () => {
      mockDb.deleteSession.mockResolvedValueOnce(true);
      const ok = await call("DELETE", "/api/sessions/sess-1", undefined, authed());
      await expect(ok.json()).resolves.toEqual({ ok: true });
      expect(mockDb.deleteSession).toHaveBeenCalledWith(USER_ID, "sess-1");

      mockDb.deleteSession.mockResolvedValueOnce(false);
      const missing = await call("DELETE", "/api/sessions/sess-9", undefined, authed());
      expect(missing.status).toBe(404);
      await expect(missing.json()).resolves.toEqual({ error: "Session not found" });
    });

    it("deletes all sessions of a workout list", async () => {
      mockDb.deleteSessionsForList.mockResolvedValueOnce({ deleted: 3 });
      const res = await call("DELETE", "/api/workoutlists/wl-1/sessions", undefined, authed());
      expect(res.status).toBe(200);
      await expect(res.json()).resolves.toEqual({ ok: true, deleted: 3 });
      expect(mockDb.deleteSessionsForList).toHaveBeenCalledWith(USER_ID, "wl-1");
    });

    it("returns 404 when clearing sessions for a missing list", async () => {
      mockDb.deleteSessionsForList.mockResolvedValueOnce(null);
      const res = await call("DELETE", "/api/workoutlists/wl-9/sessions", undefined, authed());
      expect(res.status).toBe(404);
      await expect(res.json()).resolves.toEqual({ error: "Workout list not found" });
    });
  });

  describe("PK matches", () => {
    const MATCH_ID = "pk-1";
    const FRIEND = "friend-2";

    it("requires a friend id to create a match", async () => {
      const res = await call("POST", "/api/pk/matches", {}, authed());
      expect(res.status).toBe(400);
      await expect(res.json()).resolves.toEqual({ error: "friendId is required" });
    });

    it("creates a match and notifies the match room and the friend", async () => {
      mockDb.createPkMatch.mockResolvedValueOnce({ id: MATCH_ID });
      const res = await call("POST", "/api/pk/matches", { friendId: FRIEND }, authed());
      expect(res.status).toBe(201);
      await expect(res.json()).resolves.toEqual({ match: { id: MATCH_ID } });
      expect(mockDb.createPkMatch).toHaveBeenCalledWith(USER_ID, FRIEND);
      expect(broadcastRoom).toHaveBeenCalledWith(expect.anything(), `pk:${MATCH_ID}`, { type: "changed", matchId: MATCH_ID, by: USER_ID });
      expect(broadcastRoom).toHaveBeenCalledWith(expect.anything(), `pk-user:${FRIEND}`, { type: "pk-invited", matchId: MATCH_ID });
    });

    it("maps a PK feature error to its status", async () => {
      mockDb.createPkMatch.mockRejectedValueOnce(Object.assign(new Error("already in a match"), { code: "PK_CONFLICT" }));
      const res = await call("POST", "/api/pk/matches", { friendId: FRIEND }, authed());
      expect(res.status).toBe(409);
      await expect(res.json()).resolves.toEqual({ error: "already in a match", code: "PK_CONFLICT" });
    });

    it("passes unknown PK errors to the error handler", async () => {
      mockDb.createPkMatch.mockRejectedValueOnce(new Error("db down"));
      const res = await call("POST", "/api/pk/matches", { friendId: FRIEND }, authed());
      expect(res.status).toBe(500);
    });

    it("lists the user's matches", async () => {
      mockDb.listPkMatches.mockResolvedValueOnce([{ id: MATCH_ID }]);
      const res = await call("GET", "/api/pk/matches", undefined, authed());
      await expect(res.json()).resolves.toEqual({ matches: [{ id: MATCH_ID }] });
      expect(mockDb.listPkMatches).toHaveBeenCalledWith(USER_ID);
    });

    it("returns one match or 404", async () => {
      mockDb.getPkMatch.mockResolvedValueOnce({ id: MATCH_ID });
      const found = await call("GET", `/api/pk/matches/${MATCH_ID}`, undefined, authed());
      await expect(found.json()).resolves.toEqual({ match: { id: MATCH_ID } });

      mockDb.getPkMatch.mockResolvedValueOnce(null);
      const missing = await call("GET", "/api/pk/matches/pk-9", undefined, authed());
      expect(missing.status).toBe(404);
      await expect(missing.json()).resolves.toEqual({ error: "PK match not found" });
    });

    it("removes a finished match for both users", async () => {
      mockDb.deletePkMatchForUser.mockResolvedValueOnce({ otherIds: [FRIEND] });
      const res = await call("DELETE", `/api/pk/matches/${MATCH_ID}`, undefined, authed());
      expect(res.status).toBe(200);
      await expect(res.json()).resolves.toEqual({ ok: true });
      expect(broadcastRoom).toHaveBeenCalledWith(expect.anything(), `pk-user:${USER_ID}`, { type: "pk-removed", matchId: MATCH_ID });
      expect(broadcastRoom).toHaveBeenCalledWith(expect.anything(), `pk-user:${FRIEND}`, { type: "pk-removed", matchId: MATCH_ID });
    });

    it("returns 404 when removing a missing match", async () => {
      mockDb.deletePkMatchForUser.mockResolvedValueOnce(null);
      const res = await call("DELETE", "/api/pk/matches/pk-9", undefined, authed());
      expect(res.status).toBe(404);
      await expect(res.json()).resolves.toEqual({ error: "PK match not found" });
    });

    it("accepts an invitation and notifies the match room", async () => {
      mockDb.respondPkMatch.mockResolvedValueOnce({ match: { id: MATCH_ID }, deleted: false, otherId: FRIEND });
      const res = await call("POST", `/api/pk/matches/${MATCH_ID}/respond`, { accept: true }, authed());
      expect(res.status).toBe(200);
      await expect(res.json()).resolves.toEqual({ match: { id: MATCH_ID } });
      expect(mockDb.respondPkMatch).toHaveBeenCalledWith(USER_ID, MATCH_ID, true);
      expect(broadcastRoom).toHaveBeenCalledWith(expect.anything(), `pk:${MATCH_ID}`, { type: "changed", matchId: MATCH_ID, by: USER_ID });
    });

    it("requires a boolean accept flag", async () => {
      const res = await call("POST", `/api/pk/matches/${MATCH_ID}/respond`, { accept: "yes" }, authed());
      expect(res.status).toBe(400);
      await expect(res.json()).resolves.toEqual({ error: "accept must be a boolean" });
      expect(mockDb.respondPkMatch).not.toHaveBeenCalled();
    });

    it("tells both sides when a declined invitation removes the match", async () => {
      mockDb.respondPkMatch.mockResolvedValueOnce({ match: null, deleted: true, otherId: FRIEND });
      mockDb.getUserById.mockResolvedValueOnce({ id: USER_ID, name: "Alex" });
      const res = await call("POST", `/api/pk/matches/${MATCH_ID}/respond`, { accept: false }, authed());
      expect(res.status).toBe(200);
      await expect(res.json()).resolves.toEqual({ match: null });
      const payload = { type: "pk-declined", matchId: MATCH_ID, by: USER_ID, byName: "Alex" };
      expect(broadcastRoom).toHaveBeenCalledWith(expect.anything(), `pk:${MATCH_ID}`, payload);
      expect(broadcastRoom).toHaveBeenCalledWith(expect.anything(), `pk-user:${FRIEND}`, payload);
    });

    it("uses the email as the name when a declined user has no name", async () => {
      mockDb.respondPkMatch.mockResolvedValueOnce({ match: null, deleted: true, otherId: FRIEND });
      mockDb.getUserById.mockResolvedValueOnce({ id: USER_ID, email: "a@example.com" });
      await call("POST", `/api/pk/matches/${MATCH_ID}/respond`, { accept: false }, authed());
      expect(broadcastRoom).toHaveBeenCalledWith(expect.anything(), `pk:${MATCH_ID}`, expect.objectContaining({ byName: "a@example.com" }));
    });

    it("cancels a match and notifies the opponent", async () => {
      mockDb.cancelPkMatch.mockResolvedValueOnce({ match: { id: MATCH_ID }, deleted: false, otherId: FRIEND });
      const res = await call("POST", `/api/pk/matches/${MATCH_ID}/cancel`, undefined, authed());
      expect(res.status).toBe(200);
      await expect(res.json()).resolves.toEqual({ match: { id: MATCH_ID } });
      expect(mockDb.cancelPkMatch).toHaveBeenCalledWith(USER_ID, MATCH_ID);
    });

    it("tells the opponent when a cancel removes the match", async () => {
      mockDb.cancelPkMatch.mockResolvedValueOnce({ match: null, deleted: true, otherId: FRIEND });
      mockDb.getUserById.mockResolvedValueOnce({ id: USER_ID, name: "Alex" });
      const res = await call("POST", `/api/pk/matches/${MATCH_ID}/cancel`, undefined, authed());
      await expect(res.json()).resolves.toEqual({ match: null });
      const payload = { type: "pk-cancelled", matchId: MATCH_ID, by: USER_ID, byName: "Alex" };
      expect(broadcastRoom).toHaveBeenCalledWith(expect.anything(), `pk:${MATCH_ID}`, payload);
      expect(broadcastRoom).toHaveBeenCalledWith(expect.anything(), `pk-user:${FRIEND}`, payload);
    });

    it("proposes an exercise for the match", async () => {
      mockDb.proposePkExercise.mockResolvedValueOnce({ id: MATCH_ID });
      const res = await call("POST", `/api/pk/matches/${MATCH_ID}/exercises`, { exerciseId: "ex-1" }, authed());
      await expect(res.json()).resolves.toEqual({ match: { id: MATCH_ID } });
      expect(mockDb.proposePkExercise).toHaveBeenCalledWith(USER_ID, MATCH_ID, "ex-1");
    });

    it("requires an exercise id to propose", async () => {
      const res = await call("POST", `/api/pk/matches/${MATCH_ID}/exercises`, { exerciseId: 5 }, authed());
      expect(res.status).toBe(400);
      await expect(res.json()).resolves.toEqual({ error: "exerciseId is required" });
    });

    it("approves or rejects a proposed exercise", async () => {
      mockDb.respondPkExercise.mockResolvedValueOnce({ id: MATCH_ID });
      const res = await call("POST", `/api/pk/matches/${MATCH_ID}/exercises/prop-1/respond`, { approve: true }, authed());
      await expect(res.json()).resolves.toEqual({ match: { id: MATCH_ID } });
      expect(mockDb.respondPkExercise).toHaveBeenCalledWith(USER_ID, MATCH_ID, "prop-1", true);
    });

    it("requires a boolean approve flag", async () => {
      const res = await call("POST", `/api/pk/matches/${MATCH_ID}/exercises/prop-1/respond`, { approve: 1 }, authed());
      expect(res.status).toBe(400);
      await expect(res.json()).resolves.toEqual({ error: "approve must be a boolean" });
    });

    it("marks the user ready", async () => {
      mockDb.readyPkMatch.mockResolvedValueOnce({ match: { id: MATCH_ID }, started: false });
      const res = await call("POST", `/api/pk/matches/${MATCH_ID}/ready`, undefined, authed());
      await expect(res.json()).resolves.toEqual({ match: { id: MATCH_ID }, started: false });
      expect(mockDb.readyPkMatch).toHaveBeenCalledWith(USER_ID, MATCH_ID);
    });

    it("finishes a match with a session", async () => {
      mockDb.finishPkMatch.mockResolvedValueOnce({ id: MATCH_ID });
      const res = await call("POST", `/api/pk/matches/${MATCH_ID}/finish`, { sessionId: "sess-1" }, authed());
      await expect(res.json()).resolves.toEqual({ match: { id: MATCH_ID } });
      expect(mockDb.finishPkMatch).toHaveBeenCalledWith(USER_ID, MATCH_ID, "sess-1");
    });

    it("requires a session id to finish", async () => {
      const res = await call("POST", `/api/pk/matches/${MATCH_ID}/finish`, {}, authed());
      expect(res.status).toBe(400);
      await expect(res.json()).resolves.toEqual({ error: "sessionId is required" });
    });
  });

  describe("throws, points and realtime ticket", () => {
    it("sends a throw and notifies both users", async () => {
      mockDb.createThrow.mockResolvedValueOnce({ id: "t-1", fromUserId: USER_ID, toUserId: "friend-2" });
      const res = await call("POST", "/api/throws", {
        toUserId: "friend-2",
        type: "egg",
        count: 2,
        source: "pk",
        matchId: "pk-1",
      }, authed());
      expect(res.status).toBe(201);
      await expect(res.json()).resolves.toEqual({ throw: { id: "t-1", fromUserId: USER_ID, toUserId: "friend-2" } });
      expect(mockDb.createThrow).toHaveBeenCalledWith(USER_ID, {
        toUserId: "friend-2",
        type: "egg",
        count: 2,
        source: "pk",
        matchId: "pk-1",
      });
      const message = { type: "throw", throw: { id: "t-1", fromUserId: USER_ID, toUserId: "friend-2" } };
      expect(broadcastRoom).toHaveBeenCalledWith(expect.anything(), "throw:friend-2", message);
      expect(broadcastRoom).toHaveBeenCalledWith(expect.anything(), `throw:${USER_ID}`, message);
    });

    it("ignores throw fields with the wrong type", async () => {
      mockDb.createThrow.mockResolvedValueOnce({ id: "t-2", fromUserId: USER_ID, toUserId: "friend-2" });
      await call("POST", "/api/throws", { toUserId: 7, type: null, count: true }, authed());
      expect(mockDb.createThrow).toHaveBeenCalledWith(USER_ID, {
        toUserId: undefined,
        type: undefined,
        count: undefined,
        source: null,
        matchId: null,
      });
    });

    it("maps a throw feature error to its status", async () => {
      mockDb.createThrow.mockRejectedValueOnce(Object.assign(new Error("not enough items"), { code: "INSUFFICIENT_ITEMS" }));
      const res = await call("POST", "/api/throws", { toUserId: "friend-2" }, authed());
      expect(res.status).toBe(409);
      await expect(res.json()).resolves.toEqual({ error: "not enough items", code: "INSUFFICIENT_ITEMS" });
    });

    it("lists the throw inbox", async () => {
      mockDb.listThrowInbox.mockResolvedValueOnce([{ id: "t-1" }]);
      const res = await call("GET", "/api/throws/inbox", undefined, authed());
      await expect(res.json()).resolves.toEqual({ throws: [{ id: "t-1" }] });
      expect(mockDb.listThrowInbox).toHaveBeenCalledWith(USER_ID);
    });

    it("returns the points state", async () => {
      mockDb.getPointsState.mockResolvedValueOnce({ points: 40 });
      const res = await call("GET", "/api/points", undefined, authed());
      await expect(res.json()).resolves.toEqual({ points: 40 });
      expect(mockDb.getPointsState).toHaveBeenCalledWith(USER_ID);
    });

    it("redeems a shop item and returns the new state", async () => {
      mockDb.redeemShopItem.mockResolvedValueOnce({ points: 10 });
      const res = await call("POST", "/api/points/redeem", { type: "shield" }, authed());
      expect(res.status).toBe(201);
      await expect(res.json()).resolves.toEqual({ points: 10 });
      expect(mockDb.redeemShopItem).toHaveBeenCalledWith(USER_ID, "shield");
    });

    it("maps a shop feature error to its status", async () => {
      mockDb.redeemShopItem.mockRejectedValueOnce(Object.assign(new Error("not enough points"), { code: "SHOP_NOT_ENOUGH_POINTS" }));
      const res = await call("POST", "/api/points/redeem", { type: "shield" }, authed());
      expect(res.status).toBe(409);
      await expect(res.json()).resolves.toEqual({ error: "not enough points", code: "SHOP_NOT_ENOUGH_POINTS" });
    });

    it("passes unknown points errors to the error handler", async () => {
      mockDb.redeemShopItem.mockRejectedValueOnce(new Error("db down"));
      const res = await call("POST", "/api/points/redeem", { type: "shield" }, authed());
      expect(res.status).toBe(500);
    });

    it("marks a throw as played or returns 404", async () => {
      mockDb.markThrowPlayed.mockResolvedValueOnce(true);
      const ok = await call("POST", "/api/throws/t-1/played", undefined, authed());
      await expect(ok.json()).resolves.toEqual({ ok: true });
      expect(mockDb.markThrowPlayed).toHaveBeenCalledWith(USER_ID, "t-1");

      mockDb.markThrowPlayed.mockResolvedValueOnce(false);
      const missing = await call("POST", "/api/throws/t-9/played", undefined, authed());
      expect(missing.status).toBe(404);
      await expect(missing.json()).resolves.toEqual({ error: "Throw not found" });
    });

    it("creates a realtime ticket for a trimmed room", async () => {
      mockDb.createRealtimeTicket.mockResolvedValueOnce({ ticket: "tk-1" });
      const res = await call("GET", "/api/realtime/ticket?room=%20pk:pk-1%20", undefined, authed());
      await expect(res.json()).resolves.toEqual({ ticket: "tk-1" });
      expect(mockDb.createRealtimeTicket).toHaveBeenCalledWith(USER_ID, "pk:pk-1");
    });

    it("creates a realtime ticket with an empty room when none is given", async () => {
      mockDb.createRealtimeTicket.mockResolvedValueOnce({ ticket: "tk-2" });
      await call("GET", "/api/realtime/ticket", undefined, authed());
      expect(mockDb.createRealtimeTicket).toHaveBeenCalledWith(USER_ID, "");
    });

    it("returns 404 JSON for an unknown API path", async () => {
      const res = await call("GET", "/api/does-not-exist");
      expect(res.status).toBe(404);
      await expect(res.json()).resolves.toEqual({ error: "Not found", path: "/api/does-not-exist" });
    });
  });

  describe("route error paths", () => {
    it("passes signup database errors to the error handler", async () => {
      mockDb.getUserByEmail.mockRejectedValueOnce(new Error("db down"));
      const res = await call("POST", "/api/auth/signup", {
        email: "new@example.com",
        password: "secret12",
        name: "Sam",
        bodyweight: 80,
      }, await withCsrf());
      expect(res.status).toBe(500);
    });

    it("passes login database errors to the error handler", async () => {
      mockDb.getUserByEmail.mockRejectedValueOnce(new Error("db down"));
      const res = await call("POST", "/api/auth/login", { email: "a@example.com", password: "secret12" }, await withCsrf());
      expect(res.status).toBe(500);
    });

    it("passes logout database errors to the error handler", async () => {
      mockDb.revokeUserTokens.mockRejectedValueOnce(new Error("db down"));
      const res = await call("POST", "/api/auth/logout", undefined, authed());
      expect(res.status).toBe(500);
    });

    it("passes account read database errors to the error handler", async () => {
      mockDb.ensureFriendCode.mockRejectedValueOnce(new Error("db down"));
      const res = await call("GET", "/api/auth/me", undefined, authed());
      expect(res.status).toBe(500);
    });

    it("passes account delete database errors to the error handler", async () => {
      mockDb.deleteUser.mockRejectedValueOnce(new Error("db down"));
      const res = await call("DELETE", "/api/auth/me", undefined, authed());
      expect(res.status).toBe(500);
    });

    it("passes friend list database errors to the error handler", async () => {
      mockDb.listFriendships.mockRejectedValueOnce(new Error("db down"));
      const res = await call("GET", "/api/friends", undefined, authed());
      expect(res.status).toBe(500);
    });

    it("passes friend lookup database errors to the error handler", async () => {
      mockDb.getUserByEmail.mockRejectedValueOnce(new Error("db down"));
      const res = await call("GET", "/api/friends/lookup?email=a@example.com", undefined, authed());
      expect(res.status).toBe(500);
    });

    it("passes friend accept database errors to the error handler", async () => {
      friendState.pending = null;
      mockDb.respondFriendRequest.mockRejectedValueOnce(new Error("db down"));
      const res = await call("POST", "/api/friends/requests/req-1/accept", undefined, authed());
      expect(res.status).toBe(500);
    });

    it("passes friend request cancel database errors to the error handler", async () => {
      friendState.pending = { requester_id: USER_ID };
      mockDb.cancelFriendRequest.mockRejectedValueOnce(new Error("db down"));
      const res = await call("DELETE", "/api/friends/requests/req-1", undefined, authed());
      expect(res.status).toBe(500);
    });

    it("passes friend remove database errors to the error handler", async () => {
      friendState.pending = null;
      mockDb.removeFriend.mockRejectedValueOnce(new Error("db down"));
      const res = await call("DELETE", "/api/friends/friend-2", undefined, authed());
      expect(res.status).toBe(500);
    });

    it("passes exercise list database errors to the error handler", async () => {
      mockDb.getExercises.mockRejectedValueOnce(new Error("db down"));
      const res = await call("GET", "/api/exercises");
      expect(res.status).toBe(500);
    });

    it("passes exercise create database errors to the error handler", async () => {
      mockDb.createExercise.mockRejectedValueOnce(new Error("db down"));
      const res = await call("POST", "/api/exercises", { name: "Squat", category: "legs", target: "quads" }, authed());
      expect(res.status).toBe(500);
    });

    it("passes exercise read database errors to the error handler", async () => {
      mockDb.getExercise.mockRejectedValueOnce(new Error("db down"));
      const res = await call("GET", "/api/exercises/ex-1");
      expect(res.status).toBe(500);
    });

    it("passes exercise update database errors to the error handler", async () => {
      mockDb.updateExercise.mockRejectedValueOnce(new Error("db down"));
      const res = await call("PUT", "/api/exercises/ex-1", { name: "Squat" }, authed());
      expect(res.status).toBe(500);
    });

    it("passes exercise delete database errors to the error handler", async () => {
      mockDb.deleteExercise.mockRejectedValueOnce(new Error("db down"));
      const res = await call("DELETE", "/api/exercises/ex-1", undefined, authed());
      expect(res.status).toBe(500);
    });

    it("passes media save database errors to the error handler", async () => {
      mockDb.createMedia.mockRejectedValueOnce(new Error("db down"));
      const res = await fetch(`${baseUrl}/api/media`, {
        method: "POST",
        headers: { ...authed(), "content-type": "image/gif" },
        body: GIF_BYTES,
      });
      expect(res.status).toBe(500);
    });

    it("passes media read database errors to the error handler", async () => {
      mockDb.getMedia.mockRejectedValueOnce(new Error("db down"));
      const res = await call("GET", "/api/media/media-1");
      expect(res.status).toBe(500);
    });

    it("passes workout list database errors to the error handler", async () => {
      mockDb.listWorkoutLists.mockRejectedValueOnce(new Error("db down"));
      const res = await call("GET", "/api/workoutlists", undefined, authed());
      expect(res.status).toBe(500);
    });

    it("passes workout list create database errors to the error handler", async () => {
      mockDb.createWorkoutList.mockRejectedValueOnce(new Error("db down"));
      const res = await call("POST", "/api/workoutlists", { name: "Push" }, authed());
      expect(res.status).toBe(500);
    });

    it("passes workout list rename database errors to the error handler", async () => {
      mockDb.renameWorkoutList.mockRejectedValueOnce(new Error("db down"));
      const res = await call("PUT", "/api/workoutlists/wl-1", { name: "Push" }, authed());
      expect(res.status).toBe(500);
    });

    it("passes workout list delete database errors to the error handler", async () => {
      mockDb.deleteWorkoutList.mockRejectedValueOnce(new Error("db down"));
      const res = await call("DELETE", "/api/workoutlists/wl-1", undefined, authed());
      expect(res.status).toBe(500);
    });

    it("passes workout list exercise add database errors to the error handler", async () => {
      mockDb.addExerciseToList.mockRejectedValueOnce(new Error("db down"));
      const res = await call("POST", "/api/workoutlists/wl-1/exercises", { exerciseId: "ex-1" }, authed());
      expect(res.status).toBe(500);
    });

    it("passes workout list exercise remove database errors to the error handler", async () => {
      mockDb.removeExerciseFromList.mockRejectedValueOnce(new Error("db down"));
      const res = await call("DELETE", "/api/workoutlists/wl-1/exercises/ex-1", undefined, authed());
      expect(res.status).toBe(500);
    });

    it("passes workout list reorder database errors to the error handler", async () => {
      mockDb.reorderListExercises.mockRejectedValueOnce(new Error("db down"));
      const res = await call("PUT", "/api/workoutlists/wl-1/exercises/reorder", { order: ["ex-1"] }, authed());
      expect(res.status).toBe(500);
    });

    it("stores RIR and prescribed-set exercise settings", async () => {
      mockDb.updateExerciseSettings.mockResolvedValueOnce({ id: "wl-1", exercises: [] });
      const res = await call("PUT", "/api/workoutlists/wl-1/exercises/ex-1", { rirEnabled: true, prescribedSets: 3 }, authed());
      expect(res.status).toBe(200);
      expect(mockDb.updateExerciseSettings).toHaveBeenCalledWith(USER_ID, "wl-1", "ex-1", { rirEnabled: true, prescribedSets: 3 });
    });

    it("passes exercise settings database errors to the error handler", async () => {
      mockDb.updateExerciseSettings.mockRejectedValueOnce(new Error("db down"));
      const res = await call("PUT", "/api/workoutlists/wl-1/exercises/ex-1", { restSecs: 60 }, authed());
      expect(res.status).toBe(500);
    });

    it("passes session create database errors to the error handler", async () => {
      mockDb.createSession.mockRejectedValueOnce(new Error("db down"));
      const res = await call("POST", "/api/workoutlists/wl-1/sessions", undefined, authed());
      expect(res.status).toBe(500);
    });

    it("passes list session database errors to the error handler", async () => {
      mockDb.listSessionsForList.mockRejectedValueOnce(new Error("db down"));
      const res = await call("GET", "/api/workoutlists/wl-1/sessions", undefined, authed());
      expect(res.status).toBe(500);
    });

    it("passes all session database errors to the error handler", async () => {
      mockDb.listAllSessionsForUser.mockRejectedValueOnce(new Error("db down"));
      const res = await call("GET", "/api/sessions", undefined, authed());
      expect(res.status).toBe(500);
    });

    it("passes session read database errors to the error handler", async () => {
      mockDb.getOwnedSession.mockRejectedValueOnce(new Error("db down"));
      const res = await call("GET", "/api/sessions/sess-1", undefined, authed());
      expect(res.status).toBe(500);
    });

    it("passes session delete database errors to the error handler", async () => {
      mockDb.deleteSession.mockRejectedValueOnce(new Error("db down"));
      const res = await call("DELETE", "/api/sessions/sess-1", undefined, authed());
      expect(res.status).toBe(500);
    });

    it("passes list session delete database errors to the error handler", async () => {
      mockDb.deleteSessionsForList.mockRejectedValueOnce(new Error("db down"));
      const res = await call("DELETE", "/api/workoutlists/wl-1/sessions", undefined, authed());
      expect(res.status).toBe(500);
    });

    it("passes a PK match list error with an unknown code to the error handler", async () => {
      mockDb.listPkMatches.mockRejectedValueOnce(Object.assign(new Error("mystery"), { code: "MYSTERY" }));
      const res = await call("GET", "/api/pk/matches", undefined, authed());
      expect(res.status).toBe(500);
    });

    it("passes a PK match read error to the error handler", async () => {
      mockDb.getPkMatch.mockRejectedValueOnce(new Error("db down"));
      const res = await call("GET", "/api/pk/matches/pk-1", undefined, authed());
      expect(res.status).toBe(500);
    });

    it("passes a PK match delete error to the error handler", async () => {
      mockDb.deletePkMatchForUser.mockRejectedValueOnce(new Error("db down"));
      const res = await call("DELETE", "/api/pk/matches/pk-1", undefined, authed());
      expect(res.status).toBe(500);
    });

    it("passes a PK match respond error to the error handler", async () => {
      mockDb.respondPkMatch.mockRejectedValueOnce(new Error("db down"));
      const res = await call("POST", "/api/pk/matches/pk-1/respond", { accept: true }, authed());
      expect(res.status).toBe(500);
    });

    it("passes a PK match cancel error to the error handler", async () => {
      mockDb.cancelPkMatch.mockRejectedValueOnce(new Error("db down"));
      const res = await call("POST", "/api/pk/matches/pk-1/cancel", undefined, authed());
      expect(res.status).toBe(500);
    });

    it("passes a PK exercise propose error to the error handler", async () => {
      mockDb.proposePkExercise.mockRejectedValueOnce(new Error("db down"));
      const res = await call("POST", "/api/pk/matches/pk-1/exercises", { exerciseId: "ex-1" }, authed());
      expect(res.status).toBe(500);
    });

    it("passes a PK exercise respond error to the error handler", async () => {
      mockDb.respondPkExercise.mockRejectedValueOnce(new Error("db down"));
      const res = await call("POST", "/api/pk/matches/pk-1/exercises/prop-1/respond", { approve: true }, authed());
      expect(res.status).toBe(500);
    });

    it("passes a PK ready error to the error handler", async () => {
      mockDb.readyPkMatch.mockRejectedValueOnce(new Error("db down"));
      const res = await call("POST", "/api/pk/matches/pk-1/ready", undefined, authed());
      expect(res.status).toBe(500);
    });

    it("passes a PK finish error to the error handler", async () => {
      mockDb.finishPkMatch.mockRejectedValueOnce(new Error("db down"));
      const res = await call("POST", "/api/pk/matches/pk-1/finish", { sessionId: "sess-1" }, authed());
      expect(res.status).toBe(500);
    });

    it("passes a throw create error to the error handler", async () => {
      mockDb.createThrow.mockRejectedValueOnce(new Error("db down"));
      const res = await call("POST", "/api/throws", { toUserId: "friend-2" }, authed());
      expect(res.status).toBe(500);
    });

    it("passes a throw inbox error to the error handler", async () => {
      mockDb.listThrowInbox.mockRejectedValueOnce(new Error("db down"));
      const res = await call("GET", "/api/throws/inbox", undefined, authed());
      expect(res.status).toBe(500);
    });

    it("passes a points read error to the error handler", async () => {
      mockDb.getPointsState.mockRejectedValueOnce(new Error("db down"));
      const res = await call("GET", "/api/points", undefined, authed());
      expect(res.status).toBe(500);
    });

    it("passes a throw played error to the error handler", async () => {
      mockDb.markThrowPlayed.mockRejectedValueOnce(new Error("db down"));
      const res = await call("POST", "/api/throws/t-1/played", undefined, authed());
      expect(res.status).toBe(500);
    });

    it("passes a realtime ticket error to the error handler", async () => {
      mockDb.createRealtimeTicket.mockRejectedValueOnce(new Error("db down"));
      const res = await call("GET", "/api/realtime/ticket", undefined, authed());
      expect(res.status).toBe(500);
    });
  });

  describe("remaining coverage paths", () => {
    it("handles non-object thrown values and empty profile errors", async () => {
      mockDb.updateUserProfile.mockRejectedValueOnce("plain failure");
      const res = await call("PUT", "/api/auth/profile", { name: "Alex" }, authed());
      expect(res.status).toBe(500);
    });

    it("uses defaults in feature errors without details", async () => {
      mockDb.createThrow.mockRejectedValueOnce({ code: "INCOMPLETE_SETS" });
      const res = await call("POST", "/api/throws", { toUserId: "friend-2" }, authed());
      expect(res.status).toBe(400);
      await expect(res.json()).resolves.toEqual({
        error: "",
        code: "INCOMPLETE_SETS",
        incompleteCount: 0,
        incompleteIds: [],
      });
    });

    it("handles a questionnaire error without a message", async () => {
      mockDb.updateUserProfile.mockResolvedValueOnce({ id: USER_ID });
      mockDb.saveQuestionnaire.mockRejectedValueOnce(new Error(""));
      const res = await call("PUT", "/api/auth/questionnaire", { answers: { bodyweight: 80 } }, authed());
      expect(res.status).toBe(500);
    });

    it("rejects a media upload with no host header and no configured origin", async () => {
      vi.mocked(configuredApiOrigin).mockReturnValueOnce(null);
      const port = Number(new URL(baseUrl).port);
      const result = await new Promise<number>((resolve, reject) => {
        const socket = connect(port, "127.0.0.1", () => {
          socket.write(
            `POST /api/media HTTP/1.0\r\nAuthorization: Bearer ${bearer}\r\n`
            + `Content-Type: image/gif\r\nContent-Length: ${GIF_BYTES.length}\r\n\r\n`,
          );
          socket.write(GIF_BYTES);
        });
        let raw = "";
        socket.on("data", (chunk) => { raw += chunk.toString("latin1"); });
        socket.on("end", () => resolve(Number(raw.split(" ")[1] ?? 0)));
        socket.on("error", reject);
      });
      expect(result).toBe(500);
      expect(mockDb.createMedia).not.toHaveBeenCalled();
    });

    it("rejects a signup with a non-string email", async () => {
      const res = await call("POST", "/api/auth/signup", {
        email: 123,
        password: "secret12",
        name: "Sam",
        bodyweight: 80,
      }, await withCsrf());
      expect(res.status).toBe(400);
      await expect(res.json()).resolves.toEqual({ error: "Valid email is required" });
    });

    it("rejects login when the stored user has no password hash", async () => {
      mockDb.getUserByEmail.mockResolvedValueOnce(await userRow({ passwordHash: null }));
      const res = await call("POST", "/api/auth/login", { email: "a@example.com", password: "secret12" }, await withCsrf());
      expect(res.status).toBe(401);
    });

    it("logs in with a null friend code when the backfill returns nothing", async () => {
      mockDb.getUserByEmail.mockResolvedValueOnce(await userRow({ friendCode: null, name: null }));
      mockDb.ensureFriendCode.mockResolvedValueOnce(null);
      const res = await call("POST", "/api/auth/login", { email: "a@example.com", password: "secret12" }, await withCsrf());
      expect(res.status).toBe(200);
      const body = (await res.json()) as { user: { friendCode: unknown; name: unknown } };
      expect(body.user.friendCode).toBeNull();
      expect(body.user.name).toBeNull();
    });

    it("saves false and true profile boolean flags", async () => {
      mockDb.updateUserProfile.mockResolvedValueOnce({ id: USER_ID });
      const res = await call("PUT", "/api/auth/profile", {
        timerPlaySound: false,
        timerVibrate: true,
        timerFlash: false,
        showMuscleBubbles: true,
      }, authed());
      expect(res.status).toBe(200);
      expect(mockDb.updateUserProfile.mock.calls[0][1]).toMatchObject({
        timerPlaySound: 0,
        timerVibrate: 1,
        timerFlash: 0,
        showMuscleBubbles: 1,
      });
    });

    it("rejects an exercise with a non-string name", async () => {
      const res = await call("POST", "/api/exercises", { name: 42, category: "B", target: "C" }, authed());
      expect(res.status).toBe(400);
      await expect(res.json()).resolves.toEqual({ error: "name, category, and target are required" });
    });

    it("rejects an exercise update with a non-string name", async () => {
      const res = await call("PUT", "/api/exercises/ex-1", { name: 42 }, authed());
      expect(res.status).toBe(400);
      await expect(res.json()).resolves.toEqual({ error: "name is required" });
    });

    it("clears instructions when an update sends a non-string value", async () => {
      mockDb.updateExercise.mockResolvedValueOnce({ id: "ex-1" });
      const res = await call("PUT", "/api/exercises/ex-1", { instructions: 42 }, authed());
      expect(res.status).toBe(200);
      expect(mockDb.updateExercise).toHaveBeenCalledWith(USER_ID, "ex-1", { instructions: "" });
    });

    it("works without an edge cache binding", async () => {
      const holder = globalThis as unknown as { caches?: unknown };
      const savedCaches = holder.caches;
      holder.caches = {};
      try {
        vi.mocked(fetchSafe).mockResolvedValueOnce({
          ok: true,
          status: 200,
          arrayBuffer: async () => GIF_BYTES.buffer.slice(GIF_BYTES.byteOffset, GIF_BYTES.byteOffset + GIF_BYTES.byteLength),
        } as never);
        const res = await call("GET", `/api/gif-cover?url=${encodeURIComponent("https://cdn.example.com/no-cache.gif")}`, undefined, { "cf-connecting-ip": "203.0.113.9" });
        expect(res.status).toBe(200);
      } finally {
        if (savedCaches === undefined) delete holder.caches;
        else holder.caches = savedCaches;
      }
    });

    it("rejects a workout list with a non-string name on create and rename", async () => {
      const createRes = await call("POST", "/api/workoutlists", { name: 42 }, authed());
      expect(createRes.status).toBe(400);
      await expect(createRes.json()).resolves.toEqual({ error: "name is required" });
      const renameRes = await call("PUT", "/api/workoutlists/wl-1", { name: 42 }, authed());
      expect(renameRes.status).toBe(400);
      await expect(renameRes.json()).resolves.toEqual({ error: "name is required" });
    });

    it("reports a workout list conflict without an existing row", async () => {
      mockDb.createWorkoutList.mockRejectedValueOnce({ code: "WORKOUT_NAME_CONFLICT", message: "Taken" });
      const res = await call("POST", "/api/workoutlists", { name: "Push" }, authed());
      expect(res.status).toBe(409);
      await expect(res.json()).resolves.toEqual({ error: "Taken" });
    });

    it("reports a workout list rename conflict with default text", async () => {
      mockDb.renameWorkoutList.mockRejectedValueOnce({ code: "WORKOUT_NAME_CONFLICT" });
      const res = await call("PUT", "/api/workoutlists/wl-1", { name: "Push" }, authed());
      expect(res.status).toBe(409);
      await expect(res.json()).resolves.toEqual({ error: "A workout with this name already exists" });
    });

    it("rejects a non-array reorder list", async () => {
      const res = await call("PUT", "/api/workoutlists/wl-1/exercises/reorder", { order: "ex-1" }, authed());
      expect(res.status).toBe(400);
      await expect(res.json()).resolves.toEqual({ error: "order must be a non-empty array of exercise ids" });
    });

    it("passes empty-message errors to the error handler on settings and sets", async () => {
      mockDb.updateExerciseSettings.mockRejectedValueOnce(new Error(""));
      const settings = await call("PUT", "/api/workoutlists/wl-1/exercises/ex-1", { restSecs: 60 }, authed());
      expect(settings.status).toBe(500);

      mockDb.logSet.mockRejectedValueOnce(new Error(""));
      const log = await call("POST", "/api/sessions/sess-1/sets", { exerciseId: "ex-1", setNumber: 1 }, authed());
      expect(log.status).toBe(500);

      mockDb.updateSet.mockRejectedValueOnce(new Error(""));
      const update = await call("PUT", "/api/sessions/sess-1/sets/set-1", { reps: 5 }, authed());
      expect(update.status).toBe(500);
    });

    it("passes empty-message errors to the error handler on bodyweight routes", async () => {
      mockDb.updateSessionBodyweight.mockRejectedValueOnce(new Error(""));
      const session = await call("PUT", "/api/sessions/sess-1/bodyweight", { bodyweight: 80 }, authed());
      expect(session.status).toBe(500);

      mockDb.logWeighIn.mockRejectedValueOnce(new Error(""));
      const log = await call("POST", "/api/bodyweight", { weight: 80 }, authed());
      expect(log.status).toBe(500);

      mockDb.setTargetWeight.mockRejectedValueOnce(new Error(""));
      const goal = await call("PUT", "/api/bodyweight/goal", { targetWeight: 80 }, authed());
      expect(goal.status).toBe(500);
    });
  });

  describe("shared helper edge cases", () => {
    it("turns a missing stored row into a server error", async () => {
      mockDb.createPkMatch.mockResolvedValueOnce(null);
      const res = await call("POST", "/api/pk/matches", { friendId: "friend-2" }, authed());
      expect(res.status).toBe(500);
    });

    it("returns incomplete set details with a feature error", async () => {
      mockDb.createThrow.mockRejectedValueOnce(Object.assign(new Error("sets are not complete"), {
        code: "INCOMPLETE_SETS",
        incompleteCount: 2,
        incompleteIds: ["s-1", "s-2"],
      }));
      const res = await call("POST", "/api/throws", { toUserId: "friend-2" }, authed());
      expect(res.status).toBe(400);
      await expect(res.json()).resolves.toEqual({
        error: "sets are not complete",
        code: "INCOMPLETE_SETS",
        incompleteCount: 2,
        incompleteIds: ["s-1", "s-2"],
      });
    });

    it("reads the realtime binding when a broadcast starts", async () => {
      mockDb.createThrow.mockResolvedValueOnce({ id: "t-4", fromUserId: USER_ID, toUserId: "friend-2" });
      const seen: unknown[] = [];
      vi.mocked(broadcastRoom).mockImplementationOnce((runtimeEnv) => {
        seen.push(runtimeEnv?.PK_REALTIME);
      });
      const res = await call("POST", "/api/throws", { toUserId: "friend-2" }, authed());
      expect(res.status).toBe(201);
      expect(seen).toEqual([undefined]);
    });
  });

  describe("middleware, health and edge cache", () => {
    it("answers the health check", async () => {
      const res = await call("GET", "/api/health");
      expect(res.status).toBe(200);
      await expect(res.json()).resolves.toEqual({ ok: true });
    });

    it("adds CORS headers for an allowed origin and answers preflight", async () => {
      const saved = process.env.CORS_ORIGIN;
      process.env.CORS_ORIGIN = "https://app.example.com";
      try {
        const res = await call("GET", "/api/health", undefined, { Origin: "https://app.example.com/" });
        expect(res.headers.get("access-control-allow-origin")).toBe("https://app.example.com");
        expect(res.headers.get("access-control-allow-credentials")).toBe("true");
        expect(res.headers.get("access-control-allow-headers")).toBe("Content-Type, X-CSRF-Token, Authorization");
        expect(res.headers.get("access-control-allow-methods")).toBe("GET, POST, PUT, DELETE, OPTIONS");
        expect(res.headers.get("access-control-max-age")).toBe("600");
        const preflight = await call("OPTIONS", "/api/health", undefined, { Origin: "https://app.example.com" });
        expect(preflight.status).toBe(204);
      } finally {
        if (saved === undefined) delete process.env.CORS_ORIGIN;
        else process.env.CORS_ORIGIN = saved;
      }
    });

    it("rejects a media upload with no configured origin and a foreign host", async () => {
      vi.mocked(configuredApiOrigin).mockReturnValueOnce(null);
      const result = await new Promise<{ status: number; text: string }>((resolve, reject) => {
        const req = httpRequest(`${baseUrl}/api/media`, {
          method: "POST",
          headers: { ...authed(), host: "evil.example.com", "content-type": "image/gif" },
        }, (res) => {
          let text = "";
          res.on("data", (chunk) => { text += chunk; });
          res.on("end", () => resolve({ status: res.statusCode ?? 0, text }));
        });
        req.on("error", reject);
        req.end(GIF_BYTES);
      });
      expect(result.status).toBe(500);
      expect(JSON.parse(result.text)).toEqual({ error: "Internal server error" });
      expect(mockDb.createMedia).not.toHaveBeenCalled();
    });

    it("serves a cached cover from the edge cache and stores a new one", async () => {
      const store = new Map<string, Response>();
      const cache = {
        match: vi.fn(async (key: Request) => store.get(key.url)),
        put: vi.fn(async (key: Request, response: Response) => {
          store.set(key.url, response);
        }),
      };
      const holder = globalThis as unknown as { caches?: unknown };
      const savedCaches = holder.caches;
      holder.caches = { default: cache };
      try {
        const coverPath = `/api/gif-cover?url=${encodeURIComponent("https://cdn.example.com/cached.gif")}`;
        vi.mocked(fetchSafe).mockResolvedValueOnce({
          ok: true,
          status: 200,
          arrayBuffer: async () => GIF_BYTES.buffer.slice(GIF_BYTES.byteOffset, GIF_BYTES.byteOffset + GIF_BYTES.byteLength),
        } as never);
        const first = await call("GET", coverPath);
        expect(first.status).toBe(200);
        expect(cache.match).toHaveBeenCalledTimes(1);
        expect(cache.put).toHaveBeenCalledTimes(1);
        const second = await call("GET", coverPath);
        expect(second.status).toBe(200);
        expect(cache.match).toHaveBeenCalledTimes(2);
        expect(second.headers.get("content-type")).toBe("image/png");
        expect(second.headers.get("cache-control")).toBe("public, max-age=86400");
        expect(second.headers.get("content-length")).toBe("4");
        expect(Buffer.from(await second.arrayBuffer()).equals(Buffer.from([137, 80, 78, 71]))).toBe(true);
      } finally {
        if (savedCaches === undefined) delete holder.caches;
        else holder.caches = savedCaches;
      }
    });

    it("bounds the cover request limiter map", async () => {
      for (let i = 0; i < 1001; i += 1) {
        const ip = `10.${Math.floor(i / 256)}.${i % 256}.1`;
        const res = await call("GET", "/api/gif-cover", undefined, { "cf-connecting-ip": ip });
        expect(res.status).toBe(400);
      }
    });
  });

  describe("coded route errors", () => {
    const coded = (code: string) => Object.assign(new Error("coded failure"), { code });

    it("reuses an existing CSRF cookie", async () => {
      const first = await call("GET", "/api/auth/csrf");
      const { csrfToken } = (await first.json()) as { csrfToken: string };
      const second = await call("GET", "/api/auth/csrf", undefined, { Cookie: `fitplan_csrf=${csrfToken}` });
      expect(second.status).toBe(200);
      await expect(second.json()).resolves.toEqual({ csrfToken });
    });

    it("maps a coded PK match list error", async () => {
      mockDb.listPkMatches.mockRejectedValueOnce(coded("PK_FORBIDDEN"));
      const res = await call("GET", "/api/pk/matches", undefined, authed());
      expect(res.status).toBe(403);
      await expect(res.json()).resolves.toEqual({ error: "coded failure", code: "PK_FORBIDDEN" });
    });

    it("maps a coded PK match read error", async () => {
      mockDb.getPkMatch.mockRejectedValueOnce(coded("PK_NOT_FOUND"));
      const res = await call("GET", "/api/pk/matches/pk-1", undefined, authed());
      expect(res.status).toBe(404);
      await expect(res.json()).resolves.toEqual({ error: "coded failure", code: "PK_NOT_FOUND" });
    });

    it("maps a coded PK match delete error", async () => {
      mockDb.deletePkMatchForUser.mockRejectedValueOnce(coded("PK_INVALID_STATE"));
      const res = await call("DELETE", "/api/pk/matches/pk-1", undefined, authed());
      expect(res.status).toBe(409);
      await expect(res.json()).resolves.toEqual({ error: "coded failure", code: "PK_INVALID_STATE" });
    });

    it("maps a coded PK match respond error", async () => {
      mockDb.respondPkMatch.mockRejectedValueOnce(coded("PK_CONFLICT"));
      const res = await call("POST", "/api/pk/matches/pk-1/respond", { accept: true }, authed());
      expect(res.status).toBe(409);
      await expect(res.json()).resolves.toEqual({ error: "coded failure", code: "PK_CONFLICT" });
    });

    it("maps a coded PK match cancel error", async () => {
      mockDb.cancelPkMatch.mockRejectedValueOnce(coded("PK_BAD_REQUEST"));
      const res = await call("POST", "/api/pk/matches/pk-1/cancel", undefined, authed());
      expect(res.status).toBe(400);
      await expect(res.json()).resolves.toEqual({ error: "coded failure", code: "PK_BAD_REQUEST" });
    });

    it("maps a coded PK exercise propose error", async () => {
      mockDb.proposePkExercise.mockRejectedValueOnce(coded("PK_BAD_REQUEST"));
      const res = await call("POST", "/api/pk/matches/pk-1/exercises", { exerciseId: "ex-1" }, authed());
      expect(res.status).toBe(400);
      await expect(res.json()).resolves.toEqual({ error: "coded failure", code: "PK_BAD_REQUEST" });
    });

    it("maps a coded PK exercise respond error", async () => {
      mockDb.respondPkExercise.mockRejectedValueOnce(coded("PK_NOT_FOUND"));
      const res = await call("POST", "/api/pk/matches/pk-1/exercises/prop-1/respond", { approve: true }, authed());
      expect(res.status).toBe(404);
      await expect(res.json()).resolves.toEqual({ error: "coded failure", code: "PK_NOT_FOUND" });
    });

    it("maps a coded PK ready error", async () => {
      mockDb.readyPkMatch.mockRejectedValueOnce(coded("PK_INVALID_STATE"));
      const res = await call("POST", "/api/pk/matches/pk-1/ready", undefined, authed());
      expect(res.status).toBe(409);
      await expect(res.json()).resolves.toEqual({ error: "coded failure", code: "PK_INVALID_STATE" });
    });

    it("maps a coded PK finish error", async () => {
      mockDb.finishPkMatch.mockRejectedValueOnce(coded("PK_CONFLICT"));
      const res = await call("POST", "/api/pk/matches/pk-1/finish", { sessionId: "sess-1" }, authed());
      expect(res.status).toBe(409);
      await expect(res.json()).resolves.toEqual({ error: "coded failure", code: "PK_CONFLICT" });
    });

    it("maps a coded throw inbox error", async () => {
      mockDb.listThrowInbox.mockRejectedValueOnce(coded("PK_BAD_REQUEST"));
      const res = await call("GET", "/api/throws/inbox", undefined, authed());
      expect(res.status).toBe(400);
      await expect(res.json()).resolves.toEqual({ error: "coded failure", code: "PK_BAD_REQUEST" });
    });

    it("maps a coded throw played error", async () => {
      mockDb.markThrowPlayed.mockRejectedValueOnce(coded("PK_BAD_REQUEST"));
      const res = await call("POST", "/api/throws/t-1/played", undefined, authed());
      expect(res.status).toBe(400);
      await expect(res.json()).resolves.toEqual({ error: "coded failure", code: "PK_BAD_REQUEST" });
    });

    it("maps a coded realtime ticket error", async () => {
      mockDb.createRealtimeTicket.mockRejectedValueOnce(coded("PK_BAD_REQUEST"));
      const res = await call("GET", "/api/realtime/ticket", undefined, authed());
      expect(res.status).toBe(400);
      await expect(res.json()).resolves.toEqual({ error: "coded failure", code: "PK_BAD_REQUEST" });
    });
  });
});
