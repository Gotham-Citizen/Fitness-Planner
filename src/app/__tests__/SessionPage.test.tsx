import { render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { SessionPage } from "../SessionPage/SessionPage";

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
  };
});

vi.mock("../AppView/viewRenderers/index", () => ({
  VIEW_RENDERERS: {
    home: (p: { view: string }) => <div data-testid="view-home">{p.view}</div>,
  },
  viewKeyFor: (p: { view: string }) => (p.view === "home" ? "home" : "planner"),
}));

vi.mock("../../components/index", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../components/index")>();
  const Wrapper = ({ pageTitle, children, main }: { pageTitle?: string; children?: React.ReactNode; main?: React.ReactNode }) => (
    <div data-testid="template" data-title={pageTitle}>{children ?? main}</div>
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
    EditWorkoutView: ({ onClose }: { onClose: () => void }) => (
      <div data-testid="edit-workout"><button type="button" onClick={onClose}>close</button></div>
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
  EditWorkoutView: ({ onClose }: { onClose: () => void }) => (
    <div data-testid="edit-workout"><button type="button" onClick={onClose}>close</button></div>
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

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("thin app pages", () => {
it("renders SessionPage and returns null without a session", () => {
    const props = {
      banner: null,
      pageTitle: "Session",
      list: { id: "l1", name: "Push", exercises: [] },
      session: { id: "s1", sets: [] } as never,
      effortScale: "rir" as const,
      timerSound: "beep" as never,
      timerVibrate: 1,
      timerFlash: 0,
      defaultWeightUnit: "kg" as const,
      invalidSetIds: [],
      onLogSet: vi.fn(async () => null),
      onUpdateSet: vi.fn(async () => null),
      onDeleteSet: vi.fn(async () => null),
      onFinish: vi.fn(async () => undefined),
      onBack: vi.fn(),
    };
    const { container, rerender } = render(<SessionPage {...props} />);
    expect(document.querySelector('[data-testid="session-view"]')).toBeInTheDocument();
    rerender(<SessionPage {...props} list={null} />);
    expect(container).toBeEmptyDOMElement();
    rerender(<SessionPage {...props} session={null} />);
    expect(container).toBeEmptyDOMElement();
  });
  });
