import { act as act_15 } from "react";

import { act, cleanup,fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { BackToTop } from "../atoms";

import "../../utils/i18n";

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

const matchMediaMock_19 = (matches = true) => vi.fn(() => ({
  matches,
  media: "",
  onchange: null,
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
  addListener: vi.fn(),
  removeListener: vi.fn(),
  dispatchEvent: vi.fn(() => false),
}));

describe("BackToTop part 1", () => {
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
});

  afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

  describe("Batch 6 feasible branches", () => {
it("BackToTop ignores a queued frame after pointerdown cancels the scroll", () => {
    const frames: FrameRequestCallback[] = [];
    vi.stubGlobal("requestAnimationFrame", vi.fn((cb: FrameRequestCallback) => {
      frames.push(cb);
      return frames.length;
    }));
    const cancel = vi.fn();
    vi.stubGlobal("cancelAnimationFrame", cancel);
    const main = document.createElement("div");
    main.className = "app-main";
    Object.defineProperty(main, "clientHeight", { value: 100, configurable: true });
    let top = 300;
    Object.defineProperty(main, "scrollTop", {
      get: () => top,
      set: (value: number) => { top = value; },
      configurable: true,
    });
    document.body.appendChild(main);
    render(<BackToTop />);
    fireEvent.click(screen.getByRole("button"));
    const step = frames[frames.length - 1];
    act(() => { main.dispatchEvent(new Event("pointerdown")); });
    act(() => { step(performance.now() + 10); });
    expect(cancel).toHaveBeenCalled();
    expect(main.scrollTop).toBe(300);
    main.remove();
  });
  });
});

describe("BackToTop part 2", () => {
  beforeEach(() => {
  vi.stubGlobal("matchMedia", matchMediaMock());
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
  Object.defineProperty(HTMLElement.prototype, "scrollTo", { value: vi.fn(), configurable: true, writable: true });
});

  afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

  describe("BackToTop detached scroller", () => {
it("ignores a click after its scroller ref is gone", () => {
    const main = document.createElement("div");
    main.className = "app-main";
    Object.defineProperty(main, "clientHeight", { value: 100, configurable: true });
    Object.defineProperty(main, "scrollTop", { value: 300, configurable: true, writable: true });
    document.body.appendChild(main);

    const { unmount } = render(<BackToTop />);
    const button = screen.getByRole("button");
    const onClick = reactProps(button).onClick as unknown as () => void;
    unmount();
    document.body.removeChild(main);

    expect(() => act_15(() => { onClick(); })).not.toThrow();
    expect(main.scrollTop).toBe(300);
  });
  });
});

describe("BackToTop part 3", () => {
  beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })));
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

  afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
  document.body.innerHTML = "";
});

  describe("BackToTop extra branches", () => {
const setupScroller = (scrollTop: number) => {
    const main = document.createElement("div");
    main.className = "app-main";
    Object.defineProperty(main, "clientHeight", { value: 100, configurable: true });
    let value = scrollTop;
    Object.defineProperty(main, "scrollTop", {
      get: () => value,
      set: (next: number) => {
        value = next;
      },
      configurable: true,
    });
    document.body.appendChild(main);
    return { main, setScrollTop: (next: number) => (value = next) };
  };

it("renders nothing when no scroller exists", () => {
    const { container } = render(<BackToTop />);
    expect(container).toBeEmptyDOMElement();
  });

it("scrolls to top at once with reduced motion", () => {
    vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: true })));
    const { main } = setupScroller(300);
    render(<BackToTop />);
    fireEvent.click(screen.getByRole("button"));
    expect(main.scrollTop).toBe(0);
  });

it("animates the first half, cancels on a wheel event and ignores later frames", () => {
    const rafQueue: FrameRequestCallback[] = [];
    const cancel = vi.fn();
    vi.stubGlobal("requestAnimationFrame", vi.fn((cb: FrameRequestCallback) => {
      rafQueue.push(cb);
      return rafQueue.length;
    }));
    vi.stubGlobal("cancelAnimationFrame", cancel);
    const { main, setScrollTop } = setupScroller(300);
    render(<BackToTop />);
    const startedAt = performance.now();
    fireEvent.click(screen.getByRole("button"));
    const step = rafQueue[rafQueue.length - 1];
    act(() => step(startedAt + 100));
    expect(main.scrollTop).toBeGreaterThan(0);
    expect(main.scrollTop).toBeLessThan(300);
    const nextStep = rafQueue[rafQueue.length - 1];
    act(() => main.dispatchEvent(new Event("wheel")));
    expect(cancel).toHaveBeenCalled();
    act(() => nextStep(startedAt + 200));
    act(() => main.dispatchEvent(new Event("touchstart")));
    expect(main.scrollTop).toBeLessThan(300);

    setScrollTop(300);
    act(() => main.dispatchEvent(new Event("scroll")));
    setScrollTop(0);
    fireEvent.click(screen.getByRole("button"));
    expect(main.scrollTop).toBe(0);
  });

