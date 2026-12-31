import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { SavePanel } from "../molecules/SavePanel/SavePanel";

import "../../utils/i18n";

const reducedMatchMedia = () => ({
  matches: true,
  media: "",
  onchange: null,
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
  addListener: vi.fn(),
  removeListener: vi.fn(),
  dispatchEvent: vi.fn(() => false),
});

beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(reducedMatchMedia));
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
});

describe("SavePanel and useSavePanel", () => {
const list = { id: "l1", name: "Push", exercises: [] };

it("renders lists, adds and creates a list", async () => {
    const onAddToList = vi.fn();
    const onCreateList = vi.fn().mockResolvedValue({ status: "created", list: { id: "l2", name: "Arms", exercises: [] } });
    const { container } = render(
      <SavePanel
        exercise={{ id: "e1", name: "Bench Press" } as never}
        workoutLists={[list as never]}
        onAddToList={onAddToList}
        onCreateList={onCreateList}
        onClose={vi.fn()}
      />,
    );
    expect(container.querySelector(".save-panel")).toBeInTheDocument();
    fireEvent.click(container.querySelector(".add-button") as HTMLElement);
    expect(onAddToList).toHaveBeenCalledWith("l1");
    expect(container.querySelector(".added-badge")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /new/i }));
    const input = container.querySelector(".create-list-form input") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "Arms" } });
    fireEvent.submit(container.querySelector(".create-list-form") as HTMLFormElement);
    await waitFor(() => expect(onCreateList).toHaveBeenCalledWith("Arms"));
    expect(container.querySelector(".create-list-form")).toBeNull();
  });

it("shows the empty state and conflict confirmation outside the list", async () => {
    const onAddToList = vi.fn();
    const onCreateList = vi.fn().mockResolvedValue({ status: "conflict", existing: { id: "gone", name: "Old" }, proposed: "old" });
    const onRenameList = vi.fn().mockResolvedValue(null);
    const { container } = render(
      <SavePanel
        exercise={{ id: "e1", name: "Bench" } as never}
        workoutLists={[]}
        onAddToList={onAddToList}
        onCreateList={onCreateList}
        onRenameList={onRenameList}
        onClose={vi.fn()}
      />,
    );
    expect(container.querySelector(".save-empty")).toBeInTheDocument();
    fireEvent.click(container.querySelector(".save-empty button") as HTMLElement);
    const input = container.querySelector(".create-list-form input") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "old" } });
    fireEvent.submit(container.querySelector(".create-list-form") as HTMLFormElement);
    await waitFor(() => expect(container.querySelector(".rename-confirm")).toBeInTheDocument());
    fireEvent.click(container.querySelector(".rename-confirm button") as HTMLElement);
    await waitFor(() => expect(onRenameList).toHaveBeenCalled());
    expect(container.querySelector(".rename-confirm")).toBeNull();
  });

it("renders exercise media and resolves a duplicate create while busy", async () => {
    const props = {
      workoutLists: [list as never],
      onAddToList: vi.fn(),
      onCreateList: vi.fn(),
      onClose: vi.fn(),
    };
    const { container, rerender } = render(
      <SavePanel
        {...props}
        exercise={{ id: "e1", name: "Bench", gif_url: "https://cdn.test/a.gif" } as never}
      />,
    );
    expect(container.querySelector(".save-panel-placeholder")).toBeNull();
    rerender(
      <SavePanel
        {...props}
        exercise={{ id: "e1", name: "Bench", gif_url: "", image: "https://cdn.test/a.png" } as never}
      />,
    );
    expect(container.querySelector(".save-panel-placeholder")).toBeNull();
    rerender(<SavePanel {...props} exercise={{ id: "e1", name: "Bench" } as never} />);
    expect(container.querySelector(".save-panel-placeholder")).toBeInTheDocument();

    let resolveAdd: (() => void) | null = null;
    const onAddToList = vi.fn(() => new Promise<void>((resolve) => { resolveAdd = resolve; }));
    const onCreateList = vi.fn().mockResolvedValue({ status: "duplicate", existing: { id: "l1", name: "Push" } });
    const duplicate = render(
      <SavePanel
        exercise={{ id: "e1", name: "Bench" } as never}
        workoutLists={[list as never]}
        onAddToList={onAddToList}
        onCreateList={onCreateList}
        onClose={vi.fn()}
      />,
    );
    fireEvent.click(duplicate.container.querySelector(".save-create button") as HTMLElement);
    const input = duplicate.container.querySelector(".create-list-form input") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "push" } });
    const submit = duplicate.container.querySelector(".create-list-form button[type=submit]") as HTMLButtonElement;
    const before = submit.textContent;
    fireEvent.submit(duplicate.container.querySelector(".create-list-form") as HTMLFormElement);
    await waitFor(() => expect(onAddToList).toHaveBeenCalledWith("l1"));
    await waitFor(() => expect(submit.textContent).not.toBe(before));
    await act(async () => {
      resolveAdd?.();
      await Promise.resolve();
    });
    await waitFor(() => expect(duplicate.container.querySelector(".create-list-form")).toBeNull());
  });
  });
