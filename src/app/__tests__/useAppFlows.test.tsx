import { act,cleanup, renderHook } from "@testing-library/react";
import type {  ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { type AppFlowsArgs, useAppFlows } from "../useAppFlows";

import "../../utils/i18n";

const mocks = vi.hoisted(() => ({
  login: vi.fn(),
  proposePkExercise: vi.fn(),
  readyPkMatch: vi.fn(),
  usePkMatch: vi.fn(),
  useLeaveGuard: vi.fn(),
  useAppRouting: vi.fn(),
  useGuardedNavigation: vi.fn(),
  useSessionFlow: vi.fn(),
  useSocialFlow: vi.fn(),
}));

const makeMatchMedia = () =>
  vi.fn(() => ({
    matches: true,
    media: "",
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(() => false),
  }));

const mocks_18 = vi.hoisted(() => {
  const fn = () => vi.fn();
  return {
    useLeaveGuard: vi.fn((...args: unknown[]) => { void args; return {}; }),
    useAppRouting: vi.fn((...args: unknown[]) => { void args; return { routing: true }; }),
    useGuardedNavigation: vi.fn((...args: unknown[]) => { void args; return { guards: true }; }),
    usePkFlow: vi.fn((...args: unknown[]) => { void args; return { pk: true }; }),
    useSessionFlow: vi.fn((...args: unknown[]) => { void args; return {}; }),
    useSocialFlow: vi.fn((...args: unknown[]) => { void args; return { social: true }; }),
    finishPkMatch: vi.fn(() => Promise.resolve()),
    buildQuitReaction: vi.fn(() => ({ reaction: "quit" })),
    leaveState: { requestLeave: fn(), leavePromptOpen: false, stay: fn(), leave: fn() },
  };
});

const makeFlow = (pendingAddList: unknown = null) => {
  const fn = () => vi.fn();
  return {
    history: {
      historyReturnView: "journal",
      handleBackFromHistory: fn(),
      handleBackFromHistorySummary: fn(),
      handleDoneStreak: fn(),
      setHistorySessions: fn(),
      setHistoryList: fn(),
      setHistorySummaryList: fn(),
    },
    session: {
      handleBackFromSession: fn(),
      handleDoneSummary: fn(),
    },
    listActions: {
      pendingAddList,
      setPendingAddList: fn(),
      handleCancelAddExercise: fn(),
      handleEditWorkout: fn(),
      handleEditAddExercise: fn(),
      handleSaveDirect: fn(),
      handleCardSave: fn(),
      handleFinishAddExercise: fn(),
    },
    exerciseCrud: { handleOpenCustomInEdit: fn() },
  };
};

const makeArgs = (overrides: { flow?: ReturnType<typeof makeFlow>; leave?: typeof mocks_18.leaveState } = {}) => {
  const fn = () => vi.fn();
  const flow = overrides.flow ?? makeFlow();
  mocks_18.useSessionFlow.mockReturnValue(flow);
  mocks_18.useLeaveGuard.mockReturnValue(overrides.leave ?? mocks_18.leaveState);
  const runtime = {
    ui: {
      view: "home",
      activeView: "home",
      setView: fn(),
      setFriendInviteCode: fn(),
      setNavDirection: fn(),
      setPlannerTab: fn(),
      plannerTab: "exercises",
      authGateTab: null,
      navDirection: "forward",
      prevView: "home",
    },
    sessionUi: {
      postFinishGuard: false,
      activeSession: null as { id: string } | null,
      activeSessionList: null,
      setPostFinishGuard: fn(),
      setStreakSnapshot: fn(),
      streakReturnView: "home",
      setStreakReturnView: fn(),
      setActiveSession: fn(),
      setActiveSessionList: fn(),
      setFinishAttempted: fn(),
      saveTarget: null,
      setSaveTarget: fn(),
    },
    socialState: {
      pkMatchId: null,
      setPkMatchId: fn(),
      pkResultMatchId: null,
      setPkResultMatchId: fn(),
      pkResultReturnView: "home",
      setPkResultReturnView: fn(),
      setPkSessionId: fn(),
      pkPick: null,
      setPkPick: fn(),
      throwBatchRef: { current: null },
      setThrowBusy: fn(),
    },
    catalog: {
      exercises: [],
      setExercises: fn(),
      selectedExercise: null,
      setSelectedExercise: fn(),
      setSelected: fn(),
      setSearchQuery: fn(),
      handleCloseDetail: fn(),
    },
    workout: {
      sessionData: {
        allSessions: [],
        setAllSessions: fn(),
        setSessionTick: fn(),
        setNudgeStarted: fn(),
        setInactiveNudge: fn(),
      },
      lists: {
        workoutLists: [],
        setWorkoutLists: fn(),
        setEditingListId: fn(),
        replaceList: fn(),
      },
      mutations: {
        flushPendingMutations: fn(),
        hasFailedMutations: fn(),
        resetMutations: fn(),
      },
      journalScroll: { saveJournalScroll: fn() },
    },
    nav: { handleTabNavigate: fn(), handleNavigate: fn(), navigateBack: fn() },
    goLogin: fn(),
    openPlannerExercises: fn(),
    socialData: {
      pk: {
        start: fn(),
        cancel: fn(),
        remove: fn(),
        respond: fn(),
        refresh: fn(),
      },
      friends: {
        addFriendByCode: fn(),
        searchFriend: fn(),
        clearInvite: fn(),
        clearSearch: fn(),
        acceptRequest: fn(),
        cancelRequest: fn(),
        remove: fn(),
      },
      shop: { refresh: fn() },
      throwInbox: { send: fn() },
    },
    account: { questionnaireReturnView: "home" },
  };
  const args = {
    runtime,
    t: fn(),
    user: { id: "u1", memeMode: "shame" },
    authenticated: true,
    memeReaction: null,
    enqueueMeme: fn(),
    clearMeme: fn(),
    showError: fn(),
    showToast: fn(),
  } as unknown as AppFlowsArgs;
  return { args, runtime, flow };
};

vi.mock("../../components/atoms/HoldToDeleteButton/HoldToDeleteButton", () => ({
  HoldToDeleteButton: ({
    onConfirm,
    children,
    ariaLabel,
  }: {
    onConfirm?: () => unknown;
    children?: ReactNode;
    ariaLabel?: string;
  }) => (
    <button type="button" aria-label={ariaLabel} onClick={() => void onConfirm?.()}>
      {children}
    </button>
  ),
}));

vi.mock("../../lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../lib")>();
  return { ...actual, login: (...args: unknown[]) => mocks.login(...args) };
});

