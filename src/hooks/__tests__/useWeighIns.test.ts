import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useWeighIns } from "../useWeighIns";

import type {  User } from "../../types/index";

describe("useWeighIns (part 1)", () => {
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

type Handler = (url: string, init?: RequestInit) => Response | Promise<Response>;

const mockFetch = (handler: Handler) => {
  const fn = vi.fn<typeof fetch>(async (input, init) => handler(String(input), init));
  vi.stubGlobal("fetch", fn);
  return fn;
};

beforeEach(() => {
  vi.useRealTimers();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const weighArgs = (overrides: Record<string, unknown> = {}) => ({
  authenticated: true,
  view: "journal",
  setUser: vi.fn(),
  showError: vi.fn(),
  translate: vi.fn((key: string) => key),
  ...overrides,
});

const entry = (overrides: Record<string, unknown> = {}) => ({
  id: "w1",
  loggedAt: "2026-01-01T00:00:00Z",
  weight: 70,
  unit: "kg",
  ...overrides,
});

describe("useWeighIns fallbacks", () => {
  it("skips backfill without an id or bodyweight, and when history exists or is not an array", async () => {
    const fetchFn = mockFetch(() => json({}));
    const args = weighArgs({ view: "workouts" });
    const { result } = renderHook(() => useWeighIns(args));

    await act(async () => {
      await result.current.backfillWeighInHistory({ bodyweight: 70 } as never);
      await result.current.backfillWeighInHistory({ id: "u1", bodyweight: null } as never);
    });
    expect(fetchFn).not.toHaveBeenCalled();

    const historyFetch = mockFetch((url) => {
      if (url === "/api/bodyweight") return json([entry()]);
      return json({}, 404);
    });
    await act(async () => {
      await result.current.backfillWeighInHistory({ id: "u1", bodyweight: 70 } as User);
    });
    // A non-empty history stops the one-time migration before logging.
    expect(historyFetch).toHaveBeenCalledTimes(1);

    const second = renderHook(() => useWeighIns(weighArgs({ view: "workouts" })));
    const log = vi.fn();
    const secondArgs = weighArgs({ view: "workouts" });
    const third = renderHook(() => useWeighIns(secondArgs));
    mockFetch((url, init) => {
      if (url === "/api/bodyweight" && !init?.method) return json({ not: "an array" });
      if (url === "/api/bodyweight" && init?.method === "POST") {
        log();
        return json({ entry: entry({ id: "w2" }), user: undefined });
      }
      return json({}, 404);
    });
    await act(async () => {
      await third.result.current.backfillWeighInHistory({
        id: "u2",
        bodyweight: 80,
        bodyweightUnit: undefined,
      } as unknown as User);
    });
    expect(log).toHaveBeenCalled();
    expect(secondArgs.setUser).not.toHaveBeenCalled();
    expect(second.result.current.weighIns).toBeNull();
  });

  it("backfills once per user and updates the user", async () => {
    const id = "u-backfill";
    const updated = { id, bodyweight: 72 } as User;
    const post = vi.fn();
    mockFetch((url, init) => {
      if (url === "/api/bodyweight" && !init?.method) return json([]);
      if (url === "/api/bodyweight" && init?.method === "POST") {
        post();
        return json({ entry: entry(), user: updated });
      }
      return json({}, 404);
    });
    const args = weighArgs({ view: "workouts" });
    const { result } = renderHook(() => useWeighIns(args));
    await act(async () => {
      await result.current.backfillWeighInHistory({ id, bodyweight: 72, bodyweightUnit: "kg" } as User);
      await result.current.backfillWeighInHistory({ id, bodyweight: 72, bodyweightUnit: "kg" } as User);
    });
    expect(post).toHaveBeenCalledTimes(1);
    expect(args.setUser).toHaveBeenCalledWith(updated);
  });

  it("swallows backfill failures", async () => {
    mockFetch((url) => {
      if (url === "/api/bodyweight") return Promise.reject(new Error("offline"));
      return json({}, 404);
    });
    const args = weighArgs({ view: "workouts" });
    const { result } = renderHook(() => useWeighIns(args));
    await act(async () => {
      await result.current.backfillWeighInHistory({ id: "u1", bodyweight: 70 } as User);
    });
    expect(args.showError).not.toHaveBeenCalled();
  });

  it("loads journal weigh-ins, ignores non-arrays, reports load errors and skips when signed out", async () => {
    mockFetch((url) => {
      if (url === "/api/bodyweight") return json({ not: "an array" });
      return json({}, 404);
    });
    const { result } = renderHook(() => useWeighIns(weighArgs()));
    await waitFor(() => expect(result.current.weighIns).toEqual([]));

    mockFetch((url) => {
      if (url === "/api/bodyweight") return Promise.reject(new Error("down"));
      return json({}, 404);
    });
    renderHook(() => useWeighIns(weighArgs()));
    await waitFor(() => expect(console.error).toHaveBeenCalled());

    const fetchFn = mockFetch(() => json([]));
    renderHook(() => useWeighIns(weighArgs({ authenticated: false })));
    renderHook(() => useWeighIns(weighArgs({ view: "workouts" })));
    await act(async () => {
      await Promise.resolve();
    });
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it("ignores a weigh-in load that resolves after unmount", async () => {
    let resolveLoad: (r: Response) => void = () => {};
    mockFetch(() => new Promise<Response>((resolve) => { resolveLoad = resolve; }));
    const { unmount } = renderHook(() => useWeighIns(weighArgs()));
    unmount();
    await act(async () => {
      resolveLoad(json([entry()]));
      await Promise.resolve();
    });
  });

  it("logs a weigh-in without prior history and without an updated user", async () => {
    mockFetch((url, init) => {
      if (url === "/api/bodyweight" && init?.method === "POST") {
        return json({ entry: entry({ id: "w2" }), user: undefined });
      }
      return json({}, 404);
    });
    const args = weighArgs({ view: "workouts" });
    const { result } = renderHook(() => useWeighIns(args));
    await act(async () => {
      const saved = await result.current.handleLogWeighIn({ weight: 70, unit: "kg", loggedAt: "2026-01-02T00:00:00Z" });
      expect(saved).toMatchObject({ id: "w2" });
    });
    expect(args.setUser).not.toHaveBeenCalled();
    expect(result.current.weighIns?.map((w) => w.id)).toEqual(["w2"]);
  });

  it("reports log, delete and goal failures that carry a message", async () => {
    mockFetch((url, init) => {
      if (url === "/api/bodyweight" && init?.method === "POST") return json({ error: "log failed" }, 500);
      if (url.startsWith("/api/bodyweight/") && init?.method === "DELETE") return json({ error: "delete failed" }, 500);
      if (url === "/api/bodyweight/goal") return json({ error: "goal failed" }, 500);
      return json({}, 404);
    });
    const args = weighArgs({ view: "workouts" });
    const { result } = renderHook(() => useWeighIns(args));
    await act(async () => {
      await expect(result.current.handleLogWeighIn({ weight: 70 })).rejects.toThrow("log failed");
      await expect(result.current.handleDeleteWeighIn("w1")).rejects.toThrow("delete failed");
      await expect(result.current.handleSetTargetWeight(65)).rejects.toThrow("goal failed");
    });
    expect(args.showError).toHaveBeenCalledWith("log failed");
    expect(args.showError).toHaveBeenCalledWith("delete failed");
    expect(args.showError).toHaveBeenCalledWith("goal failed");
    expect(result.current.savingWeighIn).toBe(false);
  });

  it("logs an entry into an existing list in date order and updates the user", async () => {
    const updated = { id: "u1" } as User;
    const late = entry({ id: "w-late", loggedAt: "2026-03-01T00:00:00Z" });
    const early = entry({ id: "w-early", loggedAt: "2026-01-01T00:00:00Z" });
    const middle = entry({ id: "w-mid", loggedAt: "2026-02-01T00:00:00Z" });
    mockFetch((url, init) => {
      if (url === "/api/bodyweight" && !init?.method) return json([late, early]);
      if (url === "/api/bodyweight" && init?.method === "POST") return json({ entry: middle, user: updated });
      return json({}, 404);
    });
    const args = weighArgs();
    const { result } = renderHook(() => useWeighIns(args));
    await waitFor(() => expect(result.current.weighIns).toHaveLength(2));
    await act(async () => {
      const saved = await result.current.handleLogWeighIn({
        weight: 71,
        unit: "kg",
        loggedAt: "2026-02-01T00:00:00Z",
      });
      expect(saved).toEqual(middle);
    });
    expect(args.setUser).toHaveBeenCalledWith(updated);
    expect(result.current.weighIns?.map((w) => w.id)).toEqual(["w-early", "w-mid", "w-late"]);
  });

  it("deletes and sets the goal when the user changes, and deletes with no loaded list", async () => {
    const updated = { id: "u1", targetWeight: 65 } as User;
    mockFetch((url, init) => {
      if (url.startsWith("/api/bodyweight/") && init?.method === "DELETE") return json({ user: updated });
      if (url === "/api/bodyweight/goal") return json({ user: updated });
      return json({}, 404);
    });
    const args = weighArgs({ view: "workouts" });
    const { result } = renderHook(() => useWeighIns(args));
    expect(result.current.weighIns).toBeNull();
    await act(async () => {
      await result.current.handleDeleteWeighIn("w1");
    });
    expect(args.setUser).toHaveBeenCalledWith(updated);
    // Deleting with no loaded list falls back to an empty list.
    expect(result.current.weighIns).toEqual([]);
    await act(async () => {
      expect(await result.current.handleSetTargetWeight(65)).toEqual(updated);
    });
    expect(args.setUser).toHaveBeenCalledTimes(2);
    expect(result.current.savingWeighIn).toBe(false);
  });

  it("uses the translated fallback for log, delete and goal failures without a message", async () => {
    mockFetch((url, init) => {
      if (url === "/api/bodyweight" && init?.method === "POST") return Promise.reject(null);
      if (url.startsWith("/api/bodyweight/") && init?.method === "DELETE") return Promise.reject(null);
      if (url === "/api/bodyweight/goal") return Promise.reject(null);
      return json({}, 404);
    });
    const args = weighArgs({ view: "workouts" });
    const { result } = renderHook(() => useWeighIns(args));

    await act(async () => {
      await expect(result.current.handleLogWeighIn({ weight: 70 })).rejects.toBeNull();
      await expect(result.current.handleDeleteWeighIn("w1")).rejects.toBeNull();
      await expect(result.current.handleSetTargetWeight(65)).rejects.toBeNull();
    });
    expect(args.showError).toHaveBeenCalledWith("errors.logWeighIn");
    expect(args.showError).toHaveBeenCalledWith("errors.deleteWeighIn");
    expect(args.showError).toHaveBeenCalledWith("errors.saveGoal");
    expect(result.current.savingWeighIn).toBe(false);
    expect(result.current.weighIns).toBeNull();
  });

  it("keeps prior weigh-ins when delete and goal calls omit the updated user", async () => {
    mockFetch((url, init) => {
      if (url === "/api/bodyweight" && !init?.method) return json([entry(), entry({ id: "w2" })]);
      if (url.startsWith("/api/bodyweight/") && init?.method === "DELETE") return json({ user: null });
      if (url === "/api/bodyweight/goal") return json({ user: null });
      return json({}, 404);
    });
    const args = weighArgs();
    const { result } = renderHook(() => useWeighIns(args));
    await waitFor(() => expect(result.current.weighIns).toHaveLength(2));

    await act(async () => {
      await result.current.handleDeleteWeighIn("w1");
    });
    expect(result.current.weighIns?.map((w) => w.id)).toEqual(["w2"]);

    await act(async () => {
      expect(await result.current.handleSetTargetWeight(65)).toBeNull();
    });
    expect(args.setUser).not.toHaveBeenCalled();
  });
});
});

describe("useWeighIns (part 2)", () => {
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

type Handler = (url: string, init?: RequestInit) => Response | Promise<Response>;

const mockFetch = (handler: Handler) => {
  const fn = vi.fn<typeof fetch>(async (input, init) => handler(String(input), init));
  vi.stubGlobal("fetch", fn);
  return fn;
};

beforeEach(() => {
  vi.useRealTimers();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("useWeighIns", () => {
it("loads, logs, deletes and saves a target weight", async () => {
    const list = [{ id: "w1", loggedAt: "2026-01-01T00:00:00Z", weight: 70, unit: "kg" }];
    mockFetch((url, init) => {
      if (url === "/api/bodyweight" && !init?.method) return json(list);
      if (url === "/api/bodyweight" && init?.method === "POST") {
        return json({ entry: { id: "w2", loggedAt: "2026-01-02T00:00:00Z", weight: 69, unit: "kg" }, user: { id: "u1", targetWeight: 68 } });
      }
      if (url === "/api/bodyweight/w1" && init?.method === "DELETE") return json({ user: { id: "u1" } });
      if (url === "/api/bodyweight/goal") return json({ user: { id: "u1", targetWeight: 68 } });
      return json({}, 404);
    });
    const setUser = vi.fn();
    const showError = vi.fn();
    const translate = vi.fn((key: string) => key);
    const { result } = renderHook(() => useWeighIns({ authenticated: true, view: "journal", setUser, showError, translate }));
    await waitFor(() => expect(result.current.weighIns).toHaveLength(1));
    await act(async () => {
      await result.current.handleLogWeighIn({ weight: 69, unit: "kg", loggedAt: "2026-01-02T00:00:00Z" });
    });
    expect(result.current.weighIns).toHaveLength(2);
    expect(setUser).toHaveBeenCalled();
    await act(async () => {
      await result.current.handleDeleteWeighIn("w1");
    });
    expect(result.current.weighIns?.map((w) => w.id)).toEqual(["w2"]);
    await act(async () => {
      await result.current.handleSetTargetWeight(68);
    });
    expect(result.current.savingWeighIn).toBe(false);
  });

it("backfills weigh-in history once for users with bodyweight", async () => {
    const fetchFn = mockFetch((url, init) => {
      if (url === "/api/bodyweight" && !init?.method) return json([]);
      if (url === "/api/bodyweight" && init?.method === "POST") return json({ entry: { id: "w1" }, user: { id: "u1" } });
      return json({}, 404);
    });
    const setUser = vi.fn();
    const { result } = renderHook(() => useWeighIns({
      authenticated: true,
      view: "workouts",
      setUser,
      showError: vi.fn(),
      translate: vi.fn((k: string) => k),
    }));
    await act(async () => {
      await result.current.backfillWeighInHistory({ id: "u1", bodyweight: 70, bodyweightUnit: "kg" } as never);
      await result.current.backfillWeighInHistory({ id: "u1", bodyweight: 70, bodyweightUnit: "kg" } as never);
    });
    expect(setUser).toHaveBeenCalled();
    expect(fetchFn).toHaveBeenCalledWith("/api/bodyweight", expect.objectContaining({ method: "POST" }));
  });

it("shows an error when a weigh-in save fails", async () => {
    mockFetch(() => json({ error: "Save failed" }, 500));
    const showError = vi.fn();
    const { result } = renderHook(() => useWeighIns({
      authenticated: true,
      view: "workouts",
      setUser: vi.fn(),
      showError,
      translate: vi.fn((k: string) => k),
    }));
    await act(async () => {
      await expect(result.current.handleLogWeighIn({ weight: 70 })).rejects.toThrow();
    });
    expect(showError).toHaveBeenCalledWith("Save failed");
  });

it("skips backfill when history exists and handles backfill fallbacks", async () => {
    const setUser = vi.fn();
    const common = {
      authenticated: true,
      view: "workouts",
      setUser,
      showError: vi.fn(),
      translate: vi.fn((k: string) => k),
    };

    // Existing history stops the backfill before any write.
    const existingFetch = mockFetch((url, init) => {
      if (url === "/api/bodyweight" && !init?.method) return json([{ id: "w0" }]);
      return json({}, 404);
    });
    const existing = renderHook(() => useWeighIns(common));
    await act(async () => {
      await existing.result.current.backfillWeighInHistory({ id: "u4", bodyweight: 70 } as never);
    });
    expect(existingFetch.mock.calls.filter(([, init]) => init?.method === "POST")).toHaveLength(0);
    expect(setUser).not.toHaveBeenCalled();

    // A missing unit falls back to kg and a missing user is not saved.
    const postBodies: Array<Record<string, unknown>> = [];
    mockFetch((url, init) => {
      if (url === "/api/bodyweight" && !init?.method) return json([]);
      if (url === "/api/bodyweight" && init?.method === "POST") {
        postBodies.push(JSON.parse(String(init.body)));
        return json({ entry: { id: "w9" }, user: null });
      }
      return json({}, 404);
    });
    const missing = renderHook(() => useWeighIns(common));
    await act(async () => {
      await missing.result.current.backfillWeighInHistory({ id: "u5", bodyweight: 80 } as never);
    });
    expect(postBodies[0]).toMatchObject({ weight: 80, unit: "kg" });
    expect(setUser).not.toHaveBeenCalled();

    // Backfill failures are logged and do not throw.
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    mockFetch(() => Promise.reject({ status: 500 }));
    const failing = renderHook(() => useWeighIns(common));
    await act(async () => {
      await failing.result.current.backfillWeighInHistory({ id: "u6", bodyweight: 70 } as never);
    });
    expect(errorSpy).toHaveBeenCalledWith("Failed to backfill weigh-in history", { status: 500 });
    errorSpy.mockRestore();
  });

it("handles non-array and failed weigh-in loads", async () => {
    mockFetch(() => json({}));
    const setUser = vi.fn();
    const showError = vi.fn();
    const translate = vi.fn((k: string) => k);
    const nonArray = renderHook(() =>
      useWeighIns({ authenticated: true, view: "journal", setUser, showError, translate }),
    );
    await waitFor(() => expect(nonArray.result.current.weighIns).toEqual([]));

    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    mockFetch(() => Promise.reject({ status: 500 }));
    renderHook(() =>
      useWeighIns({ authenticated: true, view: "journal", setUser, showError, translate }),
    );
    await waitFor(() => expect(errorSpy).toHaveBeenCalledWith("Failed to load weigh-ins", { status: 500 }));
    expect(showError).not.toHaveBeenCalled();
    errorSpy.mockRestore();
  });

it("ignores a weigh-in list that resolves after unmount", async () => {
    let resolveFetch: ((response: Response) => void) | undefined;
    mockFetch(() => new Promise<Response>((resolve) => {
      resolveFetch = resolve;
    }));
    const { result, unmount } = renderHook(() =>
      useWeighIns({
        authenticated: true,
        view: "journal",
        setUser: vi.fn(),
        showError: vi.fn(),
        translate: vi.fn((k: string) => k),
      }),
    );
    unmount();
    await act(async () => {
      resolveFetch?.(json([{ id: "late", loggedAt: "2026-01-01T00:00:00Z", weight: 70, unit: "kg" }]));
      await Promise.resolve();
    });
    expect(result.current.weighIns).toBeNull();
  });

it("handles weigh-in mutation fallbacks and errors", async () => {
    const setUser = vi.fn();
    const showError = vi.fn();
    const translate = vi.fn((k: string) => k);
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const args = { authenticated: true, view: "workouts", setUser, showError, translate };

    mockFetch((url, init) => {
      if (url === "/api/bodyweight" && init?.method === "POST") {
        return json({ entry: { id: "w3", loggedAt: "2026-01-03T00:00:00Z", weight: 70, unit: "kg" } });
      }
      if (url === "/api/bodyweight/w3" && init?.method === "DELETE") return json({});
      if (url === "/api/bodyweight/goal") return json({});
      return json({}, 404);
    });
    const { result } = renderHook(() => useWeighIns(args));
    await act(async () => {
      await result.current.handleLogWeighIn({ weight: 70, unit: "kg" });
    });
    expect(result.current.weighIns?.map((w) => w.id)).toEqual(["w3"]);
    expect(setUser).not.toHaveBeenCalled();
    await act(async () => {
      await expect(result.current.handleDeleteWeighIn("w3")).resolves.toBeUndefined();
    });
    expect(result.current.weighIns).toEqual([]);
    await act(async () => {
      await expect(result.current.handleSetTargetWeight(65)).resolves.toBeUndefined();
    });
    expect(setUser).not.toHaveBeenCalled();

    // A fresh hook has no list yet, and deletes work from a null list too.
    mockFetch((url) => {
      if (url === "/api/bodyweight/w4") return json({ user: null });
      return json({}, 404);
    });
    const fresh = renderHook(() => useWeighIns(args));
    await act(async () => {
      await expect(fresh.result.current.handleDeleteWeighIn("w4")).resolves.toBeUndefined();
    });
    expect(fresh.result.current.weighIns).toEqual([]);

    // Missing server messages use the translated fallback and rethrow.
    mockFetch(() => Promise.reject({ status: 500 }));
    const failing = renderHook(() => useWeighIns(args));
    await act(async () => {
      await expect(failing.result.current.handleLogWeighIn({ weight: 70 })).rejects.toEqual({ status: 500 });
    });
    expect(showError).toHaveBeenLastCalledWith("errors.logWeighIn");
    await act(async () => {
      await expect(failing.result.current.handleDeleteWeighIn("w5")).rejects.toEqual({ status: 500 });
    });
    expect(showError).toHaveBeenLastCalledWith("errors.deleteWeighIn");
    await act(async () => {
      await expect(failing.result.current.handleSetTargetWeight(60)).rejects.toEqual({ status: 500 });
    });
    expect(showError).toHaveBeenLastCalledWith("errors.saveGoal");
    errorSpy.mockRestore();
  });
  });
});