it("cancels a pending frame on unmount", () => {
    vi.stubGlobal("requestAnimationFrame", vi.fn(() => 7));
    const cancel = vi.fn();
    vi.stubGlobal("cancelAnimationFrame", cancel);
    setupScroller(300);
    const { unmount } = render(<BackToTop />);
    fireEvent.click(screen.getByRole("button"));
    unmount();
    expect(cancel).toHaveBeenCalledWith(7);
  });
  });
});

describe("BackToTop part 4", () => {
  beforeEach(() => {
  vi.stubGlobal("matchMedia", matchMediaMock_19());
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

  afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

  describe("BackToTop cancelled animation frame", () => {
  it("ignores queued frames after a gesture cancels the scroll", () => {
    vi.stubGlobal("matchMedia", matchMediaMock_19(false));
    const frames: FrameRequestCallback[] = [];
    vi.stubGlobal("requestAnimationFrame", vi.fn((cb: FrameRequestCallback) => {
      frames.push(cb);
      return frames.length;
    }));
    const cancel = vi.fn();
    vi.stubGlobal("cancelAnimationFrame", cancel);
    const main = document.createElement("div");
    main.className = "app-main";
    Object.defineProperty(main, "clientHeight", { value: 100, configurable: true });
    let top = 300;
    Object.defineProperty(main, "scrollTop", {
      get: () => top,
      set: (value: number) => { top = value; },
      configurable: true,
    });
    document.body.appendChild(main);
    render(<BackToTop />);
    fireEvent.click(screen.getByRole("button"));
    const step = frames[frames.length - 1];
    act(() => { main.dispatchEvent(new Event("pointerdown")); });
    act(() => { step(performance.now() + 10); });
    expect(cancel).toHaveBeenCalled();
    expect(main.scrollTop).toBe(300);
    main.remove();
  });

  it("scrolls to top for reduced motion and stops at completion", () => {
    vi.stubGlobal("matchMedia", matchMediaMock_19(true));
    const frames: FrameRequestCallback[] = [];
    vi.stubGlobal("requestAnimationFrame", vi.fn((cb: FrameRequestCallback) => {
      frames.push(cb);
      return frames.length;
    }));
    const main = document.createElement("div");
    main.className = "app-main";
    Object.defineProperty(main, "clientHeight", { value: 100, configurable: true });
    let top = 300;
    Object.defineProperty(main, "scrollTop", {
      get: () => top,
      set: (value: number) => { top = value; },
      configurable: true,
    });
    document.body.appendChild(main);
    const view = render(<BackToTop />);
    fireEvent.click(screen.getByRole("button"));
    expect(main.scrollTop).toBe(0);
    // no animation queued in reduced motion
    expect(frames.length).toBe(0);

    // animate to completion path
    vi.stubGlobal("matchMedia", matchMediaMock_19(false));
    top = 300;
    view.unmount();
    render(<BackToTop />);
    fireEvent.click(screen.getByRole("button"));
    const step = frames[frames.length - 1];
    act(() => { step(performance.now() + 1000); });
    expect(main.scrollTop).toBe(0);
    main.remove();
  });

  it("does nothing when no scroller or already at top", () => {
    const { container } = render(<BackToTop />);
    expect(container.firstChild).toBeNull();

    const main = document.createElement("div");
    main.className = "app-main";
    Object.defineProperty(main, "clientHeight", { value: 100, configurable: true });
    Object.defineProperty(main, "scrollTop", { value: 0, configurable: true, writable: true });
    document.body.appendChild(main);
    render(<BackToTop />);
    expect(screen.queryByRole("button")).toBeNull();
    main.remove();
  });
});
});

describe("BackToTop part 5", () => {
  afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.innerHTML = "";
});

  describe("atoms", () => {
it("shows and animates the back-to-top button", () => {
    const rafQueue: FrameRequestCallback[] = [];
    vi.stubGlobal("requestAnimationFrame", vi.fn((cb: FrameRequestCallback) => {
      rafQueue.push(cb);
      return rafQueue.length;
    }));
    vi.stubGlobal("cancelAnimationFrame", vi.fn());
    vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: false })));
    const main = document.createElement("div");
    main.className = "app-main";
    Object.defineProperty(main, "clientHeight", { value: 100, configurable: true });
    let scrollTopValue = 300;
    Object.defineProperty(main, "scrollTop", {
      get: () => scrollTopValue,
      set: (value: number) => { scrollTopValue = value; },
      configurable: true,
    });
    document.body.appendChild(main);
    render(<BackToTop />);
    act(() => main.dispatchEvent(new Event("scroll")));
    fireEvent.click(screen.getByRole("button"));
    const cb = rafQueue[rafQueue.length - 1];
    act(() => cb(performance.now() + 600));
    expect(main.scrollTop).toBe(0);

    main.scrollTop = 0;
    act(() => main.dispatchEvent(new Event("scroll")));
    expect(screen.queryByRole("button")).toBeNull();
  });

