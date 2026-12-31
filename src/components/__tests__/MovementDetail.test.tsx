import { act, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { MovementDetail } from "../organisms/MovementDetail/MovementDetail";

import { markMorphSource } from "../../lib/morph";
import "../../utils/i18n";

import type { Exercise } from "../../types/exercise";

describe("MovementDetail (part 1)", () => {
const matchMediaMock = (matches = false) => vi.fn(() => ({
  matches,
  media: "",
  onchange: null,
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
  addListener: vi.fn(),
  removeListener: vi.fn(),
  dispatchEvent: vi.fn(() => false),
}));

const reactProps = (el: Element): Record<string, (...args: never[]) => unknown> => {
  const key = Object.keys(el).find((name) => name.startsWith("__reactProps$"));
  return (el as unknown as Record<string, Record<string, (...args: never[]) => unknown>>)[key as string];
};

beforeEach(() => {
  vi.stubGlobal("matchMedia", matchMediaMock());
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("MovementDetail remaining branches", () => {
const baseExercise = {
    id: "1",
    name: "Bench Press",
    category: "chest",
    target: "chest",
    equipment: "barbell",
    difficulty: 2,
  } as unknown as Exercise;

it("waits for the morph duration when a morph source is pending", () => {
    vi.useFakeTimers();
    vi.spyOn(performance, "now").mockReturnValue(1000);
    vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
    const startViewTransition = vi.fn();
    (document as unknown as { startViewTransition?: unknown }).startViewTransition = startViewTransition;
    const card = document.createElement("div");
    card.className = "movement-card";
    card.setAttribute("data-movement-id", "1");
    const media = document.createElement("div");
    media.className = "movement-card-media";
    const img = document.createElement("img");
    media.appendChild(img);
    card.appendChild(media);
    document.body.appendChild(card);

    try {
      markMorphSource(card);
      const view = render(<MovementDetail exercise={baseExercise} onBack={vi.fn()} onSave={vi.fn()} />);
      expect(document.querySelector(".movement-detail")).not.toHaveClass("is-arriving");
      act(() => { vi.advanceTimersByTime(720); });
      expect(document.querySelector(".movement-detail")).toHaveClass("is-arriving");
      view.unmount();
    } finally {
      delete (document as unknown as { startViewTransition?: unknown }).startViewTransition;
      card.remove();
    }
  });

it("marks the content arrived right away without a morph source", () => {
    vi.useFakeTimers();
    render(<MovementDetail exercise={baseExercise} onBack={vi.fn()} onSave={vi.fn()} />);
    expect(document.querySelector(".movement-detail")).not.toHaveClass("is-arriving");
    act(() => { vi.advanceTimersByTime(16); });
    expect(document.querySelector(".movement-detail")).toHaveClass("is-arriving");
  });

it("handles an empty save click and delete failures with and without messages", async () => {
    vi.useFakeTimers();
    const exercise = { ...baseExercise, id: "custom-1" } as unknown as Exercise;
    const onUpdateExercise = vi.fn(async () => undefined);
    const onDeleteExercise = vi.fn()
      .mockRejectedValueOnce(new Error("delete broke"))
      .mockRejectedValueOnce("no-message");
    const first = render(
      <MovementDetail
        exercise={exercise}
        onBack={vi.fn()}
        onSave={vi.fn()}
        onUpdateExercise={onUpdateExercise}
        onDeleteExercise={onDeleteExercise}
      />,
    );
    fireEvent.click(document.querySelector(".detail-manage button") as HTMLElement);
    const input = document.querySelector(".detail-edit-row input") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "   " } });
    const save = document.querySelector(".detail-edit-row button") as HTMLButtonElement;
    act(() => { reactProps(save).onClick(); });
    expect(onUpdateExercise).not.toHaveBeenCalled();
    first.unmount();

    const renderForDelete = () => render(
      <MovementDetail
        exercise={exercise}
        onBack={vi.fn()}
        onSave={vi.fn()}
        onUpdateExercise={onUpdateExercise}
        onDeleteExercise={onDeleteExercise}
      />,
    );
    const one = renderForDelete();
    const holdOne = document.querySelector(".detail-manage button:last-child") as HTMLButtonElement;
    fireEvent.pointerDown(holdOne, { pointerId: 1, button: 0 });
    await act(async () => { vi.advanceTimersByTime(2000); });
    expect(document.querySelector(".auth-error")).toHaveTextContent("delete broke");
    one.unmount();

    const two = renderForDelete();
    const holdTwo = document.querySelector(".detail-manage button:last-child") as HTMLButtonElement;
    fireEvent.pointerDown(holdTwo, { pointerId: 1, button: 0 });
    await act(async () => { vi.advanceTimersByTime(2000); });
    expect(document.querySelector(".auth-error")).toHaveTextContent(/failed to delete|delete/i);
    two.unmount();
  });
  });
});

