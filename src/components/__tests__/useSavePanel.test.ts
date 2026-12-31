import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useSavePanel } from "../molecules/SavePanel/useSavePanel";

import "../../utils/i18n";

describe("useSavePanel (part 1)", () => {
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
it("handles create result shapes, conflicts and highlights", async () => {
    vi.useFakeTimers();
    const onAddToList = vi.fn().mockResolvedValue(undefined);
    const onCreateList = vi.fn()
      .mockResolvedValueOnce("legacy-id")
      .mockResolvedValueOnce({ status: "created", id: "id-only" })
      .mockResolvedValueOnce({ status: "conflict", existing: { id: "l1", name: "Push" }, proposed: "push" })
      .mockResolvedValueOnce({ status: "conflict", existing: { id: "l1", name: "Push" }, proposed: "push" })
      .mockResolvedValueOnce({ status: "error" })
      .mockResolvedValueOnce({ status: "duplicate", existing: { id: "l1", name: "Push" } });
    const onRenameList = vi.fn()
      .mockResolvedValueOnce({ id: "l2", name: "push", exercises: [] })
      .mockResolvedValueOnce(null);
    const { result } = renderHook(() => useSavePanel({ onAddToList, onCreateList, onRenameList }));
    act(() => result.current.openCreate());
    act(() => result.current.setName("Legacy"));
    await act(async () => {
      await result.current.handleCreate({ preventDefault: vi.fn() } as never);
    });
    expect(result.current.added["legacy-id"]).toBe(true);
    expect(result.current.showCreate).toBe(false);

    act(() => result.current.openCreate());
    act(() => result.current.setName(""));
    await act(async () => {
      await result.current.handleCreate({ preventDefault: vi.fn() } as never);
    });
    expect(onCreateList).toHaveBeenCalledTimes(1);
    act(() => result.current.setName("Id Only"));
    await act(async () => {
      await result.current.handleCreate({ preventDefault: vi.fn() } as never);
    });
    expect(result.current.added["id-only"]).toBe(true);

    const row = document.createElement("li");
    const scroll = vi.fn();
    row.scrollIntoView = scroll;
    result.current.rowRefs.current.l1 = row;
    const confirmFocus = vi.fn();
    result.current.confirmYesRef.current = { focus: confirmFocus } as never;
    act(() => result.current.openCreate());
    act(() => result.current.setName("push"));
    await act(async () => {
      await result.current.handleCreate({ preventDefault: vi.fn() } as never);
    });
    expect(result.current.pendingRename).toMatchObject({ proposed: "push" });
    expect(result.current.highlightId).toBe("l1");
    expect(scroll).toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(350));
    expect(confirmFocus).toHaveBeenCalled();
    await act(async () => {
      await result.current.handleConfirmRename();
    });
    expect(onRenameList).toHaveBeenCalledWith("l1", "push");
    expect(onAddToList).toHaveBeenCalledWith("l2");
    expect(result.current.added.l2).toBe(true);
    act(() => result.current.openCreate());
    act(() => result.current.setName("push"));
    await act(async () => {
      await result.current.handleCreate({ preventDefault: vi.fn() } as never);
    });
    await act(async () => {
      await result.current.handleDeclineRename();
    });
    expect(onAddToList).toHaveBeenCalledWith("l1");
    act(() => result.current.openCreate());
    act(() => result.current.setName("Oops"));
    await act(async () => {
      await result.current.handleCreate({ preventDefault: vi.fn() } as never);
    });
    expect(result.current.failed).toBe(true);
    act(() => result.current.openCreate());
    act(() => result.current.setName("dup"));
    await act(async () => {
      await result.current.handleCreate({ preventDefault: vi.fn() } as never);
    });
    expect(result.current.added.l1).toBe(true);
    act(() => result.current.handleAdd("l1"));
    expect(onAddToList).toHaveBeenCalled();
    act(() => result.current.resetCreate());
    expect(result.current.showCreate).toBe(false);
    await act(async () => {
      await result.current.handleConfirmRename();
    });
    act(() => result.current.flashHighlight("l2"));
    act(() => vi.advanceTimersByTime(1700));
    expect(result.current.highlightId).toBeNull();
  });

it("ignores empty highlight ids and a declined rename with nothing pending", async () => {
    const onAddToList = vi.fn();
    const onCreateList = vi.fn().mockResolvedValue({ status: "error" });
    const onRenameList = vi.fn();
    const { result } = renderHook(() => useSavePanel({ onAddToList, onCreateList, onRenameList }));
    act(() => result.current.flashHighlight(null));
    expect(result.current.highlightId).toBeNull();
    await act(async () => { await result.current.handleDeclineRename(); });
    expect(onAddToList).not.toHaveBeenCalled();
    expect(result.current.resolving).toBe(false);
  });
  });
});

