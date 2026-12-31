import { act, fireEvent, render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ProgramsResults } from "../organisms/ProgramsView/ProgramsCards";
import { ProgramsView } from "../organisms/ProgramsView/ProgramsView";

import { PRESETS } from "../../lib/presets/index";
import i18n from "../../utils/i18n";

import type { Exercise } from "../../types/exercise";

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

describe("ProgramsView branches", () => {
it("covers cached and stale sections and null exercises", async () => {
    const frames: FrameRequestCallback[] = [];
    vi.stubGlobal("requestAnimationFrame", vi.fn((cb: FrameRequestCallback) => {
      frames.push(cb);
      return frames.length;
    }));
    vi.stubGlobal("cancelAnimationFrame", vi.fn());
    const catalog = [...new Set(PRESETS.flatMap((p) => p.slots.map((s) => s.exercise)))].map(
      (name, index) => ({ id: String(index + 1), name, category: "chest", target: "chest", equipment: "barbell" }) as Exercise,
    );
    const { container, rerender, unmount } = render(
      <ProgramsView
        exercises={catalog}
        questionnaire={{ goal: "build", equipment: "gym", daysPerWeek: 3 } as never}
        workoutLists={null as never}
        authenticated
      />,
    );
    await waitFor(() => expect(frames.length).toBeGreaterThan(0));
    act(() => { frames.splice(0).forEach((cb) => cb(0)); });
    await waitFor(() => expect(container.querySelectorAll(".preset-card").length).toBeGreaterThan(0));
    rerender(
      <ProgramsView
        exercises={[...catalog]}
        questionnaire={null}
        workoutLists={[{}]}
        authenticated
      />,
    );
    act(() => { frames.splice(0).forEach((cb) => cb(0)); });
    rerender(
      <ProgramsView
        exercises={catalog}
        questionnaire={null}
        workoutLists={[{ name: "Push Day" }]}
        authenticated
      />,
    );
    await waitFor(() => expect(container.querySelectorAll(".preset-card").length).toBeGreaterThan(0));
    const tabs = container.querySelectorAll(".programs-tab");
    fireEvent.click(tabs[1] as HTMLElement);
    fireEvent.click(tabs[2] as HTMLElement);
    const goals = container.querySelectorAll(".target-chip");
    goals.forEach((chip) => fireEvent.click(chip));
    fireEvent.click(tabs[3] as HTMLElement);
    const parts = container.querySelectorAll(".target-chip");
    parts.forEach((chip) => fireEvent.click(chip));
    fireEvent.click(tabs[4] as HTMLElement);
    const search = container.querySelector(".programs-search-bar input") as HTMLInputElement;
    fireEvent.change(search, { target: { value: "push" } });
    await waitFor(() => expect(container.querySelector(".programs-results")).toBeInTheDocument());
    fireEvent.change(search, { target: { value: "" } });
    unmount();

    const nullEx = render(
      <ProgramsView exercises={null} questionnaire={null} authenticated />,
    );
    await waitFor(() => expect(nullEx.container.querySelectorAll(".programs-tab").length).toBeGreaterThan(0));
    const nullTabs = nullEx.container.querySelectorAll(".programs-tab");
    fireEvent.click(nullTabs[2] as HTMLElement);
    nullEx.container.querySelectorAll(".target-chip").forEach((chip) => fireEvent.click(chip));
    fireEvent.click(nullTabs[3] as HTMLElement);
    nullEx.container.querySelectorAll(".target-chip").forEach((chip) => fireEvent.click(chip));
    fireEvent.click(nullTabs[4] as HTMLElement);
    fireEvent.click(nullTabs[0] as HTMLElement);
    const nullSearch = nullEx.container.querySelector(".programs-search-bar input") as HTMLInputElement;
    fireEvent.change(nullSearch, { target: { value: "push" } });
    await waitFor(() => expect(nullEx.container.querySelector(".programs-results")).toBeInTheDocument());
    nullEx.unmount();
  }, 60000);

it("shows the guest empty state, CTA and empty search results", () => {
    const onOpenAuth = vi.fn();
    const { container, unmount } = render(
      <ProgramsView exercises={null} questionnaire={null} authenticated={false} onOpenAuth={onOpenAuth} />,
    );
    const tabs = container.querySelectorAll(".programs-tab");
    fireEvent.click(tabs[1] as HTMLElement);
    const cta = container.querySelector(".programs-recommend-empty-cta") as HTMLButtonElement;
    expect(cta).toBeInTheDocument();
    fireEvent.click(cta);
    expect(onOpenAuth).toHaveBeenCalled();
    unmount();

    const recommend = render(
      <ProgramsView
        exercises={null}
        questionnaire={{ goal: "build", equipment: "gym", daysPerWeek: 3 } as never}
        authenticated
      />,
    );
    expect(recommend.container.querySelectorAll(".preset-card").length).toBeGreaterThan(0);
    recommend.unmount();

    const empty = render(
      <ProgramsResults results={[]} query="zzz" addingId={null} isPresetAdded={() => false} />,
    );
    expect(empty.container.querySelector(".programs-empty")).toHaveTextContent("zzz");
    empty.unmount();
  });
  });
