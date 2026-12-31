import { act, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PresetCard } from "../../../components/molecules/PresetCard/PresetCard";

import "../../../utils/i18n";

import type { Exercise } from "../../../types/index";

import { PRESETS, resolvePreset } from "..";

beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: false })));
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const customPreset = () => {
  const base = PRESETS[0];
  return resolvePreset(
    {
      ...base,
      slots: [
        { exercise: "Bench", sets: 3, reps: "8-10", restSecs: 45 },
        { exercise: "Missing Move", sets: 3, reps: "8-10" },
      ],
    } as never,
    [{ id: "1", name: "Bench", category: "chest", target: "chest", equipment: "barbell" } as Exercise],
  );
};

describe("PresetCard flows", () => {
  it("toggles the added state from an async add and expands the peek tray", async () => {
    const preset = customPreset();
    const onAdd = vi.fn(async () => true);
    const onOpenExercise = vi.fn();
    const { container } = render(
      <PresetCard preset={preset} onAdd={onAdd} onOpenExercise={onOpenExercise} />,
    );

    const add = container.querySelector(".preset-card-add") as HTMLButtonElement;
    await act(async () => {
      fireEvent.click(add);
      await Promise.resolve();
    });
    expect(add.className).toContain("is-added");
    // Adding again when already added toggles the local flag back off.
    await act(async () => {
      fireEvent.click(add);
      await Promise.resolve();
    });
    expect(add.className).not.toContain("is-added");

    fireEvent.click(container.querySelector(".preset-peek-toggle") as HTMLButtonElement);
    expect(container.querySelector(".preset-card-shell")).toHaveClass("is-open");
    const slots = container.querySelectorAll(".preset-slot-name");
    expect(container.querySelector(".preset-slot-rest")).toBeInTheDocument();
    fireEvent.click(slots[0] as HTMLElement);
    expect(onOpenExercise).toHaveBeenCalledWith(expect.objectContaining({ name: "Bench" }));
    // Expanding again collapses the tray.
    fireEvent.click(container.querySelector(".preset-peek-toggle") as HTMLButtonElement);
    expect(container.querySelector(".preset-card-shell")).not.toHaveClass("is-open");
  });
});
