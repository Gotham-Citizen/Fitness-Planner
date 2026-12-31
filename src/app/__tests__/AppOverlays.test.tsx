import { cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import type {  ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AppOverlays, type AppOverlaysArgs } from "../AppOverlays";

import "../../utils/i18n";

const mocks = vi.hoisted(() => ({
  useExerciseCatalog: vi.fn(),
  useWorkoutLists: vi.fn(),
  useSessionMutations: vi.fn(),
  useSessionData: vi.fn(),
  useWeighIns: vi.fn(),
  useJournalScroll: vi.fn(),
  useFriends: vi.fn(),
  usePkList: vi.fn(),
  useThrowInbox: vi.fn(),
  usePoints: vi.fn(),
  usePkMatch: vi.fn(),
  useLeaveGuard: vi.fn(),
  login: vi.fn(),
  proposePkExercise: vi.fn(),
  readyPkMatch: vi.fn(),
  useAppRouting: vi.fn(),
  useGuardedNavigation: vi.fn(),
  useSessionFlow: vi.fn(),
  useSocialFlow: vi.fn(),
}));

vi.mock("../../hooks/index", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../hooks/index")>();
  return {
    ...actual,
    useExerciseCatalog: (...args: unknown[]) => mocks.useExerciseCatalog(...args),
    useWorkoutLists: (...args: unknown[]) => mocks.useWorkoutLists(...args),
    useSessionMutations: (...args: unknown[]) => mocks.useSessionMutations(...args),
    useSessionData: (...args: unknown[]) => mocks.useSessionData(...args),
    useWeighIns: (...args: unknown[]) => mocks.useWeighIns(...args),
    useJournalScroll: (...args: unknown[]) => mocks.useJournalScroll(...args),
    useFriends: (...args: unknown[]) => mocks.useFriends(...args),
    usePkList: (...args: unknown[]) => mocks.usePkList(...args),
    useThrowInbox: (...args: unknown[]) => mocks.useThrowInbox(...args),
    usePoints: (...args: unknown[]) => mocks.usePoints(...args),
    usePkMatch: (...args: unknown[]) => mocks.usePkMatch(...args),
    useLeaveGuard: (...args: unknown[]) => mocks.useLeaveGuard(...args),
  };
});

vi.mock("../../lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../lib/api")>();
  return { ...actual, login: (...args: unknown[]) => mocks.login(...args) };
});

vi.mock("../../lib/index", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../lib/index")>();
  return {
    ...actual,
    proposePkExercise: (...args: unknown[]) => mocks.proposePkExercise(...args),
    readyPkMatch: (...args: unknown[]) => mocks.readyPkMatch(...args),
  };
});

vi.mock("../useAppRouting", () => ({ useAppRouting: (...args: unknown[]) => mocks.useAppRouting(...args) }));

vi.mock("../useGuardedNavigation", () => ({
  useGuardedNavigation: (...args: unknown[]) => mocks.useGuardedNavigation(...args),
}));

vi.mock("../useSessionFlow", () => ({ useSessionFlow: (...args: unknown[]) => mocks.useSessionFlow(...args) }));

vi.mock("../useSocialFlow", () => ({ useSocialFlow: (...args: unknown[]) => mocks.useSocialFlow(...args) }));

vi.mock("../AppView/viewRenderers/index", () => ({
  VIEW_RENDERERS: {
    home: (p: { view: string }) => <div data-testid="view-home">{p.view}</div>,
  },
  viewKeyFor: (p: { view: string }) => (p.view === "home" ? "home" : "planner"),
}));

