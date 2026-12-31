import { act, fireEvent, render, renderHook, screen } from "@testing-library/react";
import type {  KeyboardEvent as ReactKeyboardEvent } from "react";
import { afterEach, beforeEach,describe, expect, it, vi } from "vitest";

import { useJellyChips } from "../atoms/JellyRadio/useJellyChips";
import { JellyRadio } from "../atoms";

import "../../utils/i18n";

const stubRaf = () => {
  let nextId = 0;
  const queue = new Map<number, FrameRequestCallback>();
  vi.stubGlobal(
    "requestAnimationFrame",
    vi.fn((cb: FrameRequestCallback) => {
      nextId += 1;
      queue.set(nextId, cb);
      return nextId;
    }),
  );
  vi.stubGlobal(
    "cancelAnimationFrame",
    vi.fn((id: number) => {
      queue.delete(id);
    }),
  );
  return {
    step: (now: number) => {
      const callbacks = [...queue.values()];
      queue.clear();
      for (const cb of callbacks) cb(now);
    },
    pending: () => queue.size,
  };
};

const key = (k: string) => ({ key: k, preventDefault: vi.fn() }) as never;

let now = 1000;

let rafQueue: Array<{ id: number; cb: FrameRequestCallback }> = [];

let rafId = 0;

let reduced = false;

let hasMatchMedia = true;

const key_25 = (k: string) => ({ key: k, preventDefault: vi.fn() }) as unknown as ReactKeyboardEvent<HTMLButtonElement>;

const flush = (time: number) => {
  const pending = rafQueue;
  rafQueue = [];
  for (const { cb } of pending) cb(time);
};

