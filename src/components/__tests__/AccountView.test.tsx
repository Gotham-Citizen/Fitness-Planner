import { cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AccountView } from "../organisms";

import "../../utils/i18n";

const matchMediaMock = () => ({
  matches: true,
  media: "",
  onchange: null,
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
  addListener: vi.fn(),
  removeListener: vi.fn(),
  dispatchEvent: vi.fn(() => false),
});

const baseUser = {
  id: "u1",
  name: "Alex",
  email: "alex@example.com",
  bodyweight: 70,
  bodyweightUnit: "kg",
  targetWeight: 80,
  gender: "male",
  unit: "kg",
  effortScale: "rir",
  language: "en",
  memeMode: "cat",
  showMuscleBubbles: 1,
  createdAt: "2026-01-01T00:00:00Z",
};

const utilsMocks = vi.hoisted(() => ({
  decode: vi.fn(),
}));

const qrMocks = vi.hoisted(() => ({
  toDataURL: vi.fn(),
}));

const mediaQuery = (matches: boolean) => ({
  matches,
  media: "",
  onchange: null,
  addListener: vi.fn(),
  removeListener: vi.fn(),
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
  dispatchEvent: vi.fn(() => false),
});

vi.mock("../../utils/index", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../utils/index")>();
  return {
    ...actual,
    decodeFriendCodeFromImage: (...args: unknown[]) => utilsMocks.decode(...args),
  };
});

vi.mock("qrcode", () => ({
  default: {
    toDataURL: (...args: unknown[]) => qrMocks.toDataURL(...args),
  },
}));

describe("AccountView part 1", () => {
  beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })));
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

  afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

  describe("AccountView name fallback", () => {
const baseUser = {
    id: "u1",
    name: "Alex",
    email: "alex@example.com",
    bodyweight: 70,
    bodyweightUnit: "kg",
    targetWeight: 80,
    gender: "male",
    unit: "kg",
    effortScale: "rir",
    language: "en",
    memeMode: "cat",
    showMuscleBubbles: 1,
    createdAt: "2026-01-01T00:00:00Z",
  };

const props = {
    theme: "sakura",
    onUpdateProfile: vi.fn(async () => undefined),
    onLogout: vi.fn(),
    onOpenTimerAlerts: vi.fn(),
    onOpenQuestionnaire: vi.fn(),
    onOpenPlanSchedule: vi.fn(),
  };

it("shows the placeholder name and initial when the name is missing or blank", () => {
    const noName = { ...baseUser } as Record<string, unknown>;
    delete noName.name;
    const { container, rerender } = render(<AccountView {...props} user={noName as never} />);
    expect(container.querySelector(".account-title")).toHaveTextContent("user");
    expect(container.querySelector(".account-avatar")).toHaveTextContent("U");

    rerender(<AccountView {...props} user={{ ...baseUser, name: "   " } as never} />);
    expect(container.querySelector(".account-title")).toHaveTextContent("user");
    expect(container.querySelector(".account-avatar")).toHaveTextContent("U");
  });
  });
});

describe("AccountView part 2", () => {
  beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(matchMediaMock));
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

  afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
});

  describe("AccountView", () => {
it("shows loading without a user and the profile with one", () => {
    const props = {
      theme: "sakura",
      onUpdateProfile: vi.fn().mockResolvedValue(undefined),
      onLogout: vi.fn(),
      onOpenTimerAlerts: vi.fn(),
      onOpenQuestionnaire: vi.fn(),
      onOpenPlanSchedule: vi.fn(),
    };
    const { container, rerender } = render(<AccountView {...props} user={null} />);
    expect(container.querySelector(".loading")).toBeInTheDocument();
    rerender(<AccountView {...props} user={baseUser as never} />);
    expect(container.querySelector(".account-view")).toBeInTheDocument();
    expect(container.querySelector(".account-avatar")).toHaveTextContent("A");
    const editButton = container.querySelector(".account-row-edit-btn") as HTMLButtonElement;
    fireEvent.click(editButton);
    expect(container.querySelector(".account-edit")).toBeInTheDocument();
  });
  });
});