it("handles back-to-top guards, reduced motion and cancellation", () => {
    const rafMap = new Map<number, FrameRequestCallback>();
    let seq = 0;
    const cancelRaf = vi.fn((id: number) => {
      rafMap.delete(id);
    });
    vi.stubGlobal("requestAnimationFrame", vi.fn((cb: FrameRequestCallback) => {
      seq += 1;
      rafMap.set(seq, cb);
      return seq;
    }));
    vi.stubGlobal("cancelAnimationFrame", cancelRaf);
    vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: false })));

    // Without a scroller the effect leaves the button hidden.
    const missing = render(<BackToTop />);
    expect(missing.container.firstChild).toBeNull();
    missing.unmount();

    const makeMain = (top: number) => {
      const main = document.createElement("div");
      main.className = "app-main";
      Object.defineProperty(main, "clientHeight", { value: 100, configurable: true });
      let topValue = top;
      Object.defineProperty(main, "scrollTop", {
        get: () => topValue,
        set: (value: number) => { topValue = value; },
        configurable: true,
      });
      document.body.appendChild(main);
      return main;
    };

    // Reduced motion jumps straight to the top without an animation frame.
    vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: true })));
    const reducedMain = makeMain(300);
    const reduced = render(<BackToTop />);
    fireEvent.click(screen.getByRole("button"));
    expect(reducedMain.scrollTop).toBe(0);
    expect(rafMap.size).toBe(0);
    reduced.unmount();
    reducedMain.remove();

    vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: false })));
    const main = makeMain(300);
    const rendered = render(<BackToTop />);
    main.scrollTop = 150;
    act(() => main.dispatchEvent(new Event("scroll")));
    expect(screen.queryByRole("button")).toBeNull();
    main.scrollTop = 300;
    act(() => main.dispatchEvent(new Event("scroll")));

    // A click when nothing is scrolled does nothing.
    main.scrollTop = 0;
    fireEvent.click(screen.getByRole("button"));
    expect(rafMap.size).toBe(0);

    // A second click cancels the pending animation before starting a new one.
    main.scrollTop = 300;
    fireEvent.click(screen.getByRole("button"));
    const staleFrame = [...rafMap.values()][0];
    fireEvent.click(screen.getByRole("button"));
    expect(cancelRaf).toHaveBeenCalled();
    act(() => staleFrame(1000));
    expect(main.scrollTop).toBe(300);

    // A gesture cancels the active animation and removes its listeners.
    act(() => main.dispatchEvent(new Event("wheel")));
    act(() => main.dispatchEvent(new Event("touchstart")));
    act(() => main.dispatchEvent(new Event("pointerdown")));
    act(() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })));
    expect(rafMap.size).toBe(0);
    expect(main.scrollTop).toBe(300);

    // Intermediate frames update the offset, the last frame reaches zero.
    fireEvent.click(screen.getByRole("button"));
    const firstFrame = [...rafMap.values()][0];
    rafMap.clear();
    act(() => firstFrame(performance.now() + 100));
    expect(rafMap.size).toBe(1);
    expect(main.scrollTop).toBeLessThan(300);
    expect(main.scrollTop).toBeGreaterThan(0);
    const lastFrame = [...rafMap.values()][0];
    rafMap.clear();
    act(() => lastFrame(performance.now() + 600));
    expect(main.scrollTop).toBe(0);

    // Unmounting mid-animation cancels the pending frame and listener.
    main.scrollTop = 300;
    fireEvent.click(screen.getByRole("button"));
    cancelRaf.mockClear();
    rendered.unmount();
    expect(cancelRaf).toHaveBeenCalled();
    main.remove();
  });
  });
});