vi.mock("../../components/index", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../components/index")>();
  const Wrapper = ({ pageTitle, children }: { pageTitle?: string; children?: React.ReactNode }) => (
    <div data-testid="template" data-title={pageTitle}>{children}</div>
  );
  return {
    ...actual,
    AuthTemplate: Wrapper,
    PlannerTemplate: Wrapper,
    AccountView: (p: { user?: { name?: string } }) => <div data-testid="account-view">{p.user?.name}</div>,
    AddFriendView: () => <div data-testid="add-friend-view" />,
    FriendsView: () => <div data-testid="friends-view" />,
    PkHistoryView: (p: { onOpen: (id: string | number) => void; onDelete: (id: string | number) => void; onBack: () => void }) => (
      <div data-testid="pk-history-view">
        <button type="button" onClick={() => p.onOpen("m1")}>open</button>
        <button type="button" onClick={() => p.onDelete("m1")}>delete</button>
        <button type="button" onClick={p.onBack}>back</button>
      </div>
    ),
    PkResultView: (p: { match: unknown; onBack: () => void }) => (
      <div data-testid="pk-result-view">
        <span>{p.match ? "match" : "none"}</span>
        <button type="button" onClick={p.onBack}>back</button>
      </div>
    ),
    WorkoutSessionView: () => <div data-testid="session-view" />,
    WorkoutSummaryView: () => <div data-testid="summary-view" />,
    PlanScheduleView: () => <div data-testid="plan-schedule-view" />,
    SavePanel: ({ onClose }: { onClose: () => void }) => (
      <div data-testid="save-panel"><button type="button" onClick={onClose}>close</button></div>
    ),
    CustomExerciseForm: ({ onClose }: { onClose: () => void }) => (
      <div data-testid="custom-form"><button type="button" onClick={onClose}>close</button></div>
    ),
    EditWorkoutView: ({ onClose, effortScale }: { onClose: () => void; effortScale?: string }) => (
      <div data-testid="edit-workout" data-effort={effortScale}><button type="button" onClick={onClose}>close</button></div>
    ),
    ThrowHitOverlay: () => <div data-testid="throw-overlay" />,
  };
});

vi.mock("../../components/templates/index", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../components/templates/index")>();
  const Wrapper = ({ pageTitle, children, main }: { pageTitle?: string; children?: React.ReactNode; main?: React.ReactNode }) => (
    <div data-testid="template" data-title={pageTitle}>{children ?? main}</div>
  );
  return { ...actual, AuthTemplate: Wrapper, PlannerTemplate: Wrapper };
});

vi.mock("../../components/molecules/SavePanel/SavePanel", () => ({
  SavePanel: ({ onClose }: { onClose: () => void }) => (
    <div data-testid="save-panel"><button type="button" onClick={onClose}>close</button></div>
  ),
}));

vi.mock("../../components/molecules/CustomExerciseForm/CustomExerciseForm", () => ({
  CustomExerciseForm: ({ onClose }: { onClose: () => void }) => (
    <div data-testid="custom-form"><button type="button" onClick={onClose}>close</button></div>
  ),
}));

vi.mock("../../components/organisms/EditWorkoutView/EditWorkoutView", () => ({
  EditWorkoutView: ({ onClose, effortScale }: { onClose: () => void; effortScale?: string }) => (
    <div data-testid="edit-workout" data-effort={effortScale}><button type="button" onClick={onClose}>close</button></div>
  ),
}));

vi.mock("../../components/organisms/ThrowHitOverlay/ThrowHitOverlay", () => ({
  ThrowHitOverlay: () => <div data-testid="throw-overlay" />,
}));

vi.mock("../../components/templates/AuthTemplate/AuthTemplate", () => ({
  AuthTemplate: ({ pageTitle, children }: { pageTitle?: React.ReactNode; children?: React.ReactNode }) => (
    <div data-testid="template" data-title={pageTitle}>{children}</div>
  ),
}));

vi.mock("../../components/templates/PlannerTemplate/PlannerTemplate", () => ({
  PlannerTemplate: ({ pageTitle, main }: { pageTitle?: React.ReactNode; main?: React.ReactNode }) => (
    <div data-testid="template" data-title={pageTitle}>{main}</div>
  ),
}));

vi.mock("../../components/organisms/AccountView/AccountView", () => ({
  AccountView: (p: { user?: { name?: string } }) => <div data-testid="account-view">{p.user?.name}</div>,
}));

vi.mock("../../components/organisms/AddFriendView/AddFriendView", () => ({
  AddFriendView: () => <div data-testid="add-friend-view" />,
}));

vi.mock("../../components/organisms/FriendsView/FriendsView", () => ({
  FriendsView: () => <div data-testid="friends-view" />,
}));

