import { act, render } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { App } from "../App";

type ElementLike = { type: unknown; props: Record<string, unknown> & { children: ElementLike } };
type ShellProps = {
  header: ElementLike;
  body: ElementLike;
  tabBar: ElementLike;
  overlays: ElementLike;
  error: unknown;
  dismissErrorLabel: unknown;
};

const mocks = vi.hoisted(() => {
  const fn = () => vi.fn();
  const hookState = {
    authLoaded: true,
    user: { id: "u1", name: "Sam", theme: "dark" } as { id: string; name: string; theme: string } | null,
    theme: "dark",
    error: null as string | null,
  };
  const makeRuntime = () => ({
    ui: { activeView: "home" },
    sessionUi: { saveTarget: null, setSaveTarget: fn(), postFinishGuard: false },
    socialState: {},
    catalog: { hierarchy: [], equipments: [] },
    workout: {
      lists: {
        workoutLists: [],
        handleCreateListFromSave: fn(),
        handleRenameList: fn(),
        handleRemoveList: fn(),
        editingList: null,
      },
    },
    nav: {},
    socialData: { throwInbox: { throwBatch: null, dismiss: fn() } },
    account: {},
    handleLogout: fn(),
  });
  const makeFlows = () => ({
    flow: {
      history: { historyReturnView: "journal" },
      listActions: {
        handleAddToList: fn(),
        pendingAddList: null,
        handleCloseEditWorkout: fn(),
        handleEditAddExercise: fn(),
        handleRemoveExercise: fn(),
        handleUpdateWorkoutSettings: fn(),
        handleReorderExercises: fn(),
      },
      exerciseCrud: {
        showCustomForm: false,
        handleCreateExercise: fn(),
        handleCloseCustomForm: fn(),
        handleOpenCustomInEdit: fn(),
      },
    },
    pkFlow: {},
    social: { hasSocialAlert: false },
    guards: {
      guardedGoHome: fn(),
      guardedNavigate: fn(),
      guardedLogin: fn(),
      guardedOpenAccount: fn(),
      guardedOpenFriends: fn(),
      guardedOpenShop: fn(),
      guardedSwipeNavigate: fn(),
      guardedTabNavigate: fn(),
    },
    routing: {
      showAuthGate: false,
      swipeTabsEnabled: true,
      canSwipeBack: false,
      swipeTabIndex: 0,
      pageTransition: { key: "home", depth: 0, direction: "forward", morph: false },
      handleSwipeBack: fn(),
      tabId: "home",
    },
    leaveReaction: null,
    hasActiveSession: false,
    leavePromptOpen: false,
    stay: fn(),
    leave: fn(),
  });
  return {
    fn,
    hookState,
    runtime: makeRuntime(),
    flows: makeFlows(),
    useMemeQueue: vi.fn(() => ({ current: null, enqueue: fn(), dismiss: fn(), clear: fn() })),
    useTransientError: vi.fn(() => ({
      error: hookState.error,
      showError: fn(),
      clearError: fn(),
    })),
    useToast: vi.fn(() => ({ toast: null, showToast: fn() })),
    useAppTheme: vi.fn(() => ({ theme: hookState.theme, handlePickTheme: fn() })),
    useThemeFavicon: vi.fn(),
    useAuthBootstrap: vi.fn(() => ({
      authLoaded: hookState.authLoaded,
      user: hookState.user,
      setUser: fn(),
      authenticated: Boolean(hookState.user),
    })),
    useAppLanguage: vi.fn(),
    useTranslation: vi.fn(() => ({ t: (key: string) => key, i18n: { language: "en" } })),
    updateProfile: vi.fn(() => Promise.resolve()),
    buildAppViewProps: vi.fn(() => ({ viewProps: { testProp: "view" } })),
    useAppRuntime: vi.fn(() => mocks.runtime),
    useAppFlows: vi.fn(() => mocks.flows),
    PagePush: vi.fn((...args: unknown[]) => { void args; return null; }),
    SwipeTabs: vi.fn((...args: unknown[]) => { void args; return null; }),
    MobileTabBar: vi.fn((...args: unknown[]) => { void args; return null; }),
    AppHeader: vi.fn((...args: unknown[]) => { void args; return null; }),
    AppShell: vi.fn((...args: unknown[]) => { void args; return null; }),
    AppOverlays: vi.fn((...args: unknown[]) => { void args; return null; }),
    AppView: vi.fn((...args: unknown[]) => { void args; return null; }),
    LoadingScreen: vi.fn((...args: unknown[]) => { void args; return null; }),
  };
});

