import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach,beforeEach, describe, expect, it, vi } from "vitest";

import { useAccountActions } from "../useAccountActions";

import { PRESETS } from "../../lib/presets";

import type { Exercise, WorkoutList } from "../../types/index"

const api = vi.hoisted(() => ({
  updateProfile: vi.fn(),
  saveQuestionnaire: vi.fn(),
  deleteAccount: vi.fn(),
  fetchExercises: vi.fn(),
  fetchWorkoutLists: vi.fn(),
  createWorkoutListWithExercises: vi.fn(),
  addExerciseToList: vi.fn(),
  removeExerciseFromList: vi.fn(),
  reorderWorkoutListExercises: vi.fn(),
  updateWorkoutExerciseSettings: vi.fn(),
}));

const catalog = [
  { id: "1", name: "barbell bench press", category: "chest", target: "chest", equipment: "barbell" },
] as Exercise[];

const accountArgs = (overrides: Record<string, unknown> = {}) => ({
  setUser: vi.fn(),
  exercises: catalog,
  language: "en",
  setView: vi.fn(),
  setSelectedExercise: vi.fn(),
  listsGenerationRef: { current: 0 },
  setWorkoutLists: vi.fn(),
  showError: vi.fn(),
  translate: vi.fn((key: string) => key),
  backfillWeighInHistory: vi.fn(async () => undefined),
  handleLogout: vi.fn(),
  authMode: "login",
  setAuthMode: vi.fn(),
  ...overrides,
});

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

type Handler = (url: string, init?: RequestInit) => Response | Promise<Response>;

const mockFetch = (handler: Handler) => {
  const fn = vi.fn<typeof fetch>(async (input, init) => handler(String(input), init));
  vi.stubGlobal("fetch", fn);
  return fn;
};

const catalog_23 = [...new Set(PRESETS.flatMap((p) => p.slots.map((s) => s.exercise)))].map(
  (name, index) =>
    ({ id: String(index + 1), name, category: "chest", target: "chest", equipment: "barbell", difficulty: 2 }) as Exercise,
);

const accountArgs_24 = (overrides: Record<string, unknown> = {}) => ({
  setUser: vi.fn(),
  exercises: catalog_23,
  language: "en",
  setView: vi.fn(),
  setSelectedExercise: vi.fn(),
  listsGenerationRef: { current: 0 },
  setWorkoutLists: vi.fn(),
  showError: vi.fn(),
  translate: vi.fn((key: string) => key),
  backfillWeighInHistory: vi.fn(async () => undefined),
  handleLogout: vi.fn(),
  authMode: "login",
  setAuthMode: vi.fn(),
  ...overrides,
});

const json_25 = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

type Handler_26 = (url: string, init?: RequestInit) => Response | Promise<Response>;

const mockFetch_27 = (handler: Handler_26) => {
  const fn = vi.fn<typeof fetch>(async (input, init) => handler(String(input), init));
  vi.stubGlobal("fetch", fn);
  return fn;
};

const catalog_28 = [...new Set(PRESETS.flatMap((p) => p.slots.map((s) => s.exercise)))].map(
  (name, index) => ({ id: String(index + 1), name, category: "chest", target: "chest", equipment: "barbell", difficulty: 2 }) as Exercise,
);

const api_30 = vi.hoisted(() => ({
  updateProfile: vi.fn<(payload?: Record<string, unknown>) => Promise<{ user: unknown }>>(),
  saveQuestionnaire: vi.fn<(answers: unknown) => Promise<{ user: unknown }>>(),
  deleteAccount: vi.fn<() => Promise<void>>(),
  fetchExercises: vi.fn<() => Promise<Exercise[]>>(),
  fetchWorkoutLists: vi.fn<() => Promise<WorkoutList[]>>(),
  createWorkoutListWithExercises: vi.fn<(name: string, exercises: unknown[]) => Promise<WorkoutList>>(),
  addExerciseToList: vi.fn<(listId: unknown, exerciseId: unknown) => Promise<WorkoutList | null>>(),
  removeExerciseFromList: vi.fn<(listId: unknown, exerciseId: unknown) => Promise<WorkoutList | null>>(),
  reorderWorkoutListExercises: vi.fn<(listId: unknown, order: unknown[]) => Promise<unknown>>(),
  updateWorkoutExerciseSettings: vi.fn<(listId: unknown, exerciseId: unknown, settings: unknown) => Promise<WorkoutList | null>>(),
}));

