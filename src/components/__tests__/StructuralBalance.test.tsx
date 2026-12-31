import { act, fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { StructuralBalance } from "../organisms/StructuralBalance/StructuralBalance";

import i18n from "../../utils/i18n";

import type { Exercise } from "../../types/exercise";
import type { Session } from "../../types/workout";

describe("StructuralBalance branches", () => {
const exercise = (id: string, name: string, nameZh?: string) =>
    ({ id, name, nameZh, equipment: "barbell" }) as Exercise;

const sessionWith = (sets: Array<[string, number, number]>) =>
    ({
      completedAt: "2026-01-05T10:00:00Z",
      sets: sets.map(([exercise_id, reps, weight]) => ({ exercise_id, reps, weight, weight_unit: "kg" })),
    }) as unknown as Session;

const renderBalance = (props: Partial<Parameters<typeof StructuralBalance>[0]> = {}) =>
    render(
      <StructuralBalance
        sessions={[]}
        exercises={[]}
        bodyweightKg={70}
        {...props}
      />,
    );

afterEach(async () => {
    if (i18n.language !== "en") {
      await act(async () => {
        await i18n.changeLanguage("en");
      });
    }
    vi.restoreAllMocks();
  });

it("shows every status badge, anchor data and raw ids for missing exercises", () => {
    const { container } = renderBalance({
      exercises: [exercise("0030", "Close-grip bench press"), exercise("0047", "Incline bench press")],
      sessions: [
        sessionWith([
          ["0030", 1, 100],
          ["0047", 1, 90],
          ["0031", 1, 30],
        ]),
      ],
    });
    const text = container.textContent ?? "";
    expect(text).toContain("Balanced");
    expect(text).toContain("Borderline");
    expect(text).toContain("Weak");
    expect(text).toContain("No data");
    expect(text).toContain("you 100%");
    expect(text).toContain("you 90%");
    expect(text).toContain("you 30%");
    expect(text).toContain("0031");
    expect(text).toContain("Close-grip bench press");
    expect(container.querySelectorAll(".is-recovered").length).toBe(1);
    expect(container.querySelectorAll(".is-recovering").length).toBe(7);
    expect(container.querySelectorAll(".is-fatigued").length).toBe(1);
    expect(container.querySelector(".balance-hint")).toBeNull();
  });

it("asks for the anchor lift when only a derived lift has data", () => {
    const { container } = renderBalance({
      exercises: [exercise("0030", "Close-grip bench press"), exercise("0047", "Incline bench press")],
      sessions: [sessionWith([["0047", 1, 90]])],
    });
    const text = container.textContent ?? "";
    expect(text).toContain("log the anchor lift first");
    expect(text).toContain("Incline bench press");
    expect(text).toContain("No data");
  });

it("uses the ATG template with zero bodyweight: bodyweight hint, reps unit and needs-bodyweight note", () => {
    const { container } = renderBalance({
      bodyweightKg: 0,
      exercises: [
        exercise("0085", "Romanian deadlift"),
        exercise("0652", "Pull-up"),
      ],
      sessions: [
        sessionWith([
          ["0085", 12, 70],
          ["0652", 10, 0],
        ]),
      ],
    });
    fireEvent.click(container.querySelectorAll(".balance-tab")[2]);

    const text = container.textContent ?? "";
    expect(container.querySelector(".balance-hint")).not.toBeNull();
    expect(text).toContain("needs bodyweight");
    expect(text).toContain("10 reps (Pull-up)");
    expect(text).toContain("target 10 reps");
    expect(text).toContain("Balanced");
    expect(text).toContain("kg @ 12");
  });

it("computes a bodyweight ratio, shows you-at, and uses the Chinese exercise name", async () => {
    await act(async () => {
      await i18n.changeLanguage("zh");
    });
    const { container } = renderBalance({
      exercises: [exercise("0085", "Romanian deadlift", "罗马尼亚硬拉")],
      sessions: [sessionWith([["0085", 12, 70]])],
    });
    fireEvent.click(container.querySelectorAll(".balance-tab")[2]);

    const text = container.textContent ?? "";
    expect(text).toContain("罗马尼亚硬拉");
    expect(text).toContain("你达到 100%");
    expect(container.querySelector(".balance-hint")).toBeNull();
  });

it("falls back to raw ids when the exercise catalog is missing", () => {
    const { container } = renderBalance({ exercises: null as never, sessions: [] });
    expect(container.querySelector(".balance-section")).toBeInTheDocument();
  });
  });
