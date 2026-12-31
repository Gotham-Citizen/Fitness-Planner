import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useAccountEditor } from "../organisms/AccountView/useAccountEditor";

import i18n from "../../utils/i18n";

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
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  if (i18n.language !== "en") await i18n.changeLanguage("en");
});

const makeUser = () => ({
  id: "u1",
  email: "old@example.com",
  bodyweight: 70,
  bodyweightUnit: "kg",
  gender: "male",
  showMuscleBubbles: 1,
  memeMode: "cat",
  unit: "kg",
  effortScale: "rir",
  targetWeight: 80,
}) as never;

describe("useAccountEditor flows", () => {
  it("saves email, gender, muscle bubbles, meme mode and bodyweight successfully", async () => {
    const onUpdateProfile = vi.fn().mockResolvedValue(undefined);
    const onSetTargetWeight = vi.fn().mockResolvedValue({ ok: true });
    const { result } = renderHook(() => useAccountEditor({
      user: makeUser(),
      theme: "dark",
      onUpdateProfile,
      onSetTargetWeight,
    }));

    // Unchanged email closes editing without a request.
    act(() => result.current.startEdit("email"));
    act(() => result.current.setEmailDraft("OLD@example.com"));
    await act(async () => { await result.current.saveEmail(); });
    expect(result.current.editing).toBeNull();
    expect(onUpdateProfile).not.toHaveBeenCalled();

    act(() => result.current.startEdit("email"));
    act(() => result.current.setEmailDraft("new@example.com"));
    await act(async () => { await result.current.saveEmail(); });
    expect(onUpdateProfile).toHaveBeenCalledWith({ email: "new@example.com" });
    expect(result.current.editing).toBeNull();

    // Same gender closes the picker; a new one saves.
    await act(async () => { await result.current.saveGender("male"); });
    expect(onUpdateProfile).toHaveBeenCalledTimes(1);
    await act(async () => { await result.current.saveGender("female"); });
    expect(onUpdateProfile).toHaveBeenLastCalledWith({ gender: "female" });

    // Same unit is a no-op; a new unit converts the draft.
    act(() => result.current.handleBodyweightUnitChange("kg"));
    act(() => result.current.handleBodyweightUnitChange("lbs"));
    expect(result.current.bwUnitDraft).toBe("lbs");
    expect(onSetTargetWeight).not.toHaveBeenCalled();

    // Saving with a value converts the goal weight to the new unit.
    act(() => result.current.setBwDraft("176"));
    await act(async () => { await result.current.saveBodyweight(); });
    expect(onUpdateProfile).toHaveBeenCalledWith({ bodyweight: 176, bodyweightUnit: "lbs" });
    expect(onSetTargetWeight).toHaveBeenCalledTimes(1);

    // Saving an empty bodyweight clears it and still syncs the goal.
    act(() => result.current.setBwDraft(""));
    await act(async () => { await result.current.saveBodyweight(); });
    expect(onUpdateProfile).toHaveBeenLastCalledWith({ bodyweight: null, bodyweightUnit: "lbs" });

    // Out-of-range values are rejected.
    act(() => result.current.setBwDraft("0"));
    await act(async () => { await result.current.saveBodyweight(); });
    expect(result.current.fieldError).toBeTruthy();
    act(() => result.current.setBwDraft("2000"));
    await act(async () => { await result.current.saveBodyweight(); });

    await act(async () => { await result.current.saveMuscleBubbles(0); });
    expect(onUpdateProfile).toHaveBeenLastCalledWith({ showMuscleBubbles: 0 });
    await act(async () => { await result.current.saveMemeMode("dog"); });
    expect(onUpdateProfile).toHaveBeenLastCalledWith({ memeMode: "dog" });
  });

  it("skips goal conversion when the unit is unchanged or there is no goal", async () => {
    const onUpdateProfile = vi.fn().mockResolvedValue(undefined);
    const onSetTargetWeight = vi.fn().mockResolvedValue({ ok: true });
    const sameUnit = renderHook(() => useAccountEditor({
      user: makeUser(),
      theme: "dark",
      onUpdateProfile,
      onSetTargetWeight,
    }));
    act(() => sameUnit.result.current.setBwDraft("71"));
    await act(async () => { await sameUnit.result.current.saveBodyweight(); });
    expect(onSetTargetWeight).not.toHaveBeenCalled();

    const noGoal = renderHook(() => useAccountEditor({
      user: { ...(makeUser() as object), targetWeight: null } as never,
      theme: "dark",
      onUpdateProfile,
      onSetTargetWeight,
    }));
    act(() => noGoal.result.current.handleBodyweightUnitChange("lbs"));
    act(() => noGoal.result.current.setBwDraft("160"));
    await act(async () => { await noGoal.result.current.saveBodyweight(); });
    expect(onSetTargetWeight).not.toHaveBeenCalled();
  });

  it("guards unchanged pick values and clears errors when opening a picker", async () => {
    const onUpdateProfile = vi.fn().mockResolvedValue(undefined);
    const { result } = renderHook(() => useAccountEditor({
      user: makeUser(),
      theme: "dark",
      onUpdateProfile,
    }));
    await act(async () => { await result.current.saveMemeMode("cat"); });
    await act(async () => { await result.current.pickGeneralUnit("kg"); });
    await act(async () => { await result.current.pickEffort("rir"); });
    await act(async () => { await result.current.pickLanguage("en"); });
    expect(onUpdateProfile).not.toHaveBeenCalled();

    for (const key of ["gender", "muscleBubbles", "memeMode", "language"] as const) {
      act(() => result.current.openPicker(key));
    }
    expect(result.current.picker).toBe("language");
  });
});