const catalog_31 = [
  { id: "1", name: "barbell bench press", category: "chest", target: "chest", equipment: "barbell" },
  { id: "2", name: "push-up", category: "chest", target: "chest", equipment: "bodyweight" },
] as Exercise[];

const accountArgs_32 = () => ({
  setUser: vi.fn(),
  exercises: catalog_31,
  language: "en",
  setView: vi.fn(),
  setSelectedExercise: vi.fn(),
  listsGenerationRef: { current: 0 },
  setWorkoutLists: vi.fn(),
  showError: vi.fn(),
  translate: vi.fn((key: string) => key),
  backfillWeighInHistory: vi.fn(async () => undefined),
  handleLogout: vi.fn(),
  authMode: "login",
  setAuthMode: vi.fn(),
});

const makeList = (overrides: Partial<WorkoutList> = {}): WorkoutList =>
  ({
    id: "l1",
    name: "Push",
    exercises: [
      { id: "e1", name: "A", restSecs: 30 },
      { id: "e2", name: "B", restSecs: 60 },
    ],
    ...overrides,
  }) as unknown as WorkoutList;

const __activePiece = vi.hoisted(() => ({ value: 0 }));

vi.mock("../../lib/index", async (importOriginal) => {
  const actual = await importOriginal<Record<PropertyKey, unknown>>();
  const variants: Array<((io: typeof importOriginal) => Promise<Record<PropertyKey, unknown>>) | null> = [async (io) => { const fn = async (importOriginal: typeof io) => {
  const actual = await importOriginal<typeof import("../../lib/index")>();
  return { ...actual, ...api };
}; return typeof fn === "function" ? await (fn as unknown as (arg?: unknown) => Record<PropertyKey, unknown>)(io) : fn; },
    null,
    null,
    async (io) => { const fn = async (importOriginal: typeof io) => {
  const actual = await importOriginal<typeof import("../../lib/index")>();
  return { ...actual, ...api_30 };
}; return typeof fn === "function" ? await (fn as unknown as (arg?: unknown) => Record<PropertyKey, unknown>)(io) : fn; }];
  const providers = await Promise.all([
    (variants[0] ? await variants[0](importOriginal) : null),
    (variants[1] ? await variants[1](importOriginal) : null),
    (variants[2] ? await variants[2](importOriginal) : null),
    (variants[3] ? await variants[3](importOriginal) : null)
  ]);
  const getProvider = () => {
    if (__activePiece.value === 0) return providers[0] ?? actual;
    if (__activePiece.value === 1 || __activePiece.value === 2) return actual;
    return providers[3] ?? actual;
  };
  return new Proxy({} as Record<PropertyKey, unknown>, {
    get: (_t, prop) => {
      const p = getProvider();
      if (p != null && prop in p) return p[prop];
      return actual == null ? undefined : actual[prop];
    },
    has: (_t, prop) => {
      const p = getProvider();
      return (p != null && prop in p) || (actual != null && prop in actual);
    },
    ownKeys: () => {
      const keys = new Set([
        ...providers.flatMap((p) => (p && typeof p === "object" ? Reflect.ownKeys(p) : [])),
        ...(actual && typeof actual === "object" ? Reflect.ownKeys(actual) : []),
      ]);
      return [...keys];
    },
    getOwnPropertyDescriptor: (_t, prop) => {
      const p = getProvider();
      const value = p != null && prop in p ? p[prop] : actual == null ? undefined : actual[prop];
      return { configurable: true, enumerable: true, writable: true, value };
    },
  });
});

