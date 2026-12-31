import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { useJournalScroll } from "../useJournalScroll";

describe("useJournalScroll (part 1)", () => {
const setWindowScroll = (scrollY: number, pageYOffset: number) => {
  Object.defineProperty(window, "scrollY", { value: scrollY, configurable: true });
  Object.defineProperty(window, "pageYOffset", { value: pageYOffset, configurable: true });
};

const addMain = (scrollTop: number) => {
  const main = document.createElement("div");
  main.id = "main-content";
  main.scrollTop = scrollTop;
  document.body.appendChild(main);
  return main;
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.innerHTML = "";
  setWindowScroll(0, 0);
});

describe("useJournalScroll branches", () => {
  it("skips restore for other views, loading, null weigh-ins and zero scroll", () => {
    const frames: FrameRequestCallback[] = [];
    const raf = vi.fn((cb: FrameRequestCallback) => {
      frames.push(cb);
      return frames.length;
    });
    vi.stubGlobal("requestAnimationFrame", raf);
    vi.stubGlobal("cancelAnimationFrame", vi.fn());
    vi.stubGlobal("scrollTo", vi.fn());
    setWindowScroll(0, 0);
    addMain(0);

    const { result, rerender } = renderHook(
      ({ view, loading, weighIns }) => useJournalScroll({ view, journalLoading: loading, weighIns }),
      { initialProps: { view: "journal", loading: false, weighIns: null as unknown[] | null } },
    );
    act(() => result.current.saveJournalScroll());

    // View left the journal before the effect runs.
    rerender({ view: "home", loading: false, weighIns: [] });
    expect(raf).not.toHaveBeenCalled();
    // Still loading, then weigh-ins not ready yet.
    rerender({ view: "journal", loading: true, weighIns: null });
    rerender({ view: "journal", loading: false, weighIns: null });
    expect(raf).not.toHaveBeenCalled();
    // Both scroll positions are zero: nothing to restore.
    rerender({ view: "journal", loading: false, weighIns: [] });
    expect(raf).not.toHaveBeenCalled();
  });

  it("restores main scroll without window scroll when only the main element moved", () => {
    let frames: FrameRequestCallback[] = [];
    vi.stubGlobal("requestAnimationFrame", vi.fn((cb: FrameRequestCallback) => {
      frames.push(cb);
      return frames.length;
    }));
    vi.stubGlobal("cancelAnimationFrame", vi.fn());
    const scrollTo = vi.fn();
    vi.stubGlobal("scrollTo", scrollTo);
    setWindowScroll(0, 0);
    const main = addMain(40);

    const { result, rerender } = renderHook(
      ({ view, loading, weighIns }) => useJournalScroll({ view, journalLoading: loading, weighIns }),
      { initialProps: { view: "journal", loading: true, weighIns: [] as unknown[] } },
    );
    act(() => result.current.saveJournalScroll());
    main.scrollTop = 0;
    rerender({ view: "journal", loading: false, weighIns: [] });
    expect(frames).toHaveLength(1);
    act(() => {
      const first = frames;
      frames = [];
      first.forEach((cb) => cb(0));
      const second = frames;
      frames = [];
      second.forEach((cb) => cb(0));
    });
    expect(scrollTo).not.toHaveBeenCalled();
    expect(main.scrollTop).toBe(40);
  });

  it("uses pageYOffset and skips a missing or zero-scroll main element", () => {
    let frames: FrameRequestCallback[] = [];
    vi.stubGlobal("requestAnimationFrame", vi.fn((cb: FrameRequestCallback) => {
      frames.push(cb);
      return frames.length;
    }));
    vi.stubGlobal("cancelAnimationFrame", vi.fn());
    const scrollTo = vi.fn();
    vi.stubGlobal("scrollTo", scrollTo);
    setWindowScroll(0, 50);

    // No main element at save time, so only the window position is restored.
    const first = renderHook(
      ({ view, weighIns }) => useJournalScroll({ view, journalLoading: false, weighIns }),
      { initialProps: { view: "journal", weighIns: null as unknown[] | null } },
    );
    act(() => first.result.current.saveJournalScroll());
    first.rerender({ view: "journal", weighIns: [] });
    act(() => {
      const a = frames;
      frames = [];
      a.forEach((cb) => cb(0));
      const b = frames;
      frames = [];
      b.forEach((cb) => cb(0));
    });
    expect(scrollTo).toHaveBeenCalledWith(0, 50);

    // Main exists at save time but is gone when the frames run.
    scrollTo.mockClear();
    setWindowScroll(200, 0);
    const main = addMain(30);
    const second = renderHook(
      ({ view, weighIns }) => useJournalScroll({ view, journalLoading: false, weighIns }),
      { initialProps: { view: "journal", weighIns: null as unknown[] | null } },
    );
    act(() => second.result.current.saveJournalScroll());
    main.remove();
    second.rerender({ view: "journal", weighIns: [] });
    act(() => {
      const a = frames;
      frames = [];
      a.forEach((cb) => cb(0));
      const b = frames;
      frames = [];
      b.forEach((cb) => cb(0));
    });
    expect(scrollTo).toHaveBeenCalledWith(0, 200);

    // Window position only with a main element that stayed at zero.
    scrollTo.mockClear();
    setWindowScroll(0, 75);
    addMain(0);
    const third = renderHook(
      ({ view, weighIns }) => useJournalScroll({ view, journalLoading: false, weighIns }),
      { initialProps: { view: "journal", weighIns: null as unknown[] | null } },
    );
    act(() => third.result.current.saveJournalScroll());
    third.rerender({ view: "journal", weighIns: [] });
    act(() => {
      const a = frames;
      frames = [];
      a.forEach((cb) => cb(0));
      const b = frames;
      frames = [];
      b.forEach((cb) => cb(0));
    });
    expect(scrollTo).toHaveBeenCalledWith(0, 75);
  });

  it("cancels the first frame or both pending frames on cleanup", () => {
    let frames: FrameRequestCallback[] = [];
    const cancel = vi.fn();
    vi.stubGlobal("requestAnimationFrame", vi.fn((cb: FrameRequestCallback) => {
      frames.push(cb);
      return frames.length;
    }));
    vi.stubGlobal("cancelAnimationFrame", cancel);
    vi.stubGlobal("scrollTo", vi.fn());
    setWindowScroll(100, 0);

    const first = renderHook(
      ({ view, weighIns }) => useJournalScroll({ view, journalLoading: false, weighIns }),
      { initialProps: { view: "journal", weighIns: null as unknown[] | null } },
    );
    act(() => first.result.current.saveJournalScroll());
    first.rerender({ view: "journal", weighIns: [] });
    first.unmount();
    expect(cancel).toHaveBeenCalledWith(1);

    // Unmount after the first frame scheduled the second one.
    cancel.mockClear();
    frames = [];
    const second = renderHook(
      ({ view, weighIns }) => useJournalScroll({ view, journalLoading: false, weighIns }),
      { initialProps: { view: "journal", weighIns: null as unknown[] | null } },
    );
    act(() => second.result.current.saveJournalScroll());
    second.rerender({ view: "journal", weighIns: [] });
    act(() => {
      const pending = frames;
      frames = [];
      pending.forEach((cb) => cb(0));
    });
    second.unmount();
    expect(cancel).toHaveBeenCalledTimes(2);
  });
});
});

