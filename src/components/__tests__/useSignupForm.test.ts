import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { useSignupForm } from "../organisms/AuthView/useSignupForm";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: "en" } }),
  initReactI18next: { type: "3rdParty", init: () => {} },
}));

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const setup = (overrides: { email?: string; password?: string } = {}) => {
  const onAuth = vi.fn().mockResolvedValue(undefined);
  const focusStepHeading = vi.fn();
  const hook = renderHook(() =>
    useSignupForm({
      email: overrides.email ?? "alex@example.com",
      password: overrides.password ?? "secret12",
      onAuth,
      focusStepHeading,
    }),
  );
  return { ...hook, onAuth, focusStepHeading };
};

const fillValid = (form: ReturnType<typeof setup>["result"]["current"]) => {
  act(() => {
    form.setName("Alex");
    form.setGender("male");
    form.setGoal("build");
    form.setExperience("beginner");
    form.setDaysPerWeek("3");
    form.setEquipment("gym");
    form.setBodyweight("70");
    form.setMemeMode("cat");
  });
};

describe("useSignupForm", () => {
  it("validates each wizard step, moves next/back and clamps at the edges", () => {
    const { result: r, focusStepHeading } = setup();
    const form = () => r.current;

    expect(form().step).toBe(1);
    expect(form().stepAnswersComplete()).toBe(true);
    act(() => form().goNext());
    expect(form().error).toBe("auth.errName");
    expect(form().step).toBe(1);

    act(() => form().setName("A"));
    act(() => form().goNext());
    expect(form().error).toBe("auth.errName");

    act(() => form().setName("Alex"));
    act(() => form().goNext());
    expect(form().step).toBe(2);
    expect(focusStepHeading).toHaveBeenCalled();

    expect(form().stepAnswersComplete()).toBe(false);
    act(() => form().goNext());
    expect(form().error).toBe("auth.errGender");
    act(() => form().setGender("male"));
    expect(form().stepAnswersComplete()).toBe(true);
    act(() => form().goNext());
    expect(form().step).toBe(3);

    act(() => form().goNext());
    expect(form().error).toBe("auth.errGoal");
    act(() => form().setGoal("build"));
    act(() => form().goNext());
    expect(form().error).toBe("auth.errExperience");
    act(() => form().setExperience("beginner"));
    expect(form().stepAnswersComplete()).toBe(true);
    act(() => form().goNext());
    expect(form().step).toBe(4);
    expect(form().stepAnswersComplete()).toBe(true);
    act(() => form().goNext());
    expect(form().step).toBe(5);

    expect(form().stepAnswersComplete()).toBe(false);
    act(() => form().goNext());
    expect(form().error).toBe("auth.errDays");
    act(() => form().setDaysPerWeek("3"));
    expect(form().stepAnswersComplete()).toBe(true);
    act(() => form().setScheduleMode("rotation"));
    expect(form().stepAnswersComplete()).toBe(true);
    act(() => form().goNext());
    expect(form().step).toBe(6);

    act(() => form().goNext());
    expect(form().error).toBe("auth.errEquipment");
    act(() => form().setEquipment("gym"));
    expect(form().stepAnswersComplete()).toBe(true);
    act(() => form().goNext());
    expect(form().step).toBe(7);

    expect(form().stepAnswersComplete()).toBe(false);
    act(() => form().goNext());
    expect(form().error).toBe("auth.errBodyweight");
    act(() => form().setBodyweight("70"));
    expect(form().stepAnswersComplete()).toBe(true);
    act(() => form().goNext());
    expect(form().step).toBe(8);

    expect(form().stepAnswersComplete()).toBe(false);
    act(() => form().goNext());
    expect(form().error).toBe("auth.errMeme");
    act(() => form().setMemeMode("cat"));
    expect(form().stepAnswersComplete()).toBe(true);
    act(() => form().goNext());
    expect(form().step).toBe(9);
    act(() => form().goNext());
    expect(form().step).toBe(9);

    act(() => form().goBack());
    expect(form().step).toBe(8);
    expect(form().error).toBeNull();
    act(() => form().restart());
    expect(form().step).toBe(1);
    expect(form().submitFailed).toBe(false);
    act(() => form().goBack());
    expect(form().step).toBe(1);

    act(() => form().clearError());
    expect(form().error).toBeNull();
  });

  it("derives the loop preview, focus toggles and loop part clamps", () => {
    const { result: r } = setup();
    const form = () => r.current;

    expect(form().loopPreview).toHaveLength(7);
    expect(form().loopPreview[0]).toEqual({ key: 0, kind: "workout", label: "auth.workoutShort1" });
    expect(form().loopPreview[1].kind).toBe("workout");
    expect(form().loopPreview[2].kind).toBe("rest");

    act(() => form().changeLoopPart("workoutDays", -5));
    expect(form().workoutDays).toBe(1);
    act(() => form().changeLoopPart("workoutDays", 99));
    expect(form().workoutDays).toBe(6);
    act(() => form().changeLoopPart("restDays", 1));
    expect(form().restDays).toBe(2);
    act(() => form().changeLoopPart("restDays", -9));
    expect(form().restDays).toBe(1);

    expect(form().focus).toEqual(["full-body"]);
    act(() => form().toggleFocus("chest"));
    expect(form().focus).toEqual(["chest"]);
    act(() => form().toggleFocus("back"));
    expect(form().focus).toEqual(["chest", "back"]);
    act(() => form().toggleFocus("chest"));
    expect(form().focus).toEqual(["back"]);
    act(() => form().toggleFocus("back"));
    expect(form().focus).toEqual(["full-body"]);
    act(() => form().toggleFocus("chest"));
    act(() => form().toggleFocus("full-body"));
    expect(form().focus).toEqual(["full-body"]);
  });

  it("reports every submit validation error and the matching step", async () => {
    const { result: r } = setup();
    const form = () => r.current;
    fillValid(form());

    act(() => form().setName(""));
    await act(async () => { await form().submit(); });
    expect(form().error).toBe("auth.errName");
    expect(form().step).toBe(1);

    act(() => form().setName("Alex"));
    act(() => form().setGoal(""));
    await act(async () => { await form().submit(); });
    expect(form().error).toBe("auth.errGoal");
    expect(form().step).toBe(3);

    act(() => form().setGoal("build"));
    act(() => form().setExperience(""));
    await act(async () => { await form().submit(); });
    expect(form().error).toBe("auth.errExperience");
    expect(form().step).toBe(3);

    act(() => form().setExperience("beginner"));
    act(() => form().setDaysPerWeek(""));
    await act(async () => { await form().submit(); });
    expect(form().error).toBe("auth.errDays");
    expect(form().step).toBe(5);

    act(() => form().setDaysPerWeek("3"));
    act(() => form().setEquipment(""));
    await act(async () => { await form().submit(); });
    expect(form().error).toBe("auth.errEquipment");
    expect(form().step).toBe(6);

    act(() => form().setEquipment("gym"));
    act(() => form().setBodyweight("10"));
    await act(async () => { await form().submit(); });
    expect(form().error).toBe("auth.errBodyweight");
    expect(form().step).toBe(7);

    act(() => form().setBodyweight("70"));
    act(() => form().setMemeMode(""));
    await act(async () => { await form().submit(); });
    expect(form().error).toBe("auth.errMeme");
    expect(form().step).toBe(8);

    act(() => form().setMemeMode("cat"));
    act(() => form().setSessionMinutes("30"));
    const badEmail = setup({ email: "bad" });
    fillValid(badEmail.result.current);
    await act(async () => { await badEmail.result.current.submit(); });
    expect(badEmail.result.current.error).toBe("auth.errEmail");
    expect(badEmail.onAuth).not.toHaveBeenCalled();

    const badPass = setup({ password: "1234567" });
    fillValid(badPass.result.current);
    await act(async () => { await badPass.result.current.submit(); });
    expect(badPass.result.current.error).toBe("auth.errPass");
    expect(badPass.onAuth).not.toHaveBeenCalled();
  });

  it("submits a rotation plan and passes the answers to onAuth", async () => {
    const fetchMock = vi.fn(async () => json({ user: { id: "u1", name: "Alex" } }));
    vi.stubGlobal("fetch", fetchMock);
    const { result: r, onAuth } = setup();
    const form = () => r.current;
    fillValid(form());
    act(() => {
      form().setScheduleMode("rotation");
      form().setGeneratePlan("yes");
      form().setSessionMinutes("");
      form().setGender("");
    });
    await act(async () => { await form().submit(); });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(onAuth).toHaveBeenCalledWith(
      { id: "u1", name: "Alex" },
      "signup",
      {
        generatePlan: true,
        answers: expect.objectContaining({
          goal: "build",
          scheduleMode: "rotation",
          daysPerWeek: expect.any(Number),
          sessionMinutes: undefined,
        }),
      },
    );
    expect(form().loading).toBe(false);
  });

  it("submits the chosen session length", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json({ user: { id: "u1", name: "Alex" } })));
    const { result: r, onAuth } = setup();
    fillValid(r.current);
    act(() => r.current.setSessionMinutes("30"));
    await act(async () => { await r.current.submit(); });
    expect(onAuth).toHaveBeenCalledWith(
      { id: "u1", name: "Alex" },
      "signup",
      expect.objectContaining({
        answers: expect.objectContaining({ sessionMinutes: 30 }),
      }),
    );
  });

  it("maps a 409 to the email-taken error and other failures to the request error", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json({ error: "taken" }, 409)));
    const taken = setup();
    fillValid(taken.result.current);
    await act(async () => { await taken.result.current.submit(); });
    expect(taken.result.current.error).toBe("auth.errEmailTaken");
    expect(taken.result.current.submitFailed).toBe(true);
    expect(taken.result.current.loading).toBe(false);
    expect(taken.onAuth).not.toHaveBeenCalled();

    vi.stubGlobal("fetch", vi.fn(async () => json({ error: "boom" }, 500)));
    const failed = setup();
    fillValid(failed.result.current);
    await act(async () => { await failed.result.current.submit(); });
    expect(failed.result.current.error).toBe("auth.errRequest");
    expect(failed.result.current.submitFailed).toBe(true);
    expect(failed.result.current.loading).toBe(false);

    act(() => failed.result.current.restart());
    expect(failed.result.current.step).toBe(1);
    expect(failed.result.current.error).toBeNull();
    expect(failed.result.current.submitFailed).toBe(false);
  });
});