describe("useSavePanel (part 2)", () => {
describe("useSavePanel branch edges", () => {
  it("ignores empty legacy ids, empty conflicts and non-error null results", async () => {
    const onAddToList = vi.fn();
    const onCreateList = vi.fn()
      .mockResolvedValueOnce("")
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ status: "conflict", existing: { id: "", name: "Push" }, proposed: "push" });
    const { result } = renderHook(() =>
      useSavePanel({ onAddToList, onCreateList: onCreateList as never }),
    );

    await act(async () => { await result.current.handleDeclineRename(); });

    act(() => result.current.openCreate());
    act(() => result.current.setName("Empty"));
    await act(async () => {
      await result.current.handleCreate({ preventDefault: vi.fn() } as never);
    });
    expect(result.current.added).toEqual({});
    expect(result.current.showCreate).toBe(false);

    act(() => result.current.openCreate());
    act(() => result.current.setName("Null"));
    await act(async () => {
      await result.current.handleCreate({ preventDefault: vi.fn() } as never);
    });
    expect(result.current.failed).toBe(false);
    expect(result.current.showCreate).toBe(true);

    act(() => result.current.openCreate());
    act(() => result.current.setName("push"));
    await act(async () => {
      await result.current.handleCreate({ preventDefault: vi.fn() } as never);
    });
    expect(result.current.pendingRename).toMatchObject({ proposed: "push" });
    expect(result.current.highlightId).toBeNull();
  });

  it("handles pending renames whose row is missing or cannot scroll", async () => {
    vi.useFakeTimers();
    const onAddToList = vi.fn();
    const onCreateList = vi.fn().mockResolvedValue({
      status: "conflict",
      existing: { id: "missing", name: "Push" },
      proposed: "push",
    });
    const { result } = renderHook(() => useSavePanel({ onAddToList, onCreateList }));

    act(() => result.current.openCreate());
    act(() => result.current.setName("push"));
    await act(async () => {
      await result.current.handleCreate({ preventDefault: vi.fn() } as never);
    });
    expect(result.current.pendingRename).toMatchObject({ proposed: "push" });

    act(() => result.current.openCreate());
    result.current.rowRefs.current.missing = document.createElement("li");
    act(() => result.current.setName("push"));
    await act(async () => {
      await result.current.handleCreate({ preventDefault: vi.fn() } as never);
    });
    expect(result.current.pendingRename).toMatchObject({ proposed: "push" });
  });

  it("adds duplicate lists when their row is missing or cannot scroll", async () => {
    const onAddToList = vi.fn();
    const onCreateList = vi.fn()
      .mockResolvedValueOnce({ status: "duplicate", existing: { id: "ghost", name: "Push" } })
      .mockResolvedValueOnce({ status: "duplicate", existing: { id: "plain", name: "Push" } });
    const { result } = renderHook(() => useSavePanel({ onAddToList, onCreateList }));

    act(() => result.current.openCreate());
    act(() => result.current.setName("push"));
    await act(async () => {
      await result.current.handleCreate({ preventDefault: vi.fn() } as never);
    });
    expect(result.current.added.ghost).toBe(true);

    act(() => result.current.openCreate());
    result.current.rowRefs.current.plain = document.createElement("li");
    act(() => result.current.setName("push"));
    await act(async () => {
      await result.current.handleCreate({ preventDefault: vi.fn() } as never);
    });
    expect(result.current.added.plain).toBe(true);
  });
});
});