describe("useAccountActions part 1", () => {
  beforeEach(() => { __activePiece.value = 0; });
  beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  api.updateProfile.mockResolvedValue({ user: { id: "u1" } });
  api.fetchWorkoutLists.mockResolvedValue([]);
  api.fetchExercises.mockResolvedValue(catalog);
  api.createWorkoutListWithExercises.mockImplementation(async (name: string) =>
    ({ id: "new-1", name, exercises: [] }) as unknown as WorkoutList,
  );
});

  describe("useAccountActions error paths", () => {
it("logs a failed schedule save, seeds the new lists, and logs a failed refresh", async () => {
    api.updateProfile.mockRejectedValueOnce(new Error("save failed"));
    api.fetchWorkoutLists.mockRejectedValueOnce(new Error("refresh failed"));
    const args = accountArgs({ exercises: [] });
    const { result } = renderHook(() => useAccountActions(args as never));

    await act(async () => {
      await result.current.handleAuth({ id: "u1" } as never, "signup", {
        generatePlan: true,
        answers: { goal: "build", equipment: "gym", daysPerWeek: 1, workoutDays: 1, scheduleMode: "fixed" },
      });
    });

    const errors = (console.error as unknown as { mock: { calls: unknown[][] } }).mock.calls;
    expect(errors.some((call) => call[0] === "generatePlan: save schedule failed")).toBe(true);
    expect(errors.some((call) => call[0] === "Failed to refresh lists")).toBe(true);
    const updater = args.setWorkoutLists.mock.calls
      .map(([value]) => value)
      .find((value) => typeof value === "function") as ((prev: WorkoutList[] | null) => WorkoutList[]);
    expect(updater).toBeDefined();
    expect(updater(null)).toHaveLength(1);
    expect(api.fetchExercises).toHaveBeenCalled();
  });
  });
});

describe("useAccountActions part 2", () => {
  beforeEach(() => { __activePiece.value = 1; });
  beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
});

  afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

  describe("useAccountActions remaining branches", () => {
it("covers starter-plan failure, null profile updates and list seeding", async () => {
    let failLists = true;
    let updatedUser: unknown = { id: "u1" };
    const profileCalls: string[] = [];
    mockFetch((url, init) => {
      if (url === "/api/workoutlists" && init?.method === "POST") {
        if (failLists) return json({ error: "Down" }, 500);
        const body = JSON.parse(String(init.body));
        return json({ id: "new-1", name: body.name, exercises: [] });
      }
      if (url === "/api/workoutlists" && !init?.method) return json([{ id: "existing", name: "Old" }]);
      if (url === "/api/auth/profile" && init?.method === "PUT") {
        profileCalls.push(String(init.body));
        return json({ user: updatedUser });
      }
      return json({}, 404);
    });
    const args = accountArgs_24();
    const { result } = renderHook(() => useAccountActions(args as never));

    await act(async () => {
      await result.current.handleAuth({ id: "u1" } as never, "signup", {
        generatePlan: true,
        answers: { goal: "build", equipment: "gym", daysPerWeek: 2, scheduleMode: "rotation", workoutDays: 2, restDays: 2 } as never,
      });
    });
    expect(profileCalls).toHaveLength(0);

    failLists = false;
    updatedUser = null;
    args.setUser.mockClear();
    args.setWorkoutLists.mockClear();
    await act(async () => {
      await result.current.handleAuth({ id: "u1" } as never, "signup", {
        generatePlan: true,
        answers: { goal: "build", equipment: "gym", daysPerWeek: 2, scheduleMode: "fixed" } as never,
      });
    });
    expect(profileCalls.length).toBeGreaterThan(0);
    expect(args.setUser).toHaveBeenCalledWith({ id: "u1" });
    const updater = args.setWorkoutLists.mock.calls.find(([arg]) => typeof arg === "function")?.[0] as
      | ((prev: unknown) => unknown)
      | undefined;
    expect(updater).toBeDefined();
    expect(updater?.(undefined)).toHaveLength(2);
    const seeded = updater?.([{ id: "new-1", name: "Dup" }, { id: "other", name: "Keep" }]) as Array<{ id: string }>;
    expect(seeded.map((l) => l.id)).toEqual(["new-1", "new-1", "other"]);
  });

it("ignores stale list refreshes and handles login without plan generation", async () => {
    let resolveLists: ((response: Response) => void) | null = null;
    mockFetch((url) => {
      if (url === "/api/workoutlists") {
        return new Promise<Response>((resolve) => {
          resolveLists = resolve;
        });
      }
      return json({}, 404);
    });
    const args = accountArgs_24();
    const { result } = renderHook(() => useAccountActions(args as never));
    let pending: Promise<void> | undefined;
    act(() => {
      pending = result.current.handleAuth({ id: "u1" } as never, "login");
    });
    await act(async () => {
      await Promise.resolve();
    });
    args.listsGenerationRef.current += 1;
    await act(async () => {
      resolveLists?.(json([{ id: "stale", name: "Stale", exercises: [] }]));
      await pending;
    });
    expect(args.setWorkoutLists).not.toHaveBeenCalled();
  });

it("handles profile error fallbacks, null questionnaire users and delete errors", async () => {
    let mode = "null-user";
    mockFetch((url, init) => {
      if (url === "/api/auth/profile" && init?.method === "PUT") {
        if (mode === "null-user") return json({ user: null });
        return Promise.reject({});
      }
      if (url === "/api/auth/questionnaire" && init?.method === "PUT") {
        if (mode === "questionnaire-error") return Promise.reject({});
        return json({ user: null });
      }
      if (url === "/api/auth/me" && init?.method === "DELETE") return Promise.reject({});
      return json({}, 404);
    });
    const args = accountArgs_24();
    const { result } = renderHook(() => useAccountActions(args as never));

    await act(async () => {
      const updated = await result.current.handleUpdateProfile({ name: "Alex" });
      expect(updated).toBeFalsy();
    });
    expect(args.setUser).not.toHaveBeenCalled();

    mode = "profile-error";
    await expect(result.current.handleUpdateProfile({ unknownField: true } as never)).rejects.toEqual({});
    expect(args.showError).toHaveBeenLastCalledWith("account.failedProfile");

    mode = "null-user";
    await act(async () => {
      const updated = await result.current.handleUpdateQuestionnaire(undefined as never);
      expect(updated).toBeFalsy();
    });
    expect(args.setView).toHaveBeenCalledWith("account");

    mode = "questionnaire-error";
    await expect(result.current.handleUpdateQuestionnaire({ goal: "build" } as never)).rejects.toEqual({});
    expect(args.showError).toHaveBeenLastCalledWith("account.failedQuestionnaire");

    await expect(result.current.handleDeleteAccount()).rejects.toEqual({});
    expect(args.showError).toHaveBeenLastCalledWith("errors.deleteAccount");
  });
  });
});