vi.mock("../../components/organisms/PkHistoryView/PkHistoryView", () => ({
  PkHistoryView: (p: { onOpen: (id: string | number) => void; onDelete: (id: string | number) => void; onBack: () => void }) => (
    <div data-testid="pk-history-view">
      <button type="button" onClick={() => p.onOpen("m1")}>open</button>
      <button type="button" onClick={() => p.onDelete("m1")}>delete</button>
      <button type="button" onClick={p.onBack}>back</button>
    </div>
  ),
}));

vi.mock("../../components/organisms/PkResultView/PkResultView", () => ({
  PkResultView: (p: { match: unknown; onBack: () => void }) => (
    <div data-testid="pk-result-view">
      <span>{p.match ? "match" : "none"}</span>
      <button type="button" onClick={p.onBack}>back</button>
    </div>
  ),
}));

vi.mock("../../components/organisms/WorkoutSessionView/WorkoutSessionView", () => ({
  WorkoutSessionView: () => <div data-testid="session-view" />,
}));

vi.mock("../../components/organisms/WorkoutSummaryView/WorkoutSummaryView", () => ({
  WorkoutSummaryView: () => <div data-testid="summary-view" />,
}));

vi.mock("../../components/organisms/PlanScheduleView/PlanScheduleView", () => ({
  PlanScheduleView: () => <div data-testid="plan-schedule-view" />,
}));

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