vi.mock("../../components/organisms/PkMatchView/PkMatchView", () => ({
  PkMatchView: (props: {
    onRespond: (accept: boolean) => void;
    onOpenExercisePicker: () => void;
    onCancel: () => void;
    onReady: () => void;
    onBack: () => void;
  }) => (
    <div>
      <button type="button" onClick={() => props.onRespond(true)}>accept</button>
      <button type="button" onClick={() => props.onRespond(false)}>decline</button>
      <button type="button" onClick={props.onOpenExercisePicker}>picker</button>
      <button type="button" onClick={props.onReady}>ready</button>
      <button type="button" onClick={props.onCancel}>cancel</button>
      <button type="button" onClick={props.onBack}>back</button>
    </div>
  ),
}));

vi.mock("../../components/organisms/EditWorkoutView/EditWorkoutView", () => ({
  EditWorkoutView: ({ effortScale }: { effortScale: string }) => (
    <div data-testid="edit-workout" data-effort={effortScale} />
  ),
}));

vi.mock("../../components/molecules/LeavePrompt/LeavePrompt", () => ({
  LeavePrompt: (props: { postFinish?: boolean; addFlow?: boolean }) => (
    <div data-testid="leave-prompt" data-post={String(props.postFinish)} data-add={String(props.addFlow)} />
  ),
}));