describe("AccountView part 3", () => {
  beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(() => mediaQuery(true)));
  vi.stubGlobal("ResizeObserver", class {
    observe = vi.fn();
    disconnect = vi.fn();
    unobserve = vi.fn();
  });
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

  afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  Reflect.deleteProperty(navigator, "clipboard");
});

  describe("AccountView cards and pickers", () => {
const user = {
    id: "u1",
    name: "Alex",
    email: "alex@example.com",
    bodyweight: 70,
    bodyweightUnit: "kg",
    targetWeight: 80,
    gender: "male",
    unit: "kg",
    effortScale: "rir",
    language: "en",
    memeMode: "cat",
    showMuscleBubbles: 1,
    createdAt: "2026-01-01T00:00:00Z",
  };

const renderAccount = () => {
    const onUpdateProfile = vi.fn(async () => undefined);
    const onSetTargetWeight = vi.fn(async () => undefined);
    const onPickTheme = vi.fn();
    const onLogout = vi.fn();
    const onDeleteAccount = vi.fn(async () => undefined);
    const onOpenTimerAlerts = vi.fn();
    const onOpenQuestionnaire = vi.fn();
    const onOpenPlanSchedule = vi.fn();
    render(
      <AccountView
        user={user as never}
        theme="sakura"
        onPickTheme={onPickTheme}
        onUpdateProfile={onUpdateProfile}
        onSetTargetWeight={onSetTargetWeight}
        onLogout={onLogout}
        onDeleteAccount={onDeleteAccount}
        onOpenTimerAlerts={onOpenTimerAlerts}
        onOpenQuestionnaire={onOpenQuestionnaire}
        onOpenPlanSchedule={onOpenPlanSchedule}
      />,
    );
    return {
      onUpdateProfile,
      onSetTargetWeight,
      onPickTheme,
      onLogout,
      onDeleteAccount,
      onOpenTimerAlerts,
      onOpenPlanSchedule,
    };
  };

const closeSheet = async (selector: string) => {
    const option = document.querySelector(selector) as HTMLElement;
    expect(option).toBeInTheDocument();
    fireEvent.click(option);
    await waitFor(() => expect(document.querySelector(".sheet")).toBeNull());
  };

it("edits email and bodyweight from the personal card", async () => {
    const callbacks = renderAccount();
    const personalCard = [...document.querySelectorAll(".account-card")]
      .find((card) => card.querySelector(".account-row-edit-btn")) as HTMLElement;

    fireEvent.click(personalCard.querySelectorAll(".account-row-edit-btn")[0]);
    const emailEdit = personalCard.querySelector(".account-edit") as HTMLElement;
    const emailInput = emailEdit.querySelector("input") as HTMLInputElement;
    expect(emailInput).toBeInTheDocument();
    fireEvent.change(emailInput, { target: { value: "bad" } });
    expect(emailEdit.querySelector(".account-edit-row button")).toBeDisabled();
    fireEvent.click(emailEdit.querySelectorAll(".account-edit-row button")[1]);
    expect(personalCard.querySelector(".account-edit")).toBeNull();

    fireEvent.click(personalCard.querySelectorAll(".account-row-edit-btn")[1]);
    const bodyweightEdit = personalCard.querySelector(".account-edit") as HTMLElement;
    const weightInput = bodyweightEdit.querySelector("input") as HTMLInputElement;
    const weightSelect = bodyweightEdit.querySelector("select") as HTMLSelectElement;
    fireEvent.change(weightSelect, { target: { value: "lbs" } });
    fireEvent.change(weightInput, { target: { value: "80" } });
    fireEvent.click(bodyweightEdit.querySelectorAll(".account-edit-row button")[0]);
    await waitFor(() =>
      expect(callbacks.onUpdateProfile).toHaveBeenCalledWith({ bodyweight: 80, bodyweightUnit: "lbs" }),
    );
    expect(callbacks.onSetTargetWeight).toHaveBeenCalled();

    fireEvent.click(personalCard.querySelector(".account-row-expand") as HTMLElement);
    await closeSheet(".sheet .menu-item:not(.is-active)[aria-label]");
    expect(callbacks.onUpdateProfile).toHaveBeenCalledWith({ gender: "female" });
  });

it("opens every preference picker and the shortcut rows", async () => {
    const callbacks = renderAccount();
    const prefsCard = [...document.querySelectorAll(".account-card")]
      .find((card) => card.querySelector(".account-row--theme")) as HTMLElement;
    const rows = prefsCard.querySelectorAll<HTMLElement>(".account-row-expand");
    expect(rows).toHaveLength(8);

    fireEvent.click(rows[0]);
    await closeSheet('.sheet .menu-item[aria-label="lbs"]');
    expect(callbacks.onUpdateProfile).toHaveBeenCalledWith({ unit: "lbs" });

    fireEvent.click(rows[1]);
    await closeSheet('.sheet .menu-item[aria-label="RPE"]');
    expect(callbacks.onUpdateProfile).toHaveBeenCalledWith({ effortScale: "rpe" });

    fireEvent.click(rows[2]);
    await closeSheet(".sheet .menu-item.is-active");
    expect(callbacks.onUpdateProfile).toHaveBeenCalledTimes(2);

    fireEvent.click(rows[3]);
    await closeSheet(".sheet .menu-item:not(.is-active)");
    expect(callbacks.onPickTheme).toHaveBeenCalled();

    fireEvent.click(rows[4]);
    expect(callbacks.onOpenTimerAlerts).toHaveBeenCalled();

    fireEvent.click(rows[5]);
    await closeSheet(".sheet .menu-item:not(.is-active)");
    expect(callbacks.onUpdateProfile).toHaveBeenCalledWith({ showMuscleBubbles: 0 });

    fireEvent.click(rows[6]);
    await closeSheet(".sheet .menu-item:not(.is-active)");
    expect(callbacks.onUpdateProfile).toHaveBeenCalledWith({ memeMode: "off" });

    fireEvent.click(rows[7]);
    expect(callbacks.onOpenPlanSchedule).toHaveBeenCalled();
  });

it("logs out and confirms or cancels account deletion", async () => {
    const callbacks = renderAccount();
    const sessionCard = [...document.querySelectorAll(".account-card")]
      .find((card) => card.querySelector(".account-actions")) as HTMLElement;
    fireEvent.click(sessionCard.querySelectorAll(".account-actions button")[0]);
    expect(callbacks.onLogout).toHaveBeenCalled();

    const deleteButton = () => sessionCard.querySelectorAll(".account-actions button")[1] as HTMLButtonElement;
    fireEvent.click(deleteButton());
    let input = sessionCard.querySelector(".account-edit input") as HTMLInputElement;
    expect(input).toBeInTheDocument();
    fireEvent.change(input, { target: { value: "wrong@example.com" } });
    fireEvent.keyDown(input, { key: "Enter" });
    await waitFor(() => expect(sessionCard.querySelector(".account-inline-error")).toBeInTheDocument());
    fireEvent.click(sessionCard.querySelectorAll(".account-edit-row button")[1]);
    expect(sessionCard.querySelector(".account-edit")).toBeNull();

    fireEvent.click(deleteButton());
    input = sessionCard.querySelector(".account-edit input") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "alex@example.com" } });
    fireEvent.keyDown(input, { key: "Enter" });
    await waitFor(() => expect(callbacks.onDeleteAccount).toHaveBeenCalled());

    fireEvent.click(sessionCard.querySelectorAll(".account-edit-row button")[0]);
    await waitFor(() => expect(callbacks.onDeleteAccount).toHaveBeenCalledTimes(1));
  });
  });
});
