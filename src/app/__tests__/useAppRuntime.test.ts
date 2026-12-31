import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useAppRuntime } from "../useAppRuntime";

const mocks = vi.hoisted(() => ({
  logout: vi.fn(() => Promise.resolve()),
  clearStoredLanguage: vi.fn(),
  useAccountActions: vi.fn(),
  useAppUiState: vi.fn(),
  useSessionUiState: vi.fn(),
  useSocialState: vi.fn(),
  useCatalog: vi.fn(),
  useWorkoutData: vi.fn(),
  useAppNavigation: vi.fn(),
  useSocialData: vi.fn(),
}));

vi.mock("../../hooks/index", () => ({
  useAccountActions: mocks.useAccountActions,
}));
vi.mock("../../lib/index", () => ({ logout: mocks.logout }));
vi.mock("../../utils/index", () => ({ clearStoredLanguage: mocks.clearStoredLanguage }));
vi.mock("../useAppUiState", () => ({ useAppUiState: mocks.useAppUiState }));
vi.mock("../useSessionUiState", () => ({ useSessionUiState: mocks.useSessionUiState }));
vi.mock("../useSocialState", () => ({ useSocialState: mocks.useSocialState }));
vi.mock("../useCatalog", () => ({ useCatalog: mocks.useCatalog }));
vi.mock("../useWorkoutData", () => ({ useWorkoutData: mocks.useWorkoutData }));
vi.mock("../useAppNavigation", () => ({ useAppNavigation: mocks.useAppNavigation }));
vi.mock("../useSocialData", () => ({ useSocialData: mocks.useSocialData }));

const makeArgs = () => {
  const setUser = vi.fn();
  const clearMeme = vi.fn();
  return {
    t: vi.fn((key: string) => key) as never,
    i18n: { language: "en" },
    user: { id: "u1" } as never,
    setUser,
    authenticated: true,
    authLoaded: true,
    showError: vi.fn(),
    showToast: vi.fn(),
    clearMeme,
  };
};