describe("MovementDetail (part 2)", () => {
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("MovementDetail", () => {
it("renders instructions, media and back/save actions", () => {
    vi.useFakeTimers();
    const onBack = vi.fn();
    const onSave = vi.fn();
    const exercise = {
      id: "1",
      name: "Bench Press",
      category: "chest",
      target: "chest",
      equipment: "barbell",
      difficulty: 2,
      gif_url: "https://img.test/a.gif",
      secondary_muscles: ["triceps"],
      instruction_steps: { en: ["Step one", "Step two"] },
    } as unknown as Exercise;
    const first = render(<MovementDetail exercise={exercise} onBack={onBack} onSave={onSave} />);
    expect(document.querySelector(".movement-detail")).not.toHaveClass("is-arriving");
    act(() => {
      vi.advanceTimersByTime(20);
    });
    expect(document.querySelector(".movement-detail")).toHaveClass("is-arriving");
    expect(document.querySelectorAll(".instruction-step")).toHaveLength(2);
    expect(document.querySelector(".movement-detail-gif")).toBeInTheDocument();
    expect(document.querySelector(".tag-custom")).toBeNull();
    fireEvent.click(document.querySelector(".back-button") as HTMLElement);
    fireEvent.click(document.querySelector(".save-button") as HTMLElement);
    expect(onBack).toHaveBeenCalled();
    expect(onSave).toHaveBeenCalled();
    first.unmount();

    const plain = { id: "2", name: "Plain Move", category: "back", target: "back", equipment: "bodyweight" } as unknown as Exercise;
    const view = render(<MovementDetail exercise={plain} onBack={onBack} onSave={onSave} saveLabel="Add" lang="zh" />);
    expect(view.container.querySelector(".movement-detail-placeholder")).toBeInTheDocument();
    expect(view.container.querySelector(".movement-detail-empty")).toBeInTheDocument();
    expect(view.container.querySelector(".save-button")).toHaveTextContent("Add");
    view.unmount();

    const prose = {
      id: "3",
      name: "Prose Move",
      category: "back",
      target: "back",
      equipment: "bodyweight",
      instructions: { en: "Hold the position." },
      difficulty: 9,
    } as unknown as Exercise;
    const proseView = render(<MovementDetail exercise={prose} onBack={onBack} onSave={onSave} />);
    expect(proseView.container.querySelector(".movement-detail-instructions p")).toHaveTextContent("Hold the position.");
  });

it("renames and deletes custom movements with error handling", async () => {
    const onUpdateExercise = vi.fn()
      .mockResolvedValueOnce({ id: "custom-1" })
      .mockRejectedValueOnce(new Error("rename broke"))
      .mockRejectedValueOnce("no-message");
    const onDeleteExercise = vi.fn(async () => undefined);
    const exercise = {
      id: "custom-1",
      name: "My Move",
      category: "chest",
      target: "chest",
      equipment: "dumbbell",
      difficulty: 3,
      instruction_steps: [],
    } as unknown as Exercise;
    render(
      <MovementDetail
        exercise={exercise}
        onBack={vi.fn()}
        onSave={vi.fn()}
        onUpdateExercise={onUpdateExercise}
        onDeleteExercise={onDeleteExercise}
        lang="en"
      />,
    );
    expect(document.querySelector(".tag-custom")).toBeInTheDocument();
    expect(document.querySelector(".movement-detail-empty")).toBeInTheDocument();

    fireEvent.click(document.querySelector(".detail-manage button") as HTMLElement);
    const input = () => document.querySelector(".detail-edit-row input") as HTMLInputElement;
    fireEvent.change(input(), { target: { value: "  " } });
    expect(document.querySelector(".detail-edit-row button")).toBeDisabled();
    fireEvent.change(input(), { target: { value: "New Name" } });
    await act(async () => {
      fireEvent.click(document.querySelector(".detail-edit-row button") as HTMLElement);
    });
    expect(onUpdateExercise).toHaveBeenCalledWith("custom-1", { name: "New Name" });
    expect(document.querySelector(".detail-edit-row")).toBeNull();

    fireEvent.click(document.querySelector(".detail-manage button") as HTMLElement);
    fireEvent.change(input(), { target: { value: "Broken" } });
    await act(async () => {
      fireEvent.click(document.querySelector(".detail-edit-row button") as HTMLElement);
    });
    expect(document.querySelector(".auth-error")).toHaveTextContent("rename broke");

    fireEvent.click(document.querySelectorAll(".detail-edit-row button")[0]);
    await act(async () => {
      fireEvent.click(document.querySelector(".detail-edit-row button") as HTMLElement);
    });
    expect(document.querySelector(".auth-error")).toBeInTheDocument();
    fireEvent.click(document.querySelectorAll(".detail-edit-row button")[1]);
    expect(document.querySelector(".detail-edit-row")).toBeNull();

    vi.useFakeTimers();
    const hold = document.querySelector(".detail-manage button:last-child") as HTMLButtonElement;
    fireEvent.pointerDown(hold, { pointerId: 1, button: 0 });
    await act(async () => {
      vi.advanceTimersByTime(2000);
    });
    expect(onDeleteExercise).toHaveBeenCalledWith("custom-1");
  });
  });
});