vi.mock("../../components/molecules/LeavePrompt/LeavePrompt", () => ({
  LeavePrompt: (props: { postFinish?: boolean; addFlow?: boolean }) => (
    <div data-testid="leave-prompt" data-post={String(props.postFinish)} data-add={String(props.addFlow)} />
  ),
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

beforeEach(() => {
  vi.stubGlobal("matchMedia", makeMatchMedia());
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
  vi.clearAllMocks();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("AppOverlays", () => {
const baseArgs = () => ({
    saveTarget: null,
    setSaveTarget: vi.fn(),
    workoutLists: [],
    handleAddToList: vi.fn(async () => undefined),
    handleCreateListFromSave: vi.fn(async () => ({ ok: true })),
    handleRenameList: vi.fn(async () => null),
    authenticated: false,
    showCustomForm: false,
    hierarchy: [],
    equipments: [],
    handleCreateExercise: vi.fn(async () => null),
    handleCloseCustomForm: vi.fn(),
    editingList: null,
    pendingAddList: null,
    handleCloseEditWorkout: vi.fn(),
    handleEditAddExercise: vi.fn(),
    handleOpenCustomInEdit: vi.fn(),
    handleRemoveExercise: vi.fn(async () => undefined),
    handleUpdateWorkoutSettings: vi.fn(async () => undefined),
    handleReorderExercises: vi.fn(async () => undefined),
    handleRemoveList: vi.fn(async () => undefined),
    user: { id: "u1", effortScale: "rir" },
    throwBatch: null,
    dismissThrow: vi.fn(),
    toast: null,
    leavePromptOpen: false,
    stay: vi.fn(),
    leave: vi.fn(),
    leaveReaction: null,
    postFinishGuard: false,
    hasActiveSession: false,
  }) as unknown as AppOverlaysArgs;

it("renders nothing guarded while unauthenticated", async () => {
    const args = baseArgs();
    render(<AppOverlays {...args} saveTarget={{ id: "e1" } as never} showCustomForm editingList={{ id: "l1" } as never} />);
    expect(document.querySelector('[data-testid="save-panel"]')).toBeNull();
    expect(document.querySelector('[data-testid="custom-form"]')).toBeNull();
    await waitFor(() => expect(document.querySelector('[data-testid="edit-workout"]')).toBeInTheDocument(), { timeout: 10000 });
  });

it("renders the authenticated overlays and throws the batch", async () => {
    const args = baseArgs();
    render(
      <AppOverlays
        {...args}
        authenticated
        saveTarget={{ id: "e1" } as never}
        showCustomForm
        editingList={{ id: "l1" } as never}
        pendingAddList={null}
        throwBatch={{ itemIds: ["i1"], items: [], key: "k", fromName: "Ada" } as never}
      />,
    );
    await waitFor(() => expect(document.querySelector('[data-testid="save-panel"]')).toBeInTheDocument(), { timeout: 10000 });
    expect(document.querySelector('[data-testid="custom-form"]')).toBeInTheDocument();
    expect(document.querySelector('[data-testid="edit-workout"]')).toBeInTheDocument();
    expect(document.querySelector('[data-testid="throw-overlay"]')).toBeInTheDocument();
    fireEvent.click(document.querySelector('[data-testid="save-panel"] button') as HTMLElement);
    expect(args.setSaveTarget).toHaveBeenCalledWith(null);
    fireEvent.click(document.querySelector('[data-testid="custom-form"] button') as HTMLElement);
    expect(args.handleCloseCustomForm).toHaveBeenCalled();
    fireEvent.click(document.querySelector('[data-testid="edit-workout"] button') as HTMLElement);
    expect(args.handleCloseEditWorkout).toHaveBeenCalled();
  });

it("hides the editor while adding to a list", () => {
    render(
      <AppOverlays
        {...baseArgs()}
        editingList={{ id: "l1" } as never}
        pendingAddList={{ id: "l1", name: "Push" }}
      />,
    );
    expect(document.querySelector('[data-testid="edit-workout"]')).toBeNull();
  });
  });

describe("AppOverlays branches", () => {
const baseProps = (): Record<string, unknown> => ({
    saveTarget: null,
    setSaveTarget: vi.fn(),
    workoutLists: [],
    handleAddToList: vi.fn(async () => undefined),
    handleCreateListFromSave: vi.fn(async () => ({ status: "created", list: { id: "l1", name: "New" } })),
    handleRenameList: vi.fn(async () => null),
    authenticated: true,
    showCustomForm: false,
    hierarchy: [],
    equipments: [],
    handleCreateExercise: vi.fn(async () => null),
    handleCloseCustomForm: vi.fn(),
    editingList: null,
    pendingAddList: null,
    handleCloseEditWorkout: vi.fn(),
    handleEditAddExercise: vi.fn(),
    handleOpenCustomInEdit: vi.fn(),
    handleRemoveExercise: vi.fn(async () => undefined),
    handleUpdateWorkoutSettings: vi.fn(async () => undefined),
    handleReorderExercises: vi.fn(async () => undefined),
    handleRemoveList: vi.fn(async () => undefined),
    user: null as { id: string; effortScale?: string } | null,
    throwBatch: null,
    dismissThrow: vi.fn(),
    toast: null,
    leavePromptOpen: false,
    stay: vi.fn(),
    leave: vi.fn(),
    leaveReaction: null,
    postFinishGuard: false,
    hasActiveSession: false,
  });

it("passes a default effort scale and leave-prompt flags", async () => {
    const props = baseProps();
    props.editingList = { id: "l1", name: "Push", exercises: [] } as never;
    const asOverlayProps = () => props as unknown as Parameters<typeof AppOverlays>[0];
    const { findByTestId, rerender } = render(<AppOverlays {...asOverlayProps()} />);
    expect((await findByTestId("edit-workout")).getAttribute("data-effort")).toBe("rir");

    props.user = { id: "u1" };
    rerender(<AppOverlays {...asOverlayProps()} />);
    expect((await findByTestId("edit-workout")).getAttribute("data-effort")).toBe("rir");

    props.leavePromptOpen = true;
    props.postFinishGuard = true;
    props.hasActiveSession = false;
    props.pendingAddList = { id: "l2", name: "Pull" };
    rerender(<AppOverlays {...asOverlayProps()} />);
    expect((await findByTestId("leave-prompt")).getAttribute("data-post")).toBe("true");
    expect((await findByTestId("leave-prompt")).getAttribute("data-add")).toBe("true");

    props.hasActiveSession = true;
    props.postFinishGuard = false;
    rerender(<AppOverlays {...asOverlayProps()} />);
    expect((await findByTestId("leave-prompt")).getAttribute("data-post")).toBe("false");
  });
  });
