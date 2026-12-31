import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { deleteAccount, fetchMe, login, logout, saveQuestionnaire, signup, updateProfile } from "../auth";
import { getCsrfToken, setCsrfToken } from "../client";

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

describe("api auth", () => {
it("signs up and logs in with a user and CSRF token", async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ user: { id: "u1" }, csrfToken: "tok" }))
      .mockResolvedValueOnce(jsonResponse({ user: { id: "u1" }, csrfToken: "tok2" }));
    expect((await signup("sam@example.com", "secret")).user).toEqual({ id: "u1" });
    expect(getCsrfToken()).toBe("tok");
    expect((await login("sam@example.com", "secret")).user).toEqual({ id: "u1" });
    const [url, init] = lastCall();
    expect(url).toBe("/api/auth/login");
    expect(init?.body).toContain("sam@example.com");
  });

it("logs out and refreshes the CSRF token", async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ ok: true }))
      .mockResolvedValueOnce(jsonResponse({ csrfToken: "new" }));
    await logout();
    expect(getCsrfToken()).toBe("new");
  });

it("fetches the current user", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ user: { id: "u1" } }));
    expect((await fetchMe()).user).toEqual({ id: "u1" });
  });

it("refreshes CSRF when logout fails and rejects invalid users", async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ error: "Logout failed" }, 500))
      .mockResolvedValueOnce(jsonResponse({ csrfToken: "fresh" }));
    await expect(logout()).rejects.toThrow("Logout failed");
    expect(getCsrfToken()).toBe("fresh");

    fetchMock
      .mockResolvedValueOnce(jsonResponse({ user: {}, csrfToken: "t1" }))
      .mockResolvedValueOnce(jsonResponse({ user: null, csrfToken: "t2" }))
      .mockResolvedValueOnce(jsonResponse({ user: {} }));
    await expect(signup("a@b.com", "pw")).rejects.toThrow("Invalid account response");
    await expect(login("a@b.com", "pw")).rejects.toThrow("Invalid account response");
    await expect(fetchMe()).rejects.toThrow("Invalid account response");
  });

it("sends only defined profile fields", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ user: { id: "u1" } }));
    await updateProfile({ email: "a@b.com", name: null, theme: "forest" });
    const [, init] = lastCall();
    expect(JSON.parse(String(init?.body))).toEqual({ email: "a@b.com", name: null, theme: "forest" });
  });

it("sends every defined profile field and accepts an empty patch", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ user: { id: "u1" } }));
    await updateProfile({
      email: "a@b.com",
      gender: "male",
      name: "Ada",
      bodyweight: 70,
      bodyweightUnit: "kg",
      unit: "lbs",
      effortScale: "rpe",
      timerSound: "bell",
      timerPlaySound: true,
      timerVibrate: false,
      timerFlash: true,
      showMuscleBubbles: 1,
      memeMode: "cat",
      theme: "forest",
      language: "zh",
      schedule: { mode: "fixed" },
    });
    expect(JSON.parse(String(lastCall()[1]?.body))).toEqual({
      email: "a@b.com",
      gender: "male",
      name: "Ada",
      bodyweight: 70,
      bodyweightUnit: "kg",
      unit: "lbs",
      effortScale: "rpe",
      timerSound: "bell",
      timerPlaySound: true,
      timerVibrate: false,
      timerFlash: true,
      showMuscleBubbles: 1,
      memeMode: "cat",
      theme: "forest",
      language: "zh",
      schedule: { mode: "fixed" },
    });

    fetchMock.mockResolvedValueOnce(jsonResponse({ user: { id: "u1" } }));
    await updateProfile();
    expect(JSON.parse(String(lastCall()[1]?.body))).toEqual({});
  });

it("saves the questionnaire and deletes the account", async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ user: { id: "u1" } }))
      .mockResolvedValueOnce(jsonResponse({ ok: true }));
    await saveQuestionnaire({ goal: "build" });
    expect(JSON.parse(String(lastCall()[1]?.body))).toEqual({ answers: { goal: "build" } });
    await deleteAccount();
    expect(lastCall()[1]?.method).toBe("DELETE");
  });
  });
