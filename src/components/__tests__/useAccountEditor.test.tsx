import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useAccountEditor } from "../organisms/AccountView/useAccountEditor";

import i18n from "../../utils/i18n";

vi.mock("../atoms/HoldToDeleteButton/HoldToDeleteButton", () => ({
  HoldToDeleteButton: ({
    onConfirm,
    disabled,
    children,
  }: {
    onConfirm?: () => unknown;
    disabled?: boolean;
    children?: React.ReactNode;
  }) => (
    <button type="button" disabled={disabled} onClick={() => { void onConfirm?.(); }}>
      {children}
    </button>
  ),
}));

beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(() => ({
    matches: false,
    media: "",
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(() => false),
  })));
  vi.stubGlobal("ResizeObserver", class {
    observe = vi.fn();
    disconnect = vi.fn();
    unobserve = vi.fn();
  });
});

afterEach(async () => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  if (i18n.language !== "en") await i18n.changeLanguage("en");
});

describe("useAccountEditor branches", () => {
it("covers missing profile fields and error fallback messages", async () => {
    const onUpdateProfile = vi.fn(async () => {
      throw { message: "" };
    });
    const onSetTargetWeight = vi.fn(async () => ({ ok: true }));
    const user = {
      id: "u1",
      email: undefined,
      bodyweight: null,
      bodyweightUnit: undefined,
      gender: undefined,
      showMuscleBubbles: undefined,
      targetWeight: 100,
    } as never;
    const { result } = renderHook(() => useAccountEditor({
      user,
      theme: "dark",
      onUpdateProfile,
      onSetTargetWeight,
    }));
    expect(result.current.emailDraft).toBe("");
    expect(result.current.bwDraft).toBe("");
    expect(result.current.bwUnitDraft).toBe("kg");
    act(() => result.current.startEdit("email"));
    act(() => result.current.startEdit("bodyweight"));
    expect(result.current.editing).toBe("bodyweight");
    act(() => result.current.cancelEdit());

    act(() => result.current.setEmailDraft(""));
    await act(async () => { await result.current.saveEmail(); });
    expect(result.current.fieldError).toBeTruthy();
    act(() => result.current.setEmailDraft("   "));
    await act(async () => { await result.current.saveEmail(); });
    expect(result.current.fieldError).toBeTruthy();
    onUpdateProfile.mockRejectedValueOnce({ status: 409 }).mockRejectedValueOnce({ message: "" });
    act(() => result.current.setEmailDraft("new@example.com"));
    await act(async () => {
      await expect(result.current.saveEmail()).rejects.toBeTruthy();
    });
    expect(result.current.fieldError).toBeTruthy();
    await act(async () => {
      await expect(result.current.saveEmail()).rejects.toBeTruthy();
    });
    expect(result.current.fieldError).toBeTruthy();

    await act(async () => { await result.current.saveGender("male"); });
    expect(result.current.genderError).toBeTruthy();
    await act(async () => { await result.current.saveGender(""); });
    act(() => result.current.handleBodyweightUnitChange("lbs"));
    expect(result.current.bwUnitDraft).toBe("lbs");
    await act(async () => { await expect(result.current.saveBodyweight()).rejects.toBeTruthy(); });
    expect(result.current.fieldError).toBeTruthy();
    act(() => result.current.setBwDraft("80"));
    await act(async () => { await result.current.saveBodyweight(); });
    expect(result.current.fieldError).toBeTruthy();
    await act(async () => { await result.current.saveMuscleBubbles(1); });
    await act(async () => { await result.current.saveMuscleBubbles(0); });
    expect(result.current.muscleBubbleError).toBeTruthy();
    await act(async () => { await result.current.saveMemeMode("cat"); });
    expect(result.current.memeModeError).toBeTruthy();
    await act(async () => { await result.current.pickGeneralUnit("lbs"); });
    expect(result.current.generalUnitError).toBeTruthy();
    await act(async () => { await result.current.pickEffort("rpe"); });
    expect(result.current.effortError).toBeTruthy();
    await act(async () => { await result.current.pickEffort("off"); });
    await act(async () => { await result.current.pickEffort("rir"); });
    await act(async () => { await result.current.pickLanguage("zh"); });
    expect(result.current.languageError).toBeTruthy();
  });

it("syncs the goal from a missing unit and skips a non-finite conversion", async () => {
    const onUpdateProfile = vi.fn().mockResolvedValue(undefined);
    const onSetTargetWeight = vi.fn().mockResolvedValue(undefined);
    const missingUnit = renderHook(() => useAccountEditor({
      user: { id: "u1", bodyweightUnit: undefined, targetWeight: 100 } as never,
      theme: "dark",
      onUpdateProfile,
      onSetTargetWeight,
    }));
    act(() => missingUnit.result.current.handleBodyweightUnitChange("lbs"));
    act(() => missingUnit.result.current.setBwDraft("160"));
    await act(async () => { await missingUnit.result.current.saveBodyweight(); });
    expect(onSetTargetWeight).toHaveBeenCalledTimes(1);

    const badTarget = renderHook(() => useAccountEditor({
      user: { id: "u1", bodyweightUnit: "kg", targetWeight: "bad" } as never,
      theme: "dark",
      onUpdateProfile,
      onSetTargetWeight,
    }));
    act(() => badTarget.result.current.handleBodyweightUnitChange("lbs"));
    act(() => badTarget.result.current.setBwDraft("160"));
    await act(async () => { await badTarget.result.current.saveBodyweight(); });
    expect(onSetTargetWeight).toHaveBeenCalledTimes(1);
  });
  });
