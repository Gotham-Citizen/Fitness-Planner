import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach,describe, expect, it, vi } from "vitest";

import { EditWorkoutHeader } from "../molecules";

import "../../utils/i18n";

import type {  WorkoutList } from "../../types/index";

describe("EditWorkoutHeader (part 1)", () => {
const list: WorkoutList = { id: "l1", name: "Push", exercises: [] };

describe("EditWorkoutHeader branches", () => {
  it("calls onBack and passes the ignored list id to a provided onRename", async () => {
    const onBack = vi.fn();
    const onRename = vi.fn((): WorkoutList => ({ id: "l1", name: "Push Day", exercises: [] }));
    const { container } = render(<EditWorkoutHeader list={list} onBack={onBack} onRename={onRename} />);

    fireEvent.click(container.querySelector(".edit-workout-back") as HTMLButtonElement);
    expect(onBack).toHaveBeenCalledTimes(1);
    expect(container.querySelector(".rename-dialog")).toBeNull();

    fireEvent.click(container.querySelector(".edit-workout-rename-button") as HTMLButtonElement);
    expect(container.querySelector(".rename-dialog")).toBeInTheDocument();

    const input = screen.getByDisplayValue("Push");
    fireEvent.change(input, { target: { value: "Push Day" } });
    const buttons = screen.getAllByRole("button");
    fireEvent.click(buttons.at(-1) as HTMLButtonElement);

    await waitFor(() => expect(container.querySelector(".rename-dialog")).toBeNull());
    expect(onRename).toHaveBeenCalledWith("l1", "Push Day", {
      checkConflict: true,
      ignoreId: "l1",
    });
  });

  it("returns null from the rename wrapper when onRename is missing", async () => {
    const { container } = render(<EditWorkoutHeader list={list} onBack={vi.fn()} />);
    fireEvent.click(container.querySelector(".edit-workout-rename-button") as HTMLButtonElement);
    expect(container.querySelector(".rename-dialog")).toBeInTheDocument();

    const buttons = screen.getAllByRole("button");
    const save = buttons.at(-1) as HTMLButtonElement;
    fireEvent.click(save);
    expect(save).toBeDisabled();
    await waitFor(() => expect(save).toBeEnabled());

    expect(container.querySelector(".rename-dialog")).toBeInTheDocument();
  });
});
});

describe("EditWorkoutHeader (part 2)", () => {
const list = { id: "l1", name: "Push", exercises: [] } as unknown as WorkoutList;

beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: true })));
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("EditWorkoutHeader dialog close", () => {
it("closes the rename dialog from its cancel button", () => {
    const onRename = vi.fn();
    const { container } = render(<EditWorkoutHeader list={list} onBack={vi.fn()} onRename={onRename} />);
    fireEvent.click(container.querySelector(".edit-workout-rename-button") as HTMLButtonElement);
    const dialog = container.querySelector(".rename-dialog") as HTMLElement;
    expect(dialog).toBeInTheDocument();
    fireEvent.click(dialog.querySelectorAll("button")[0]);
    expect(container.querySelector(".rename-dialog")).toBeNull();
    expect(onRename).not.toHaveBeenCalled();
  });
  });
});