describe("useAccountActions part 3", () => {
  beforeEach(() => { __activePiece.value = 2; });
  beforeEach(() => {
  vi.useRealTimers();
});

  afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

  describe("useAccountActions", () => {
it("handles auth, plan creation, profile saves and questionnaire flows", async () => {
    let listCounter = 0;
    let failDelete = false;
    mockFetch_27((url, init) => {
      if (url === "/api/auth/profile" && init?.method === "PUT") {
        const body = JSON.parse(String(init.body));
        if (body.email === "taken@example.com") return json_25({ error: "Email taken", code: "EMAIL_TAKEN" }, 409);
        if (body.email === "bad@example.com") return json_25({ error: "" }, 400);
        return json_25({ user: { id: "u1", ...body } });
      }
      if (url === "/api/auth/questionnaire" && init?.method === "PUT") return json_25({ user: { id: "u1" } });
      if (url === "/api/auth/me" && init?.method === "DELETE") {
        return failDelete ? json_25({ error: "Cannot delete" }, 500) : json_25({ ok: true });
      }
      if (url === "/api/workoutlists" && !init?.method) return json_25([{ id: "existing", name: "Old" }]);
      if (url === "/api/workoutlists" && init?.method === "POST") {
        listCounter += 1;
        const body = JSON.parse(String(init.body));
        return json_25({ id: `new-${listCounter}`, name: body.name, exercises: [] });
      }
      if (url === "/api/exercises" && !init?.method) return json_25(catalog_28);
      return json_25({}, 404);
    });
    const args = {
      setUser: vi.fn(),
      exercises: catalog_28,
      language: "en",
      setView: vi.fn(),
      setSelectedExercise: vi.fn(),
      listsGenerationRef: { current: 0 },
      setWorkoutLists: vi.fn(),
      showError: vi.fn(),
      translate: vi.fn((key: string) => key),
      backfillWeighInHistory: vi.fn(async () => undefined),
      handleLogout: vi.fn(),
      authMode: "login",
      setAuthMode: vi.fn(),
    };
    const { result } = renderHook(() => useAccountActions(args as never));
    await act(async () => {
      await result.current.handleAuth({ id: "u1" } as never, "signup", {
        generatePlan: true,
        answers: { goal: "build", equipment: "gym", daysPerWeek: 2, scheduleMode: "rotation", workoutDays: 2, restDays: 2 } as never,
      });
    });
    expect(args.setUser).toHaveBeenCalledWith({ id: "u1" });
    expect(args.setView).toHaveBeenCalledWith("home");
    expect(args.backfillWeighInHistory).toHaveBeenCalled();
    expect(args.setWorkoutLists).toHaveBeenCalled();
    expect(result.current.authMode).toBe("login");
    act(() => result.current.setAuthMode("signup"));
    expect(args.setAuthMode).toHaveBeenCalledWith("signup");
    act(() => result.current.setQuestionnaireReturnView("profile"));
    expect(result.current.questionnaireReturnView).toBe("profile");

    await act(async () => {
      const updated = await result.current.handleUpdateProfile({ name: "Alex" });
      expect(updated).toEqual({ id: "u1", name: "Alex" });
    });
    await expect(result.current.handleUpdateProfile({ email: "taken@example.com" })).rejects.toThrow();
    expect(args.showError).toHaveBeenCalledWith("errors.emailTaken");
    await expect(result.current.handleUpdateProfile({ email: "bad@example.com" })).rejects.toThrow();

    await act(async () => {
      const updated = await result.current.handleUpdateQuestionnaire({
        goal: "build",
        equipment: "gym",
        daysPerWeek: 2,
        scheduleMode: "fixed",
        generatePlan: true,
      } as never);
      expect(updated).toEqual({ id: "u1" });
    });
    expect(result.current.savingQuestionnaire).toBe(false);
    expect(args.setWorkoutLists).toHaveBeenCalled();

    await act(async () => {
      await result.current.handleDeleteAccount();
    });
    expect(args.handleLogout).toHaveBeenCalled();
    failDelete = true;
    await expect(result.current.handleDeleteAccount()).rejects.toThrow("Cannot delete");
    expect(args.showError).toHaveBeenCalledWith("Cannot delete");
  });

it("handles questionnaire failures and missing catalog", async () => {
    let failQuestionnaire = true;
    mockFetch_27((url, init) => {
      if (url === "/api/auth/questionnaire" && init?.method === "PUT") {
        return failQuestionnaire ? json_25({ error: "Nope" }, 500) : json_25({ user: { id: "u1" } });
      }
      return json_25({}, 404);
    });
    const args = {
      setUser: vi.fn(),
      exercises: null,
      language: "en",
      setView: vi.fn(),
      setSelectedExercise: vi.fn(),
      listsGenerationRef: { current: 0 },
      setWorkoutLists: vi.fn(),
      showError: vi.fn(),
      translate: vi.fn((key: string) => key),
      backfillWeighInHistory: vi.fn(async () => undefined),
      handleLogout: vi.fn(),
      authMode: "login",
      setAuthMode: vi.fn(),
    };
    const { result } = renderHook(() => useAccountActions(args as never));
    await act(async () => {
      await expect(result.current.handleUpdateQuestionnaire({} as never)).rejects.toThrow();
    });
    expect(args.showError).toHaveBeenCalled();
    failQuestionnaire = false;
    await act(async () => {
      await result.current.handleUpdateQuestionnaire({ generatePlan: true } as never);
    });
  });
  });
});