vi.mock("react-i18next", () => ({
  useTranslation: mocks.useTranslation,
  initReactI18next: { type: "3rdParty", init: () => {} },
}));
vi.mock("../../hooks/index", () => ({
  useMemeQueue: mocks.useMemeQueue,
  useTransientError: mocks.useTransientError,
  useToast: mocks.useToast,
  useAppTheme: mocks.useAppTheme,
  useThemeFavicon: mocks.useThemeFavicon,
  useAuthBootstrap: mocks.useAuthBootstrap,
  useAppLanguage: mocks.useAppLanguage,
}));
vi.mock("../../components/atoms/PagePush/PagePush", () => ({ PagePush: mocks.PagePush }));
vi.mock("../../components/atoms/SwipeTabs/SwipeTabs", () => ({
  SwipeTabs: mocks.SwipeTabs,
}));
vi.mock("../../components/molecules/MobileTabBar/MobileTabBar", () => ({
  MobileTabBar: mocks.MobileTabBar,
}));
vi.mock("../../components/organisms/AppHeader/AppHeader", () => ({
  AppHeader: mocks.AppHeader,
}));
vi.mock("../../components/templates/AppShell/AppShell", () => ({
  AppShell: mocks.AppShell,
}));
vi.mock("../AppOverlays", () => ({ AppOverlays: mocks.AppOverlays }));
vi.mock("../AppView/AppView", () => ({ AppView: mocks.AppView }));
vi.mock("../appViewProps", () => ({ buildAppViewProps: mocks.buildAppViewProps }));
vi.mock("../LoadingScreen", () => ({ LoadingScreen: mocks.LoadingScreen }));
vi.mock("../useAppRuntime", () => ({ useAppRuntime: mocks.useAppRuntime }));
vi.mock("../useAppFlows", () => ({ useAppFlows: mocks.useAppFlows }));
vi.mock("../../lib/index", () => ({ updateProfile: mocks.updateProfile }));

const shellCall = (): ShellProps => mocks.AppShell.mock.calls[0]?.[0] as ShellProps;

const resetMocks = () => {
  mocks.buildAppViewProps.mockReturnValue({ viewProps: { testProp: "view" } });
  mocks.useAppTheme.mockReturnValue({ theme: mocks.hookState.theme, handlePickTheme: mocks.fn() });
  mocks.useTransientError.mockReturnValue({
    error: mocks.hookState.error,
    showError: mocks.fn(),
    clearError: mocks.fn(),
  });
  mocks.useAuthBootstrap.mockReturnValue({
    authLoaded: mocks.hookState.authLoaded,
    user: mocks.hookState.user,
    setUser: mocks.fn(),
    authenticated: Boolean(mocks.hookState.user),
  });
  mocks.useAppRuntime.mockReturnValue(mocks.runtime);
  mocks.useAppFlows.mockReturnValue(mocks.flows);
};