describe("useJellyChips part 1", () => {
  describe("useJellyChips branches", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("handles non-array items, empty chip refs and external value changes", () => {
    vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: true })));
    const raf = stubRaf();

    const empty = renderHook(() => useJellyChips({ items: null, value: "a" }));
    expect(empty.result.current.list).toEqual([]);
    expect(empty.result.current.at).toBe(-1);
    empty.unmount();

    const { result, rerender, unmount } = renderHook(
      ({ value, size }: { value: string; size: "md" | "lg" }) =>
        useJellyChips({ items: ["a", "b"], value, size }),
      { initialProps: { value: "a", size: "md" as "md" | "lg" } },
    );
    // No chips are rendered, so the refs are empty during measure and apply.
    expect(result.current.at).toBe(0);
    expect(raf.pending()).toBe(0);

    // External value change moves the highlight instantly.
    rerender({ value: "b", size: "md" });
    expect(result.current.at).toBe(1);
    unmount();

    const Harness = ({ size }: { size: "md" | "lg" }) => {
      const hook = useJellyChips({ items: ["a", "b"], value: "a", size });
      hook.chipRefs.current = [null, null];
      return <div ref={hook.groupRef} />;
    };
    const harness = render(<Harness size="md" />);
    harness.rerender(<Harness size="lg" />);
    expect(harness.container.firstChild).not.toBeNull();
    harness.unmount();
  });

  it("observes the group with ResizeObserver only when a group element exists", () => {
    vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: false })));
    const observe = vi.fn();
    const disconnect = vi.fn();
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe = observe;
        disconnect = disconnect;
      },
    );

    const hookOnly = renderHook(() => useJellyChips({ items: ["a"], value: "a" }));
    expect(observe).not.toHaveBeenCalled();
    hookOnly.unmount();

    const { unmount } = render(<JellyRadio ariaLabel="Focus" items={["a", "b"]} value="a" />);
    expect(observe).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(screen.getAllByRole("radio")[0], { key: "a" });
    unmount();
    expect(disconnect).toHaveBeenCalled();
  });

  it("runs and settles the spring loop, then cancels a pending frame on unmount", () => {
    vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: false })));
    const raf = stubRaf();
    const onChange = vi.fn();
    const { result, unmount } = renderHook(() =>
      useJellyChips({ items: ["a", "b"], value: "a", onChange }),
    );

    act(() => {
      result.current.commit(1, false);
    });
    expect(onChange).toHaveBeenCalledWith("b", 1);
    expect(raf.pending()).toBeGreaterThan(0);

    let now = performance.now();
    act(() => {
      for (let i = 0; i < 600 && raf.pending() > 0; i += 1) {
        now += 16;
        raf.step(now);
      }
    });
    expect(raf.pending()).toBe(0);

    act(() => {
      result.current.commit(1, false);
    });
    expect(raf.pending()).toBeGreaterThan(0);
    unmount();
    expect(raf.pending()).toBe(0);
  });

  it("jumps instantly when reduced motion is requested", () => {
    vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: true })));
    const raf = stubRaf();
    const onChange = vi.fn();
    const { result } = renderHook(() =>
      useJellyChips({ items: ["a", "b"], value: "a", onChange }),
    );

    act(() => {
      result.current.commit(1, false);
    });
    expect(onChange).toHaveBeenCalledWith("b", 1);
    expect(raf.pending()).toBe(0);
  });

  it("handles uncontrolled selection, deselection, disabled items and keyboard keys", () => {
    vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: true })));
    const onChange = vi.fn();
    const { result, unmount } = renderHook(() =>
      useJellyChips({
        items: ["a", { value: "b", disabled: true }, "c"],
        defaultValue: "a",
        allowDeselect: true,
        onChange,
      }),
    );

    act(() => {
      result.current.commit(2, true);
    });
    expect(result.current.at).toBe(2);
    expect(onChange).toHaveBeenLastCalledWith("c", 2);

    // Disabled item cannot be chosen.
    onChange.mockClear();
    act(() => {
      result.current.commit(1, true);
    });
    expect(onChange).not.toHaveBeenCalled();
    expect(result.current.at).toBe(2);

    // Non-arrow keys are ignored.
    act(() => {
      result.current.handleKeyDown(key("x"), 2);
    });
    expect(onChange).not.toHaveBeenCalled();

    // ArrowLeft skips the disabled chip.
    act(() => {
      result.current.handleKeyDown(key("ArrowLeft"), 2);
    });
    expect(onChange).toHaveBeenLastCalledWith("a", 0);
    expect(result.current.at).toBe(0);

    // ArrowRight and Home move through the enabled chips.
    act(() => {
      result.current.handleKeyDown(key("ArrowRight"), 0);
    });
    expect(onChange).toHaveBeenLastCalledWith("c", 2);
    expect(result.current.at).toBe(2);
    act(() => {
      result.current.handleKeyDown(key("Home"), 2);
    });
    expect(onChange).toHaveBeenLastCalledWith("a", 0);
    expect(result.current.at).toBe(0);

    // End jumps to the last enabled chip.
    act(() => {
      result.current.handleKeyDown(key("End"), 0);
    });
    expect(onChange).toHaveBeenLastCalledWith("c", 2);
    expect(result.current.at).toBe(2);

    // Tapping the active chip clears an uncontrolled selection.
    onChange.mockClear();
    act(() => {
      result.current.commit(2, true);
    });
    expect(onChange).toHaveBeenCalledWith(null, -1);
    expect(result.current.at).toBe(-1);

    act(() => {
      result.current.commit(-1, true);
    });
    expect(onChange).toHaveBeenCalledTimes(1);
    unmount();

    const disabledHook = renderHook(() =>
      useJellyChips({ items: ["a", "b"], value: "a", disabled: true, onChange }),
    );
    onChange.mockClear();
    act(() => {
      disabledHook.result.current.commit(1, true);
    });
    expect(onChange).not.toHaveBeenCalled();
    disabledHook.unmount();

    // A controlled hook reports deselection without changing internal state.
    const controlled = renderHook(() =>
      useJellyChips({ items: ["a", "b"], value: "a", allowDeselect: true, onChange }),
    );
    onChange.mockClear();
    act(() => {
      controlled.result.current.commit(0, true);
    });
    expect(onChange).toHaveBeenCalledWith(null, -1);
    expect(controlled.result.current.at).toBe(0);
    controlled.unmount();
  });
});
});