describe("useAccountActions part 4", () => {
  beforeEach(() => { __activePiece.value = 3; });
  beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  api_30.updateProfile.mockResolvedValue({ user: { id: "u1" } });
  api_30.saveQuestionnaire.mockResolvedValue({ user: { id: "u1" } });
  api_30.deleteAccount.mockResolvedValue(undefined);
  api_30.fetchExercises.mockResolvedValue(catalog_31);
  api_30.fetchWorkoutLists.mockResolvedValue([]);
  api_30.createWorkoutListWithExercises.mockImplementation(async (name) =>
    ({ id: "new-1", name, exercises: [] }) as unknown as WorkoutList,
  );
  api_30.addExerciseToList.mockResolvedValue(makeList());
  api_30.removeExerciseFromList.mockResolvedValue(makeList());
  api_30.reorderWorkoutListExercises.mockResolvedValue({ ok: true });
  api_30.updateWorkoutExerciseSettings.mockResolvedValue(makeList());
});

  describe("useAccountActions branch gaps", () => {
it("covers failed list creation, null schedule user, list seeding and login defaults", async () => {
    const args = accountArgs_32();
    const { result } = renderHook(() => useAccountActions(args as never));

    api_30.createWorkoutListWithExercises.mockRejectedValueOnce(new Error("Failed list"));
    await act(async () => {
      await result.current.handleAuth({ id: "u1" } as never, "signup", {
        generatePlan: true,
        answers: { goal: "build", equipment: "gym", daysPerWeek: 1, workoutDays: 1, scheduleMode: "fixed" },
      });
    });

    api_30.updateProfile.mockResolvedValueOnce({ user: null });
    api_30.fetchWorkoutLists.mockResolvedValueOnce([{ id: "existing", name: "Old", exercises: [] } as unknown as WorkoutList]);
    await act(async () => {
      await result.current.handleAuth({ id: "u1" } as never, "signup", {
        generatePlan: true,
        answers: { goal: "build", equipment: "gym", daysPerWeek: 1, workoutDays: 1, scheduleMode: "fixed" },
      });
    });
    const updater = args.setWorkoutLists.mock.calls
      .map(([value]) => value)
      .find((value) => typeof value === "function") as ((prev: WorkoutList[] | null) => WorkoutList[]);
    expect(updater).toBeDefined();
    expect(updater([{ id: "new-1", name: "Dup", exercises: [] } as unknown as WorkoutList])).toHaveLength(1);
    expect(updater(null)).toHaveLength(1);

    const resolvers: ((lists: WorkoutList[]) => void)[] = [];
    api_30.fetchWorkoutLists.mockImplementation(
      () => new Promise<WorkoutList[]>((resolve) => { resolvers.push(resolve); }),
    );
    let first: Promise<void>;
    let second: Promise<void>;
    act(() => {
      first = result.current.handleAuth({ id: "u2" } as never);
      second = result.current.handleAuth({ id: "u2" } as never);
    });
    await waitFor(() => expect(resolvers).toHaveLength(2));
    await act(async () => {
      resolvers[0]([{ id: "a" } as unknown as WorkoutList]);
      resolvers[1]([{ id: "b" } as unknown as WorkoutList]);
      await Promise.all([first, second]);
    });
    expect(args.setUser).toHaveBeenCalledWith({ id: "u2" });
  });

it("covers profile, questionnaire and delete fallback error copy", async () => {
    const args = accountArgs_32();
    const { result } = renderHook(() => useAccountActions(args as never));

    api_30.updateProfile.mockResolvedValueOnce({ user: null });
    await act(async () => {
      await expect(result.current.handleUpdateProfile({ name: "Alex" })).resolves.toBeNull();
    });

    api_30.updateProfile.mockRejectedValueOnce(new Error(""));
    await act(async () => {
      await expect(result.current.handleUpdateProfile(null as never)).rejects.toBeInstanceOf(Error);
    });
    expect(args.showError).toHaveBeenLastCalledWith("account.failedProfile");

    api_30.saveQuestionnaire.mockResolvedValueOnce({ user: null });
    await act(async () => {
      await result.current.handleUpdateQuestionnaire(undefined as never);
    });
    expect(result.current.savingQuestionnaire).toBe(false);

    api_30.saveQuestionnaire.mockRejectedValueOnce(new Error(""));
    await act(async () => {
      await expect(result.current.handleUpdateQuestionnaire({} as never)).rejects.toBeInstanceOf(Error);
    });
    expect(args.showError).toHaveBeenLastCalledWith("account.failedQuestionnaire");

    api_30.deleteAccount.mockRejectedValueOnce(new Error(""));
    await act(async () => {
      await expect(result.current.handleDeleteAccount()).rejects.toBeInstanceOf(Error);
    });
    expect(args.showError).toHaveBeenLastCalledWith("errors.deleteAccount");
  });
  });
});