vi.mock("../usePkFlow", () => ({ usePkFlow: mocks_18.usePkFlow }));

vi.mock("../../lib/memes", () => ({ buildQuitReaction: mocks_18.buildQuitReaction }));

const __activePiece = vi.hoisted(() => ({ value: 0 }));

vi.mock("../../lib/index", async (importOriginal) => {
  const actual = await importOriginal<Record<PropertyKey, unknown>>();
  const variants: Array<((io: typeof importOriginal) => Promise<Record<PropertyKey, unknown>>) | null> = [async (io) => { const fn = async (importOriginal: typeof io) => {
  const actual = await importOriginal<typeof import("../../lib/index")>();
  return {
    ...actual,
    proposePkExercise: (...args: unknown[]) => mocks.proposePkExercise(...args),
    readyPkMatch: (...args: unknown[]) => mocks.readyPkMatch(...args),
  };
}; return typeof fn === "function" ? await (fn as unknown as (arg?: unknown) => Record<PropertyKey, unknown>)(io) : fn; },
    async (io) => { const fn = () => ({ finishPkMatch: mocks_18.finishPkMatch }); return typeof fn === "function" ? await (fn as unknown as (arg?: unknown) => Record<PropertyKey, unknown>)(io) : fn; }];
  const providers = await Promise.all([
    (variants[0] ? await variants[0](importOriginal) : null),
    (variants[1] ? await variants[1](importOriginal) : null)
  ]);
  const getProvider = () => providers[__activePiece.value] ?? providers[0] ?? actual;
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

vi.mock("../../hooks/index", async (importOriginal) => {
  const actual = await importOriginal<Record<PropertyKey, unknown>>();
  const variants: Array<((io: typeof importOriginal) => Promise<Record<PropertyKey, unknown>>) | null> = [async (io) => { const fn = async (importOriginal: typeof io) => {
  const actual = await importOriginal<typeof import("../../hooks/index")>();
  return {
    ...actual,
    usePkMatch: (...args: unknown[]) => mocks.usePkMatch(...args),
    useLeaveGuard: (...args: unknown[]) => mocks.useLeaveGuard(...args),
  };
}; return typeof fn === "function" ? await (fn as unknown as (arg?: unknown) => Record<PropertyKey, unknown>)(io) : fn; },
    async (io) => { const fn = () => ({ useLeaveGuard: mocks_18.useLeaveGuard }); return typeof fn === "function" ? await (fn as unknown as (arg?: unknown) => Record<PropertyKey, unknown>)(io) : fn; }];
  const providers = await Promise.all([
    (variants[0] ? await variants[0](importOriginal) : null),
    (variants[1] ? await variants[1](importOriginal) : null)
  ]);
  const getProvider = () => providers[__activePiece.value] ?? providers[0] ?? actual;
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

vi.mock("../useAppRouting", async (importOriginal) => {
  const actual = await importOriginal<Record<PropertyKey, unknown>>();
  const variants: Array<((io: typeof importOriginal) => Promise<Record<PropertyKey, unknown>>) | null> = [async (io) => { const fn = () => ({ useAppRouting: (...args: unknown[]) => mocks.useAppRouting(...args) }); return typeof fn === "function" ? await (fn as unknown as (arg?: unknown) => Record<PropertyKey, unknown>)(io) : fn; },
    async (io) => { const fn = () => ({ useAppRouting: mocks_18.useAppRouting }); return typeof fn === "function" ? await (fn as unknown as (arg?: unknown) => Record<PropertyKey, unknown>)(io) : fn; }];
  const providers = await Promise.all([
    (variants[0] ? await variants[0](importOriginal) : null),
    (variants[1] ? await variants[1](importOriginal) : null)
  ]);
  const getProvider = () => providers[__activePiece.value] ?? providers[0] ?? actual;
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

vi.mock("../useGuardedNavigation", async (importOriginal) => {
  const actual = await importOriginal<Record<PropertyKey, unknown>>();
  const variants: Array<((io: typeof importOriginal) => Promise<Record<PropertyKey, unknown>>) | null> = [async (io) => { const fn = () => ({
  useGuardedNavigation: (...args: unknown[]) => mocks.useGuardedNavigation(...args),
}); return typeof fn === "function" ? await (fn as unknown as (arg?: unknown) => Record<PropertyKey, unknown>)(io) : fn; },
    async (io) => { const fn = () => ({
  useGuardedNavigation: mocks_18.useGuardedNavigation,
}); return typeof fn === "function" ? await (fn as unknown as (arg?: unknown) => Record<PropertyKey, unknown>)(io) : fn; }];
  const providers = await Promise.all([
    (variants[0] ? await variants[0](importOriginal) : null),
    (variants[1] ? await variants[1](importOriginal) : null)
  ]);
  const getProvider = () => providers[__activePiece.value] ?? providers[0] ?? actual;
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

vi.mock("../useSessionFlow", async (importOriginal) => {
  const actual = await importOriginal<Record<PropertyKey, unknown>>();
  const variants: Array<((io: typeof importOriginal) => Promise<Record<PropertyKey, unknown>>) | null> = [async (io) => { const fn = () => ({ useSessionFlow: (...args: unknown[]) => mocks.useSessionFlow(...args) }); return typeof fn === "function" ? await (fn as unknown as (arg?: unknown) => Record<PropertyKey, unknown>)(io) : fn; },
    async (io) => { const fn = () => ({ useSessionFlow: mocks_18.useSessionFlow }); return typeof fn === "function" ? await (fn as unknown as (arg?: unknown) => Record<PropertyKey, unknown>)(io) : fn; }];
  const providers = await Promise.all([
    (variants[0] ? await variants[0](importOriginal) : null),
    (variants[1] ? await variants[1](importOriginal) : null)
  ]);
  const getProvider = () => providers[__activePiece.value] ?? providers[0] ?? actual;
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

vi.mock("../useSocialFlow", async (importOriginal) => {
  const actual = await importOriginal<Record<PropertyKey, unknown>>();
  const variants: Array<((io: typeof importOriginal) => Promise<Record<PropertyKey, unknown>>) | null> = [async (io) => { const fn = () => ({ useSocialFlow: (...args: unknown[]) => mocks.useSocialFlow(...args) }); return typeof fn === "function" ? await (fn as unknown as (arg?: unknown) => Record<PropertyKey, unknown>)(io) : fn; },
    async (io) => { const fn = () => ({ useSocialFlow: mocks_18.useSocialFlow }); return typeof fn === "function" ? await (fn as unknown as (arg?: unknown) => Record<PropertyKey, unknown>)(io) : fn; }];
  const providers = await Promise.all([
    (variants[0] ? await variants[0](importOriginal) : null),
    (variants[1] ? await variants[1](importOriginal) : null)
  ]);
  const getProvider = () => providers[__activePiece.value] ?? providers[0] ?? actual;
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

describe("useAppFlows part 1", () => {
  beforeEach(() => { __activePiece.value = 0; });
  beforeEach(() => {
  vi.stubGlobal("matchMedia", makeMatchMedia());
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

  afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

  describe("useAppFlows branches", () => {
const buildArgs = () => {
    const node = () => vi.fn();
    const runtime = {
      ui: {
        view: "home", activeView: "home", setView: node(), setFriendInviteCode: node(),
        setNavDirection: node(), setPlannerTab: node(), plannerTab: "exercises",
        authGateTab: null, navDirection: "forward", prevView: "home",
      },
      sessionUi: {
        postFinishGuard: false, activeSession: null, activeSessionList: null,
        setPostFinishGuard: node(), setStreakSnapshot: node(), streakReturnView: "home",
        setStreakReturnView: node(), setActiveSession: node(), setActiveSessionList: node(),
        setFinishAttempted: node(), saveTarget: null, setSaveTarget: node(),
      },
      socialState: {
        pkMatchId: null, setPkMatchId: node(), pkResultMatchId: null, setPkResultMatchId: node(),
        pkResultReturnView: "home", setPkResultReturnView: node(), setPkSessionId: node(),
        pkPick: null, setPkPick: node(), throwBatchRef: { current: null }, setThrowBusy: node(),
      },
      catalog: {
        exercises: [], setExercises: node(), selectedExercise: null, setSelectedExercise: node(),
        setSelected: node(), setSearchQuery: node(), handleCloseDetail: node(),
      },
      workout: {
        sessionData: { allSessions: [], setAllSessions: node(), setSessionTick: node(), setNudgeStarted: node(), setInactiveNudge: node() },
        lists: { workoutLists: [], setWorkoutLists: node(), setEditingListId: node(), replaceList: node() },
        mutations: { flushPendingMutations: node(), hasFailedMutations: node(), resetMutations: node() },
        journalScroll: { saveJournalScroll: node() },
      },
      nav: { handleTabNavigate: node(), handleNavigate: node(), navigateBack: node() },
      goLogin: node(),
      openPlannerExercises: node(),
      socialData: {
        pk: { start: node(), cancel: node(), remove: node(), respond: node(), refresh: node() },
        friends: { addFriendByCode: node(), searchFriend: node(), clearInvite: node(), clearSearch: node(), acceptRequest: node(), cancelRequest: node(), remove: node() },
        shop: { refresh: node() },
        throwInbox: { send: node() },
      },
      account: { questionnaireReturnView: "home" },
    };
    const flow = {
      history: {
        historyReturnView: "journal", handleBackFromHistory: node(), handleBackFromHistorySummary: node(),
        handleDoneStreak: node(), setHistorySessions: node(), setHistoryList: node(), setHistorySummaryList: node(),
      },
      session: { handleBackFromSession: node(), handleDoneSummary: node() },
      listActions: {
        pendingAddList: null as { id: string } | null, setPendingAddList: node(), handleCancelAddExercise: node(),
        handleEditWorkout: node(), handleEditAddExercise: node(), handleSaveDirect: node(),
        handleCardSave: node(), handleFinishAddExercise: node(),
      },
      exerciseCrud: { handleOpenCustomInEdit: node() },
    };
    return {
      args: {
        runtime,
        t: node(),
        user: { id: "u1", memeMode: "shame" },
        authenticated: true,
        memeReaction: null,
        enqueueMeme: node(),
        clearMeme: node(),
        showError: node(),
        showToast: node(),
      } as unknown as AppFlowsArgs,
      runtime,
      flow,
    };
  };

it("wraps leave requests when adding exercises and derives the auth gate", () => {
    mocks.useLeaveGuard.mockReturnValue({
      requestLeave: vi.fn((action: () => void) => action()),
      leavePromptOpen: false,
      stay: vi.fn(),
      leave: vi.fn(),
    });
    mocks.useAppRouting.mockReturnValue({});
    mocks.useGuardedNavigation.mockReturnValue({});
    mocks.useSocialFlow.mockReturnValue({});

    const { args, flow } = buildArgs();
    mocks.useSessionFlow.mockReturnValue(flow);
    renderHook(() => useAppFlows(args));
    const options = mocks.useGuardedNavigation.mock.calls[0]?.[0] as { requestLeave: (action: () => void) => void };
    const action = vi.fn();
    options.requestLeave(action);
    expect(mocks.useLeaveGuard).toHaveBeenCalled();

    flow.listActions.pendingAddList = { id: "l1" };
    renderHook(() => useAppFlows(args));
    const wrapped = mocks.useGuardedNavigation.mock.calls[1]?.[0] as { requestLeave: (action: () => void) => void };
    wrapped.requestLeave(action);
    expect(flow.listActions.handleCancelAddExercise).toHaveBeenCalled();

    args.authenticated = false;
    mocks.useAppRouting.mockClear();
    renderHook(() => useAppFlows(args));
    expect(mocks.useAppRouting).toHaveBeenLastCalledWith(expect.objectContaining({ showAuthGate: false }));

    args.runtime.ui.activeView = "auth";
    renderHook(() => useAppFlows(args));
    expect(mocks.useAppRouting).toHaveBeenLastCalledWith(expect.objectContaining({ showAuthGate: true }));

    args.runtime.ui.activeView = "workouts";
    renderHook(() => useAppFlows(args));
    expect(mocks.useAppRouting).toHaveBeenLastCalledWith(expect.objectContaining({ showAuthGate: true }));
  });
  });
});

describe("useAppFlows part 2", () => {
  beforeEach(() => { __activePiece.value = 1; });
  describe("useAppFlows", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks_18.useAppRouting.mockReturnValue({ routing: true });
    mocks_18.useGuardedNavigation.mockReturnValue({ guards: true });
    mocks_18.usePkFlow.mockReturnValue({ pk: true });
    mocks_18.useSocialFlow.mockReturnValue({ social: true });
    mocks_18.buildQuitReaction.mockReturnValue({ reaction: "quit" });
    mocks_18.leaveState = { requestLeave: vi.fn(), leavePromptOpen: false, stay: vi.fn(), leave: vi.fn() };
  });

  it("connects session, pk, social, leave guard and routing hooks", () => {
    const { args } = makeArgs();
    const { result } = renderHook(() => useAppFlows(args));
    expect(result.current.flow).toBe(mocks_18.useSessionFlow.mock.results[0].value);
    expect(result.current.pkFlow).toEqual({ pk: true });
    expect(result.current.social).toEqual({ social: true });
    expect(result.current.guards).toEqual({ guards: true });
    expect(result.current.routing).toEqual({ routing: true });
    expect(mocks_18.useSessionFlow).toHaveBeenCalledWith(
      expect.objectContaining({ authenticated: true, openPlannerExercises: args.runtime.openPlannerExercises }),
    );
    expect(mocks_18.usePkFlow).toHaveBeenCalledWith(
      expect.objectContaining({ startPk: args.runtime.socialData.pk.start }),
    );
    expect(mocks_18.useSocialFlow).toHaveBeenCalledWith(
      expect.objectContaining({ user: args.user, translate: args.t }),
    );
    expect(mocks_18.useAppRouting).toHaveBeenCalledWith(
      expect.objectContaining({ showAuthGate: false, activeView: "home" }),
    );
  });

  it("reports a pending PK finish and resets on goHome", async () => {
    const { args, runtime, flow } = makeArgs();
    runtime.ui.view = "history";
    args.runtime.socialState.pkResultMatchId = "m1";
    args.runtime.socialState.pkSessionId = "s1";
    const { result } = renderHook(() => useAppFlows(args));
    const options = mocks_18.useSessionFlow.mock.calls[0]?.[0] as { reportPkFinish: () => Promise<boolean> };
    await expect(options.reportPkFinish()).resolves.toBe(true);
    expect(mocks_18.finishPkMatch).toHaveBeenCalledWith("m1", "s1");

    act(() => {
      result.current.goHome();
    });
    expect(runtime.ui.setFriendInviteCode).toHaveBeenCalledWith(null);
    expect(runtime.ui.setNavDirection).toHaveBeenCalledWith("back");
    expect(runtime.ui.setView).toHaveBeenCalledWith("home");
    expect(runtime.catalog.setSelected).toHaveBeenCalledWith(null);
    expect(runtime.catalog.setSelectedExercise).toHaveBeenCalledWith(null);
    expect(runtime.catalog.setSearchQuery).toHaveBeenCalledWith("");
    expect(flow.listActions.setPendingAddList).toHaveBeenCalledWith(null);
    expect(runtime.workout.lists.setEditingListId).toHaveBeenCalledWith(null);

    runtime.ui.setNavDirection.mockClear();
    runtime.ui.view = "home";
    act(() => {
      result.current.goHome();
    });
    expect(runtime.ui.setNavDirection).not.toHaveBeenCalled();
  });

  it("returns false from reportPkFinish without a result match", async () => {
    const { args } = makeArgs();
    renderHook(() => useAppFlows(args));
    const options = mocks_18.useSessionFlow.mock.calls[0]?.[0] as { reportPkFinish: () => Promise<boolean> };
    await expect(options.reportPkFinish()).resolves.toBe(false);
    expect(mocks_18.finishPkMatch).not.toHaveBeenCalled();
  });

  it("chooses the leave guard handler for a session, a pending add and the default view", () => {
    const { args, runtime } = makeArgs();
    renderHook(() => useAppFlows(args));
    expect(mocks_18.useLeaveGuard).toHaveBeenLastCalledWith(false, expect.any(Function));
    const handleGuardBack = mocks_18.useLeaveGuard.mock.calls[0]?.[1] as () => void;
    handleGuardBack();
    expect(args.clearMeme).toHaveBeenCalled();
    expect(runtime.sessionUi.setPostFinishGuard).toHaveBeenCalledWith(false);
    expect(runtime.ui.setView).toHaveBeenCalledWith("journal");

    const pending = makeFlow({ id: "l1" });
    const pendingArgs = makeArgs({ flow: pending });
    renderHook(() => useAppFlows(pendingArgs.args));
    expect(mocks_18.useLeaveGuard).toHaveBeenLastCalledWith(true, expect.any(Function));
    const pendingBack = mocks_18.useLeaveGuard.mock.calls[1]?.[1] as () => void;
    pendingBack();
    expect(pending.listActions.handleCancelAddExercise).toHaveBeenCalled();
    const guardsOptions = mocks_18.useGuardedNavigation.mock.calls[1]?.[0] as { requestLeave: unknown };
    expect(guardsOptions.requestLeave).toEqual(expect.any(Function));
  });

  it("handles back from add friend, guarded leave actions and quit reactions", () => {
    const leave = {
      requestLeave: vi.fn((action: () => void) => action()),
      leavePromptOpen: true,
      stay: vi.fn(),
      leave: vi.fn(),
    };
    const { args, runtime } = makeArgs({ leave });
    const pendingFlow = makeFlow({ id: "l1" });
    mocks_18.useSessionFlow.mockReturnValue(pendingFlow);
    const social = { social: true, clearFriendProfile: vi.fn() };
    mocks_18.useSocialFlow.mockReturnValue(social);
    runtime.ui.view = "session";
    runtime.sessionUi.activeSession = { id: "s1" };
    const { result } = renderHook(() => useAppFlows(args));

    const guardsArgs = mocks_18.useGuardedNavigation.mock.calls[0]?.[0] as {
      handleBackFromAddFriend: () => void;
      requestLeave: (action: () => void) => void;
    };
    const action = vi.fn();
    act(() => {
      guardsArgs.handleBackFromAddFriend();
      guardsArgs.requestLeave(action);
    });
    expect(social.clearFriendProfile).toHaveBeenCalled();
    expect(runtime.ui.setFriendInviteCode).toHaveBeenCalledWith(null);
    expect(runtime.ui.setView).toHaveBeenCalledWith("friends");
    expect(runtime.catalog.setSelectedExercise).toHaveBeenCalledWith(null);
    const socialOptions = mocks_18.useSocialFlow.mock.calls[0]?.[0] as { setFriendInviteCode: unknown };
    expect(socialOptions.setFriendInviteCode).toBe(runtime.ui.setFriendInviteCode);
    expect(pendingFlow.listActions.handleCancelAddExercise).toHaveBeenCalled();
    expect(action).toHaveBeenCalled();
    expect(leave.requestLeave).toHaveBeenCalled();
    expect(result.current.leaveReaction).toEqual({ reaction: "quit" });
    expect(mocks_18.buildQuitReaction).toHaveBeenCalledWith("shame");
  });
});
});