describe("App", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.hookState.authLoaded = true;
    mocks.hookState.user = { id: "u1", name: "Sam", theme: "dark" };
    mocks.hookState.theme = "dark";
    mocks.hookState.error = null;
    resetMocks();
  });

  it("shows the loading screen until auth bootstrap finishes", () => {
    mocks.hookState.authLoaded = false;
    mocks.hookState.user = null;
    resetMocks();
    render(<App />);
    expect(mocks.LoadingScreen.mock.calls[0]?.[0]).toEqual({ label: "nav.loading" });
    expect(mocks.AppShell).not.toHaveBeenCalled();
  });

  it("assembles the shell, header, overlays and view props", () => {
    render(<App />);

    expect(mocks.useAppLanguage).toHaveBeenCalled();
    expect(mocks.useThemeFavicon).toHaveBeenCalledWith("dark");
    expect(mocks.buildAppViewProps).toHaveBeenCalledWith(
      expect.objectContaining({
        t: expect.any(Function),
        user: mocks.hookState.user,
        authenticated: true,
        theme: "dark",
        handleLogout: mocks.runtime.handleLogout,
      }),
    );
    const shell = shellCall();
    const swipe = shell.body;
    expect(swipe.type).toBe(mocks.SwipeTabs);
    expect(swipe.props).toEqual(expect.objectContaining({ enabled: true, activeIndex: 0 }));
    const push = swipe.props.children;
    expect(push.type).toBe(mocks.PagePush);
    expect(push.props).toEqual(
      expect.objectContaining({ pageKey: "home", depth: 0, directionHint: "forward", morph: false }),
    );
    expect(push.props.children.type).toBe(mocks.AppView);
    expect(push.props.children.props).toEqual({ testProp: "view" });

    const header = shell.header;
    expect(header.type).toBe(mocks.AppHeader);
    expect(header.props).toEqual(
      expect.objectContaining({
        view: "home",
        userName: "Sam",
        historyReturnView: "journal",
        hasAlert: false,
      }),
    );
    const overlays = shell.overlays;
    expect(overlays.type).toBe(mocks.AppOverlays);
    expect(overlays.props).toEqual(
      expect.objectContaining({
        authenticated: true,
        user: mocks.hookState.user,
        toast: null,
        leavePromptOpen: false,
        hasActiveSession: false,
      }),
    );
    expect(shell.tabBar.type).toBe(mocks.MobileTabBar);
    expect(shell.tabBar.props).toEqual(expect.objectContaining({ active: "home" }));
    expect(shell).toEqual(
      expect.objectContaining({
        error: null,
        dismissErrorLabel: "common.dismissError",
      }),
    );
  });

  it("syncs the account theme and skips writes when it already matches", () => {
    mocks.hookState.user = { id: "u1", name: "Sam", theme: "light" };
    resetMocks();
    render(<App />);
    expect(mocks.updateProfile).toHaveBeenCalledWith({ theme: "dark" });

    mocks.updateProfile.mockClear();
    mocks.hookState.user = { id: "u1", name: "Sam", theme: "dark" };
    resetMocks();
    render(<App />);
    expect(mocks.updateProfile).not.toHaveBeenCalled();
  });

  it("renders guests with the default user name and hides the auth gate", () => {
    mocks.hookState.user = null;
    mocks.hookState.error = "Boom";
    resetMocks();
    render(<App />);
    const shell = shellCall();
    expect(shell.header.props).toEqual(
      expect.objectContaining({ userName: "user", authenticated: false }),
    );
    expect(shell.overlays.props).toEqual(
      expect.objectContaining({ authenticated: false }),
    );
    expect(shell).toEqual(expect.objectContaining({ error: "Boom" }));
  });

  it("turns off the swipe back edge while the auth gate is shown", () => {
    mocks.flows.routing.canSwipeBack = true;
    try {
      render(<App />);
      expect(shellCall().body.props.backEdge).toBe(true);

      mocks.flows.routing.showAuthGate = true;
      render(<App />);
      const secondShell = mocks.AppShell.mock.calls[1]?.[0] as ShellProps;
      expect(secondShell.body.props.backEdge).toBe(false);
    } finally {
      mocks.flows.routing.canSwipeBack = false;
      mocks.flows.routing.showAuthGate = false;
    }
  });

  it("treats a missing stored theme as dark during the account theme sync", () => {
    mocks.hookState.user = { id: "u1", name: "Sam", theme: "" };
    mocks.hookState.theme = "dark";
    resetMocks();
    render(<App />);
    expect(mocks.updateProfile).not.toHaveBeenCalled();
  });

  it("swallows a failed theme sync write", async () => {
    mocks.hookState.user = { id: "u1", name: "Sam", theme: "light" };
    resetMocks();
    mocks.updateProfile.mockRejectedValueOnce(new Error("offline"));
    render(<App />);
    await act(async () => { await Promise.resolve(); });
    expect(mocks.updateProfile).toHaveBeenCalledWith({ theme: "dark" });
  });
});
