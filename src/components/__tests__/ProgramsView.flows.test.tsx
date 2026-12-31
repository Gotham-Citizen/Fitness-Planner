import { act, fireEvent, render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ProgramsView } from "../organisms/ProgramsView/ProgramsView";

import { PRESETS } from "../../lib/presets/index";
import i18n from "../../utils/i18n";

import type { Exercise } from "../../types/exercise";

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

describe("ProgramsView flows", () => {
  it("adds a preset and clears the search", async () => {
    const frames: FrameRequestCallback[] = [];
    vi.stubGlobal("requestAnimationFrame", vi.fn((cb: FrameRequestCallback) => {
      frames.push(cb);
      return frames.length;
    }));
    vi.stubGlobal("cancelAnimationFrame", vi.fn());
    const catalog = [...new Set(PRESETS.flatMap((p) => p.slots.map((s) => s.exercise)))].map(
      (name, index) => ({ id: String(index + 1), name, category: "chest", target: "chest", equipment: "barbell" }) as Exercise,
    );
    const onAddPreset = vi.fn().mockResolvedValue(undefined);
    const { container } = render(
      <ProgramsView
        exercises={catalog}
        questionnaire={null}
        authenticated
        onAddPreset={onAddPreset}
      />,
    );
    await waitFor(() => expect(frames.length).toBeGreaterThan(0));
    act(() => { frames.splice(0).forEach((cb) => cb(0)); });

    const tabs = container.querySelectorAll(".programs-tab");
    fireEvent.click(tabs[1] as HTMLElement);
    act(() => { frames.splice(0).forEach((cb) => cb(0)); });
    await waitFor(() => expect(container.querySelectorAll(".preset-card").length).toBeGreaterThan(0));
    const add = container.querySelector(".preset-card-add") as HTMLButtonElement;
    await act(async () => { fireEvent.click(add); });
    expect(onAddPreset).toHaveBeenCalledTimes(1);

    const search = container.querySelector(".programs-search-bar input") as HTMLInputElement;
    fireEvent.change(search, { target: { value: "push" } });
    await waitFor(() => expect(container.querySelector(".programs-results")).toBeInTheDocument());
    fireEvent.click(container.querySelector(".programs-search-bar button") as HTMLButtonElement);
    await waitFor(() => expect(container.querySelector(".programs-results")).toBeNull());
  });
});
