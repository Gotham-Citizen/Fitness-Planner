import { describe, expect, it, vi } from "vitest";

import type { BuildAppViewPropsArgs } from "../appViewProps";
import { buildAppViewProps } from "../appViewProps";

const makeArgs = (overrides: Partial<BuildAppViewPropsArgs> = {}): BuildAppViewPropsArgs => {
  const fn = vi.fn();
  return {
    t: fn as unknown as BuildAppViewPropsArgs["t"],
    i18n: { language: "en" },
    user: { id: "u1", name: "Sam" },
    authenticated: true,
    theme: "dark",
    handlePickTheme: fn,
    handleLogout: fn,
    activeSession: null,
    activeSessionList: null,
    memeReaction: null,
    dismissMeme: fn,
    showError: fn,
    ui: {
      activeView: "home",
      setView: fn,
      setPlannerTab: fn,
      journalFilterListId: null,
      setJournalFilterListId: fn,
      journalDateKey: null,
      setJournalDateKey: fn,
      plannerTab: "exercises",
      focusSearchOnNextPlanner: false,
      clearFocusOnNextPlanner: fn,
    },
    nav: { handleSearchChange: fn, navigateBack: fn },
    guards: {
      guardedGoHome: fn,
      guardedLogin: fn,
      guardedOpenAddFriend: fn,
      guardedBackFromAddFriend: fn,
      guardedBackFromSession: fn,
    },
    routing: { showAuthGate: false },
    catalog: {
      exercises: null,
      selected: null,
      selectedExercise: null,
      searchQuery: "",
      searching: false,
      searchResults: [],
      hierarchy: [],
      selectedTarget: null,
      selectedCategory: null,
      sortAlpha: false,
      sortByDifficulty: false,
      handleSelectCategory: fn,
      handleSelectTarget: fn,
      handleSelectEquipment: fn,
      handleCloseDetail: fn,
      handleOpenFromWorkout: fn,
      handleSelectMuscle: fn,
      handleSelectExercise: fn,
      setSelectedExercise: fn,
      setSearchQuery: fn,
      setSortAlpha: fn,
      setSortByDifficulty: fn,
    },
    lists: {
      workoutLists: [],
      handleCreateList: fn,
      handleRenameList: fn,
      handleRemoveList: fn,
      handleAddPreset: fn,
    },
    mutations: { handleLogSet: fn, handleUpdateSet: fn, handleDeleteSet: fn },
    sessionUi: {
      setSaveTarget: fn,
      setRecentRequested: fn,
      streakSnapshot: null,
      streakReturnView: "home",
    },
    sessionData: {
      invalidFinishIds: new Set(),
      recovery: [],
      recoveryLoading: false,
      recentRows: { touched: [], unexplored: [] },
      recentLoading: false,
      allSessions: [],
      journalSessions: [],
      journalLoading: false,
      exerciseTotal: 0,
      inactiveNudge: null,
    },
    weighInsData: {
      weighIns: [],
      savingWeighIn: false,
      handleLogWeighIn: fn,
      handleDeleteWeighIn: fn,
      handleSetTargetWeight: fn,
    },
    history: {
      historySessions: [],
      historyList: null,
      historySummarySession: null,
      historySummaryList: null,
      historyReturnView: "journal",
      setHistorySessions: fn,
      setHistoryList: fn,
      setHistorySummaryList: fn,
      handleShowHistory: fn,
      handleShowAllHistory: fn,
      handleOpenJournalSession: fn,
      handleOpenPersonalRecords: fn,
      handleOpenStreak: fn,
      handleDoneStreak: fn,
      handleOpenPersonalRecordsSession: fn,
      handleBackFromHistory: fn,
      handleOpenHistorySummary: fn,
      handleBackFromHistorySummary: fn,
      handleDeleteHistorySession: fn,
      handleClearHistorySessions: fn,
    },
    session: {
      startingSession: false,
      summarySession: null,
      summaryList: null,
      handleStartSession: fn,
      handleStartFirstScheduledWorkout: fn,
      handleFinishSession: fn,
      handleDoneSummary: fn,
    },
    listActions: {
      pendingAddList: null,
      pendingAddExerciseIds: new Set(),
      handleEditWorkout: fn,
      handleEditAddExercise: fn,
      handleSaveDirect: fn,
      handleCardSave: fn,
      handleCancelAddExercise: fn,
      handleFinishAddExercise: fn,
    },
    exerciseCrud: { handleUpdateExercise: fn, handleDeleteExercise: fn },
    account: {
      authMode: "login",
      handleAuth: fn,
      savingQuestionnaire: false,
      handleUpdateProfile: fn,
      handleDeleteAccount: fn,
      handleUpdateQuestionnaire: fn,
      questionnaireReturnView: "home",
      setQuestionnaireReturnView: fn,
    },
    friendsData: {
      friends: { loading: false, busy: false, searching: false },
      pk: { matches: [], busy: false },
    },
    socialFlow: {
      friendProfile: null,
      handleAddFriend: fn,
      handleSearchFriend: fn,
      clearFriendProfile: fn,
      handleAcceptFriend: fn,
      handleCancelFriendRequest: fn,
      handleRemoveFriend: fn,
      handleThrowTo: fn,
    },
    socialState: {
      pkMatchId: null,
      pkResultMatchId: null,
      pkPick: null,
      throwBusy: false,
    },
    shop: {
      points: 0,
      items: [],
      costs: {},
      today: 0,
      redeeming: false,
      redeem: fn,
    },
    pkFlow: {
      handleStartPk: fn,
      handleCancelPk: fn,
      handleOpenPk: fn,
      handleAcceptPk: fn,
      handleDeclinePk: fn,
      handleOpenPkHistory: fn,
      handleDeletePkMatch: fn,
      handleOpenPkExercisePicker: fn,
      handleSavePkPick: fn,
      handleBackFromPkHistory: fn,
      handleOpenPkResultFromHistory: fn,
      handleBackFromPk: fn,
      handleStartPkSession: fn,
      handleResumePkSession: fn,
      handleOpenPkResult: fn,
      handleDonePkResult: fn,
    },
    ...overrides,
  } as unknown as BuildAppViewPropsArgs;
};