describe("useJellyChips part 2", () => {
  beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })));
});

  afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

  describe("remaining atom and molecule branches", () => {
it("handles Home and End keys in useJellyChips", () => {
    const onChange = vi.fn();
    const { result } = renderHook(() => useJellyChips({
      items: [{ label: "One", value: 1 }, { label: "Two", value: 2 }],
      value: 1,
      onChange,
    }));
    const preventDefault = vi.fn();
    act(() => {
      result.current.handleKeyDown({ key: "Home", preventDefault } as unknown as ReactKeyboardEvent<HTMLButtonElement>, 0);
      result.current.handleKeyDown({ key: "End", preventDefault } as unknown as ReactKeyboardEvent<HTMLButtonElement>, 0);
    });
    expect(onChange).toHaveBeenCalledWith(2, 1);
  });
  });
});

describe("useJellyChips part 3", () => {
  beforeEach(() => {
  now = 1000;
  rafQueue = [];
  rafId = 0;
  reduced = false;
  hasMatchMedia = true;
  vi.spyOn(performance, "now").mockImplementation(() => now);
  vi.stubGlobal("requestAnimationFrame", vi.fn((cb: FrameRequestCallback) => {
    rafId += 1;
    rafQueue.push({ id: rafId, cb });
    return rafId;
  }));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
  vi.stubGlobal("matchMedia", vi.fn(() => {
    if (!hasMatchMedia) throw new Error("no matchMedia");
    return { matches: reduced, media: "" };
  }));
});

  afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

  describe("useJellyChips", () => {
  it("handles uncontrolled selection, deselect, disabled items and keyboard moves", () => {
    const onChange = vi.fn();
    const { result } = renderHook(() =>
      useJellyChips({
        items: ["a", { value: "b", disabled: true }, "c", { value: "d", label: "D" }],
        defaultValue: "a",
        onChange,
        allowDeselect: true,
      }),
    );
    const api = () => result.current;
    expect(api().list).toHaveLength(4);
    expect(api().at).toBe(0);

    // Tapping the active chip clears a nullable filter.
    act(() => api().commit(0, true));
    expect(onChange).toHaveBeenLastCalledWith(null, -1);
    expect(api().at).toBe(-1);

    act(() => api().commit(0, true));
    expect(onChange).toHaveBeenLastCalledWith("a", 0);
    // Tapping the active chip again without deselect stays put.
    const noDeselect = renderHook(() =>
      useJellyChips({ items: ["a"], defaultValue: "a", onChange: vi.fn() }),
    );
    act(() => noDeselect.result.current.commit(0, true));
    expect(noDeselect.result.current.at).toBe(0);

    // Disabled and out-of-range chips do nothing.
    act(() => api().commit(1, true));
    act(() => api().commit(9, true));
    expect(onChange).toHaveBeenLastCalledWith("a", 0);

    // Arrow keys skip disabled chips and wrap around.
    act(() => api().handleKeyDown(key_25("x"), 0));
    act(() => api().handleKeyDown(key_25("ArrowRight"), 0));
    expect(onChange).toHaveBeenLastCalledWith("c", 2);
    act(() => api().handleKeyDown(key_25("ArrowLeft"), 2));
    expect(onChange).toHaveBeenLastCalledWith("a", 0);
    act(() => api().handleKeyDown(key_25("Home"), 2));
    expect(onChange).toHaveBeenLastCalledWith(null, -1);
    act(() => api().handleKeyDown(key_25("End"), 2));
    expect(onChange).toHaveBeenLastCalledWith("d", 3);
    act(() => api().handleKeyDown(key_25("ArrowUp"), 3));
    expect(onChange).toHaveBeenLastCalledWith("c", 2);
    act(() => api().handleKeyDown(key_25("ArrowDown"), 2));
    expect(onChange).toHaveBeenLastCalledWith("d", 3);

    const disabled = renderHook(() =>
      useJellyChips({ items: ["a", "b"], disabled: true, onChange: vi.fn() }),
    );
    act(() => disabled.result.current.commit(0, true));
    expect(disabled.result.current.at).toBe(-1);
    act(() => disabled.result.current.handleKeyDown(key_25("ArrowRight"), 0));
    expect(disabled.result.current.at).toBe(-1);
  });

  it("returns the starting chip when every option is disabled", () => {
    const onChange = vi.fn();
    const { result } = renderHook(() =>
      useJellyChips({ items: [{ value: "x", disabled: true }], onChange }),
    );
    act(() => result.current.handleKeyDown(key_25("ArrowRight"), 0));
    expect(onChange).not.toHaveBeenCalled();
  });

  it("tracks a controlled value and applies external changes", () => {
    const onChange = vi.fn();
    const { result, rerender } = renderHook(
      ({ value }: { value: string }) =>
        useJellyChips({ items: ["a", "b", "c"], value, onChange }),
      { initialProps: { value: "a" } },
    );
    expect(result.current.at).toBe(0);
    act(() => result.current.commit(1, true));
    expect(onChange).toHaveBeenLastCalledWith("b", 1);
    // Controlled: the highlight follows the prop, not the click.
    expect(result.current.at).toBe(0);
    rerender({ value: "c" });
    expect(result.current.at).toBe(2);
    // Same prop again is a no-op.
    rerender({ value: "c" });
    expect(result.current.at).toBe(2);
  });

  it("measures chips, animates springs and clamps frame deltas", () => {
    vi.stubGlobal("ResizeObserver", class {
      observe = vi.fn();
      disconnect = vi.fn();
      unobserve = vi.fn();
    });
    const { result, rerender } = renderHook(
      ({ size }: { size: "md" | "sm" }) =>
        useJellyChips({ items: ["a", "b", "c"], defaultValue: "a", size }),
      { initialProps: { size: "md" as "md" | "sm" } },
    );
    act(() => result.current.commit(1, false));

    // Attach refs and force a re-measure through a layout change.
    const el = () => {
      const node = document.createElement("button");
      Object.defineProperty(node, "offsetWidth", { value: 60, configurable: true });
      Object.defineProperty(node, "offsetHeight", { value: 36, configurable: true });
      return node;
    };
    const group = document.createElement("div");
    group.style.setProperty = vi.fn();
    result.current.groupRef.current = group;
    result.current.chipRefs.current = [el(), el(), el()];
    rerender({ size: "sm" });
    expect(result.current.chipRefs.current[0]?.style.transform).toContain("translateX");

    // Frame queue runs with a huge gap first (clamped), then settles.
    const first = rafQueue[0];
    expect(first).toBeDefined();
    rafQueue = [];
    act(() => flush(now + 5000));
    let guard = 0;
    while (rafQueue.length > 0 && guard < 2000) {
      guard += 1;
      now += 100;
      act(() => flush(now));
    }
    expect(guard).toBeLessThan(2000);
    expect(rafQueue.length).toBe(0);

    // A negative delta (time going backwards) is clamped too.
    act(() => result.current.commit(2, false));
    const pending = rafQueue;
    rafQueue = [];
    act(() => pending.forEach(({ cb }) => cb(now - 1000)));
    expect(result.current.chipRefs.current[2]?.style.transform).toContain("scale");
  });

  it("jumps instantly under reduced motion, missing options and without matchMedia", () => {
    reduced = true;
    const reduce = renderHook(() => useJellyChips({ items: ["a", "b"], defaultValue: "a" }));
    expect(reduce.result.current.list).toHaveLength(2);
    act(() => reduce.result.current.commit(1, false));
    expect(rafQueue).toHaveLength(0);
    const chip = document.createElement("button");
    reduce.result.current.chipRefs.current = [chip, chip];
    act(() => reduce.result.current.commit(0, false));
    expect(chip.style.transform).toBeTruthy();

    vi.stubGlobal("matchMedia", undefined);
    const plain = renderHook(() =>
      useJellyChips({ items: undefined as never, value: undefined }),
    );
    expect(plain.result.current.list).toEqual([]);
    expect(plain.result.current.at).toBe(-1);
    const nullish = renderHook(() => useJellyChips({ items: null, defaultValue: "a" }));
    expect(nullish.result.current.list).toEqual([]);
  });

  it("skips measuring without a group and cancels frames on unmount", () => {
    const { result, unmount } = renderHook(() => useJellyChips({ items: ["a", "b"], defaultValue: "a" }));
    // Mount ran measure with no group ref attached.
    expect(result.current.groupRef.current).toBeNull();

    act(() => result.current.commit(1, false));
    expect(rafQueue.length).toBeGreaterThan(0);
    const cancel = cancelAnimationFrame as unknown as ReturnType<typeof vi.fn>;
    unmount();
    expect(cancel).toHaveBeenCalled();
  });
});
});
