import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { setCsrfToken } from "../client";
import { createExercise, deleteExercise, fetchExercise, fetchExercisePage, fetchExercises, gifCoverUrl, updateExercise, uploadExerciseGif } from "../exercises";

describe("exercises (part 1)", () => {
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

describe("api exercises", () => {
it("fetches the exercise list and its public/custom scopes", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse([{ id: "1", name: "Bench" }]));
    expect(await fetchExercises()).toHaveLength(1);
    expect(lastCall()[0]).toBe("/api/exercises");
    fetchMock.mockResolvedValueOnce(jsonResponse([{ id: "1", name: "Bench" }]));
    expect(await fetchExercises({ publicOnly: true })).toHaveLength(1);
    expect(lastCall()[0]).toBe("/api/exercises?public=1");
    fetchMock.mockResolvedValueOnce(jsonResponse([{ id: "2", name: "Custom" }]));
    expect(await fetchExercises({ customOnly: true })).toHaveLength(1);
    expect(lastCall()[0]).toBe("/api/exercises?custom=1");
  });

it("builds a paginated query with filters", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ items: [{ id: "1" }], total: 10, hasMore: true }));
    const page = await fetchExercisePage({ target: "chest", difficulty: 2, custom: true, limit: 20, offset: 40 });
    expect(page.total).toBe(10);
    expect(page.hasMore).toBe(true);
    const url = String(lastCall()[0]);
    expect(url).toContain("target=chest");
    expect(url).toContain("difficulty=2");
    expect(url).toContain("custom=1");
    expect(url).toContain("limit=20");
    expect(url).toContain("offset=40");
  });

it("validates exercise page responses", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ nope: true }));
    await expect(fetchExercisePage()).rejects.toThrow("Invalid exercise page response");
    fetchMock.mockResolvedValueOnce(jsonResponse({ items: [{ id: "1" }], total: "bad" }));
    const page = await fetchExercisePage();
    expect(page.total).toBe(1);
  });

it("fetches one exercise and validates it", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ id: "1", name: "Bench" }));
    expect((await fetchExercise(1)).name).toBe("Bench");
    fetchMock.mockResolvedValueOnce(jsonResponse({ name: "Bad" }));
    await expect(fetchExercise(1)).rejects.toThrow("Invalid exercise response");
  });

it("creates, updates and deletes custom exercises", async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ id: "c1" }))
      .mockResolvedValueOnce(jsonResponse({ id: "c1" }))
      .mockResolvedValueOnce(jsonResponse({ ok: true }));
    await createExercise({ name: "Mine", category: "chest" });
    await updateExercise("c1", { name: "Mine 2" });
    await deleteExercise("c1");
    expect(lastCall()[1]?.method).toBe("DELETE");
  });

it("builds gif cover URLs", () => {
    expect(gifCoverUrl("https://example.com/a.gif")).toBe("/api/gif-cover?url=https%3A%2F%2Fexample.com%2Fa.gif");
  });

it("uploads a GIF and handles upload errors", async () => {
    const file = new File(["gif"], "a.gif", { type: "image/gif" });
    fetchMock.mockResolvedValueOnce(jsonResponse({ id: "m1", url: "/api/media/m1" }));
    expect(await uploadExerciseGif(file)).toEqual({ id: "m1", url: "/api/media/m1" });
    fetchMock.mockResolvedValueOnce(jsonResponse({ error: "Too large" }, 413));
    await expect(uploadExerciseGif(file)).rejects.toMatchObject({ message: "Too large", status: 413 });
    fetchMock.mockResolvedValueOnce(new Response("nope", { status: 500 }));
    await expect(uploadExerciseGif(file)).rejects.toMatchObject({ message: "Upload failed (500)" });
    fetchMock.mockResolvedValueOnce(jsonResponse({ error: "Unauthorized" }, 401));
    await expect(uploadExerciseGif(file)).rejects.toMatchObject({ status: 401 });
  });
  });
});

describe("exercises (part 2)", () => {
describe("api client coverage edges", () => {
afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    vi.resetModules();
  });

it("uploads gifs with default content type and missing error message", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({}), { status: 500 })));
    const file = new File(["x"], "a.gif", { type: "" });
    await expect(uploadExerciseGif(file)).rejects.toThrow("Upload failed (500)");
  });
  });
});