describe("buildAppViewProps", () => {
  it("maps runtime state to the shell props", () => {
    const args = makeArgs();
    const result = buildAppViewProps(args);
    expect(result.banner).toBeNull();
    expect(result.librarySidebar).toBeNull();
    expect(result.homeInactiveReaction).toBeNull();
    expect(result.viewProps).toEqual(
      expect.objectContaining({
        view: "home",
        language: "en",
        showAuthGate: false,
        authenticated: true,
        t: args.t,
        theme: "dark",
        user: args.user,
        pkMatches: [],
        points: 0,
      }),
    );
    expect(result.viewProps.handleLogout).toBe(args.handleLogout);
    expect(result.viewProps.setSelectedExercise).toBe(args.catalog.setSelectedExercise);
  });

  it("builds the pick banner, library sidebar and inactive reaction when present", () => {
    const reaction = { id: "shame", title: "Missed you" };
    const list = { id: "l1", name: "Push", exercises: [] };
    const args = makeArgs({
      catalog: {
        ...makeArgs().catalog,
        exercises: [],
      } as unknown as BuildAppViewPropsArgs["catalog"],
      listActions: {
        ...makeArgs().listActions,
        pendingAddList: list as unknown as BuildAppViewPropsArgs["listActions"]["pendingAddList"],
        pendingAddExerciseIds: new Set(["e1"]),
      } as unknown as BuildAppViewPropsArgs["listActions"],
      sessionData: {
        ...makeArgs().sessionData,
        inactiveNudge: { userId: "u1", reaction },
      } as unknown as BuildAppViewPropsArgs["sessionData"],
      socialState: {
        ...makeArgs().socialState,
        pkPick: { matchId: "m1", addedIds: ["e1"] },
      } as unknown as BuildAppViewPropsArgs["socialState"],
      routing: { showAuthGate: true } as unknown as BuildAppViewPropsArgs["routing"],
    });
    const result = buildAppViewProps(args);
    expect(result.banner).not.toBeNull();
    expect(result.librarySidebar).toBeNull();
    expect(result.homeInactiveReaction).toEqual(reaction);
    expect(result.viewProps.pkPick).toBe(true);
    expect(result.viewProps.pkPickAddedIds).toEqual(["e1"]);
  });

  it("renders the library sidebar when exercises are loaded and auth is not shown", () => {
    const args = makeArgs({
      catalog: {
        ...makeArgs().catalog,
        exercises: [{ id: "e1" }],
      } as unknown as BuildAppViewPropsArgs["catalog"],
    });
    const result = buildAppViewProps(args);
    expect(result.librarySidebar).not.toBeNull();
    (result.librarySidebar?.props as { onRequestRecent: () => void }).onRequestRecent();
    expect(args.sessionUi.setRecentRequested).toHaveBeenCalledWith(true);
  });
});