describe("useJournalScroll (part 2)", () => {
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
  document.body.innerHTML = "";
});

describe("simple hooks", () => {
it("saves and restores journal scroll", () => {
    let rafCallbacks: FrameRequestCallback[] = [];
    vi.stubGlobal("requestAnimationFrame", vi.fn((cb: FrameRequestCallback) => {
      rafCallbacks.push(cb);
      return rafCallbacks.length;
    }));
    vi.stubGlobal("cancelAnimationFrame", vi.fn());
    const main = document.createElement("div");
    main.id = "main-content";
    main.scrollTop = 40;
    document.body.appendChild(main);
    Object.defineProperty(window, "scrollY", { value: 200, configurable: true });
    vi.stubGlobal("scrollTo", vi.fn());
    const { result, rerender } = renderHook(
      ({ view, loading, weighIns }) => useJournalScroll({ view, journalLoading: loading, weighIns }),
      { initialProps: { view: "journal", loading: true, weighIns: [] as unknown[] } },
    );
    act(() => result.current.saveJournalScroll());
    rerender({ view: "journal", loading: false, weighIns: [] });
    act(() => {
      const callbacks = rafCallbacks;
      rafCallbacks = [];
      callbacks.forEach((cb) => cb(0));
      const inner = rafCallbacks;
      rafCallbacks = [];
      inner.forEach((cb) => cb(0));
    });
    expect(window.scrollTo).toHaveBeenCalledWith(0, 200);
  });
  });
});