describe("useAppRuntime", () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  type Fixture = Record<string, any>;
  let ui: Fixture;
  let sessionUi: Fixture;
  let socialState: Fixture;
  let catalog: Fixture;
  let workout: Fixture;
  let socialData: Fixture;
  let account: Fixture;
  let nav: Fixture;

  beforeEach(() => {
    vi.clearAllMocks();
    ui = {
      view: "home",
      setView: vi.fn(),
      authMode: "login",
      setAuthMode: vi.fn(),
      setAuthGateTab: vi.fn(),
      setNavDirection: vi.fn(),
      setPlannerTab: vi.fn(),
      setFocusSearchOnNextPlanner: vi.fn(),
      friendInviteCode: "CODE",
      setFriendInviteCode: vi.fn(),
      journalFilterListId: "list-1",
      setJournalFilterListId: vi.fn(),
    };
    sessionUi = {
      saveTarget: vi.fn(),
      finishAttempted: false,
      activeSession: null,
      recentRequested: false,
      setActiveSession: vi.fn(),
      setActiveSessionList: vi.fn(),
      setFinishAttempted: vi.fn(),
      setPostFinishGuard: vi.fn(),
    };
    socialState = { pkMatchId: "match-1" };
    catalog = {
      exercises: [{ id: "e1" }],
      hierarchy: [],
      viewedTargets: [],
      setSelectedExercise: vi.fn(),
      setSearchQuery: vi.fn(),
      setExercises: vi.fn(),
    };
    workout = {
      lists: {
        listsGenerationRef: { current: 0 },
        setWorkoutLists: vi.fn(),
        setEditingListId: vi.fn(),
      },
      sessionData: {
        setInactiveNudge: vi.fn(),
        resetNudge: vi.fn(),
        setAllSessions: vi.fn(),
      },
      mutations: { resetMutations: vi.fn() },
      weighIns: { setWeighIns: vi.fn(), backfillWeighInHistory: vi.fn() },
    };
    socialData = { friends: { clearFriends: vi.fn() } };
    account = { saveAccount: vi.fn() };
    nav = { goBack: vi.fn() };

    mocks.useAppUiState.mockReturnValue(ui);
    mocks.useSessionUiState.mockReturnValue(sessionUi);
    mocks.useSocialState.mockReturnValue(socialState);
    mocks.useCatalog.mockReturnValue(catalog);
    mocks.useWorkoutData.mockReturnValue(workout);
    mocks.useAppNavigation.mockReturnValue(nav);
    mocks.useSocialData.mockReturnValue(socialData);
    mocks.useAccountActions.mockReturnValue(account);
  });

  it("returns the sub-hook results and the account authMode", () => {
    const args = makeArgs();
    const { result } = renderHook(() => useAppRuntime(args));

    expect(result.current.ui).toBe(ui);
    expect(result.current.sessionUi).toBe(sessionUi);
    expect(result.current.socialState).toBe(socialState);
    expect(result.current.catalog).toBe(catalog);
    expect(result.current.workout).toBe(workout);
    expect(result.current.nav).toBe(nav);
    expect(result.current.socialData).toBe(socialData);
    expect(result.current.account).toBe(account);
    expect(result.current.authMode).toBe("login");
  });

  it("passes the session state into the sub-hooks", () => {
    const args = makeArgs();
    renderHook(() => useAppRuntime(args));

    expect(mocks.useAppUiState).toHaveBeenCalledWith({ authenticated: true });
    expect(mocks.useCatalog).toHaveBeenCalledWith(
      expect.objectContaining({ authenticated: true, language: "en", showError: args.showError }),
    );
    expect(mocks.useWorkoutData).toHaveBeenCalledWith(
      expect.objectContaining({
        authenticated: true,
        authLoaded: true,
        user: args.user,
        view: "home",
        exercises: catalog.exercises,
        saveTarget: sessionUi.saveTarget,
        journalFilterListId: "list-1",
        setUser: args.setUser,
      }),
    );
    expect(mocks.useSocialData).toHaveBeenCalledWith(
      expect.objectContaining({
        friendInviteCode: "CODE",
        user: args.user,
        activeMatchId: "match-1",
      }),
    );
    expect(mocks.useAccountActions).toHaveBeenCalledWith(
      expect.objectContaining({ setUser: args.setUser, authMode: "login", language: "en" }),
    );
  });

  it("opens the planner on the exercises tab", () => {
    const args = makeArgs();
    const { result } = renderHook(() => useAppRuntime(args));

    act(() => result.current.openPlannerExercises());

    expect(ui.setPlannerTab).toHaveBeenCalledWith("exercises");
    expect(ui.setView).toHaveBeenCalledWith("planner");
  });

  it("goLogin opens the auth view, resets to login outside auth, and clears the selection", () => {
    const args = makeArgs();
    const { result } = renderHook(() => useAppRuntime(args));

    act(() => result.current.goLogin("signup" as never));

    expect(ui.setAuthMode).toHaveBeenCalledWith("login");
    expect(catalog.setSelectedExercise).toHaveBeenCalledWith(null);
    expect(ui.setAuthGateTab).toHaveBeenCalledWith("signup");
    expect(ui.setView).toHaveBeenCalledWith("auth");
  });

  it("goLogin keeps the signup form when already on the auth view", () => {
    ui.view = "auth";
    const args = makeArgs();
    const { result } = renderHook(() => useAppRuntime(args));

    act(() => result.current.goLogin());

    expect(ui.setAuthMode).not.toHaveBeenCalled();
    expect(ui.setAuthGateTab).toHaveBeenCalledWith(null);
    expect(ui.setView).toHaveBeenCalledWith("auth");
  });

  it("handleLogout revokes the session and clears local state", () => {
    const args = makeArgs();
    const { result } = renderHook(() => useAppRuntime(args));

    act(() => result.current.handleLogout());

    expect(mocks.logout).toHaveBeenCalledTimes(1);
    expect(args.setUser).toHaveBeenCalledWith(null);
    expect(args.clearMeme).toHaveBeenCalledTimes(1);
    expect(mocks.clearStoredLanguage).toHaveBeenCalledTimes(1);
    expect(sessionUi.setFinishAttempted).toHaveBeenCalledWith(false);
    expect(sessionUi.setActiveSession).toHaveBeenCalledWith(null);
    expect(sessionUi.setActiveSessionList).toHaveBeenCalledWith(null);
    expect(sessionUi.setPostFinishGuard).toHaveBeenCalledWith(false);
    expect(workout.lists.setWorkoutLists).toHaveBeenCalledWith([]);
    expect(workout.sessionData.setAllSessions).toHaveBeenCalledWith([]);
    expect(workout.weighIns.setWeighIns).toHaveBeenCalledWith(null);
    expect(socialData.friends.clearFriends).toHaveBeenCalledTimes(1);
    expect(ui.setFriendInviteCode).toHaveBeenCalledWith(null);
    expect(ui.setView).toHaveBeenCalledWith("home");
    expect(catalog.setSearchQuery).toHaveBeenCalledWith("");
    expect(catalog.setExercises).toHaveBeenCalledWith(null);
  });

  it("handleLogout still clears local state when the server call fails", async () => {
    mocks.logout.mockReturnValueOnce(Promise.reject(new Error("offline")));
    const args = makeArgs();
    const { result } = renderHook(() => useAppRuntime(args));

    act(() => result.current.handleLogout());

    expect(args.setUser).toHaveBeenCalledWith(null);
    expect(ui.setView).toHaveBeenCalledWith("home");
    await Promise.resolve();
  });
});
