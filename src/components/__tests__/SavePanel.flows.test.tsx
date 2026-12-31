import { fireEvent, render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { SavePanel } from "../molecules/SavePanel/SavePanel";

import "../../utils/i18n";

beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(() => ({
    matches: true,
    media: "",
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(() => false),
  })));
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
});

describe("SavePanel flows", () => {
  it("marks a list that already holds the exercise as added", () => {
    const { container } = render(
      <SavePanel
        exercise={{ id: "e1", name: "Bench" } as never}
        workoutLists={[{ id: "l1", name: "Push", exercises: [{ id: "e1" }] } as never]}
        onAddToList={vi.fn()}
        onCreateList={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    expect(container.querySelector(".save-list-row .add-button")).toBeNull();
    expect(container.querySelector(".save-list-row .added-badge")).toBeInTheDocument();
  });

  it("shows an inline rename confirm when the conflicting list is on screen", async () => {
    const onCreateList = vi.fn().mockResolvedValue({
      status: "conflict",
      existing: { id: "l1", name: "Push" },
      proposed: "push",
    });
    const onRenameList = vi.fn().mockResolvedValue(null);
    const { container } = render(
      <SavePanel
        exercise={{ id: "e1", name: "Bench" } as never}
        workoutLists={[{ id: "l1", name: "Push", exercises: [] } as never]}
        onAddToList={vi.fn()}
        onCreateList={onCreateList}
        onRenameList={onRenameList}
        onClose={vi.fn()}
      />,
    );
    fireEvent.click(container.querySelector(".save-create > button") as HTMLElement);
    const input = container.querySelector(".create-list-form input") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "push" } });
    fireEvent.submit(container.querySelector(".create-list-form") as HTMLFormElement);
    await waitFor(() => expect(container.querySelector(".save-list-row .rename-confirm")).toBeInTheDocument());
  });
});
