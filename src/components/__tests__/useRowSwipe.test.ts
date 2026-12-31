import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useRowSwipe } from "../molecules/SwipeToDeleteRow/useRowSwipe";

import "../../utils/i18n";

const mocks = vi.hoisted(() => ({
  loadQrDecoder: vi.fn(),
  decodeFriendCode: vi.fn(),
  uploadExerciseGif: vi.fn(),
}));

const matchMedia = () => ({
  matches: true,
  media: "",
  onchange: null,
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
  addListener: vi.fn(),
  removeListener: vi.fn(),
  dispatchEvent: vi.fn(() => false),
});

const originalMediaDevices = Object.getOwnPropertyDescriptor(navigator, "mediaDevices");

vi.mock("../../utils/index", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../utils/index")>();
  return {
    ...actual,
    loadQrDecoder: (...args: unknown[]) => mocks.loadQrDecoder(...args),
    decodeFriendCode: (...args: unknown[]) => mocks.decodeFriendCode(...args),
  };
});

vi.mock("../../lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../lib")>();
  return {
    ...actual,
    uploadExerciseGif: (...args: unknown[]) => mocks.uploadExerciseGif(...args),
  };
});

vi.mock("qrcode", () => ({
  default: { toDataURL: vi.fn(async () => "data:image/png;base64,qr") },
}));



describe("useRowSwipe part 1", () => {
  beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })));
});

  afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

  describe("remaining atom and molecule branches", () => {
it("covers useRowSwipe cancel, short pull and unmounted commit paths", async () => {
    vi.useFakeTimers();
    const root = document.createElement("div");
    Object.defineProperty(root, "clientWidth", { value: 200 });
    const onDelete = vi.fn(async () => false);
    const { result, unmount } = renderHook(() => useRowSwipe({ enabled: true, onDelete }));
    result.current.rootRef.current = root;

    const down = (pointerId: number, clientX = 0, type = "pointerdown") => ({
      pointerId, button: 0, clientX, clientY: 0, target: root, type,
      defaultPrevented: false, stopPropagation: vi.fn(), preventDefault: vi.fn(),
    });
    act(() => {
      result.current.pointerHandlers.onPointerDown(down(1) as never);
      result.current.pointerHandlers.onPointerMove(down(1, -150, "pointermove") as never);
      result.current.pointerHandlers.onPointerUp(down(1, -150, "pointerup") as never);
    });
    expect(result.current.open).toBe(true);

    // Cancelling a tap on the open row does not close it.
    act(() => {
      result.current.pointerHandlers.onPointerDown(down(2) as never);
      result.current.pointerHandlers.onPointerCancel(down(2, 0, "pointercancel") as never);
    });
    expect(result.current.open).toBe(true);

    // A short pull on the open row springs back open.
    act(() => {
      result.current.pointerHandlers.onPointerDown(down(3) as never);
      result.current.pointerHandlers.onPointerMove(down(3, 10, "pointermove") as never);
      result.current.pointerHandlers.onPointerUp(down(3, 10, "pointerup") as never);
    });
    expect(result.current.open).toBe(true);

    result.current.rootRef.current = null;
    let pending: Promise<void> | undefined;
    act(() => {
      pending = result.current.commit();
    });
    act(() => { vi.advanceTimersByTime(500); });
    await act(async () => { await pending; });
    expect(onDelete).toHaveBeenCalledTimes(1);
    unmount();
  });
  });
});

describe("useRowSwipe part 2", () => {
  beforeEach(() => {
  vi.useRealTimers();
});

  afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

  describe("useRowSwipe", () => {
const setup = (onDelete = vi.fn(async () => true)) => {
    const el = document.createElement("div");
    Object.defineProperty(el, "clientWidth", { value: 300, configurable: true });
    el.classList.add("swipe-row-content");
    document.body.appendChild(el);
    const hook = renderHook(() => useRowSwipe({ enabled: true, onDelete }));
    hook.result.current.rootRef.current = el;
    return { el, onDelete, hook };
  };

const pointer = (props: Record<string, unknown>) => {
    const event = { stopPropagation: vi.fn(), ...props };
    return event;
  };

it("swipes, latches, closes and commits with failure recovery", async () => {
    vi.useFakeTimers();
    const onDelete = vi.fn(async () => false);
    const { el, hook } = setup(onDelete);
    const content = document.createElement("span");
    el.appendChild(content);
    content.closest = (selector: string) => (selector === ".swipe-row-content" ? content : null);
    el.closest = (selector: string) => (selector === ".swipe-row-content" ? content : null);
    act(() => hook.result.current.pointerHandlers.onPointerDown(pointer({
      target: content, pointerId: 1, button: 0, clientX: 200, clientY: 100,
    }) as never));
    const move = pointer({ target: content, pointerId: 1, clientX: 250, clientY: 105 });
    act(() => hook.result.current.pointerHandlers.onPointerMove(move as never));
    expect(hook.result.current.swiping).toBe(true);
    expect(el.style.getPropertyValue("--swipe-offset")).toBe("-50px");
    expect(move.stopPropagation).toHaveBeenCalled();
    act(() => hook.result.current.pointerHandlers.onPointerUp(pointer({ pointerId: 1 }) as never));
    expect(hook.result.current.open).toBe(true);
    expect(el.classList.contains("is-open")).toBe(true);
    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(el.classList.contains("is-settling")).toBe(false);

    act(() => hook.result.current.pointerHandlers.onPointerDown(pointer({
      target: content, pointerId: 2, button: 0, clientX: 200, clientY: 100,
    }) as never));
    act(() => hook.result.current.pointerHandlers.onPointerUp(pointer({ pointerId: 2 }) as never));
    expect(hook.result.current.open).toBe(false);

    act(() => hook.result.current.pointerHandlers.onPointerDown(pointer({
      target: content, pointerId: 3, button: 0, clientX: 200, clientY: 100,
    }) as never));
    act(() => hook.result.current.pointerHandlers.onPointerMove(pointer({
      pointerId: 3, clientX: 230, clientY: 102,
    }) as never));
    act(() => hook.result.current.pointerHandlers.onPointerUp(pointer({ pointerId: 3 }) as never));
    expect(hook.result.current.open).toBe(true);
    act(() => hook.result.current.pointerHandlers.onPointerDown(pointer({
      target: content, pointerId: 4, button: 0, clientX: 200, clientY: 100,
    }) as never));
    act(() => hook.result.current.pointerHandlers.onPointerMove(pointer({
      pointerId: 4, clientX: 160, clientY: 100,
    }) as never));
    act(() => hook.result.current.pointerHandlers.onPointerUp(pointer({ pointerId: 4 }) as never));
    expect(hook.result.current.open).toBe(false);

    act(() => hook.result.current.pointerHandlers.onPointerDown(pointer({
      target: content, pointerId: 5, button: 0, clientX: 200, clientY: 100,
    }) as never));
    act(() => hook.result.current.pointerHandlers.onPointerMove(pointer({
      pointerId: 5, clientX: 205, clientY: 200,
    }) as never));
    expect(hook.result.current.swiping).toBe(false);

    const commitPromise = act(() => {
      void hook.result.current.commit();
    });
    expect(hook.result.current.busy).toBe(true);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(180);
    });
    await commitPromise;
    expect(onDelete).toHaveBeenCalled();
    expect(hook.result.current.busy).toBe(false);
    expect(hook.result.current.open).toBe(false);
    el.remove();
    vi.useRealTimers();
  });

it("guards disabled, lifted and cancelled gestures and handles delete errors", async () => {
    vi.useFakeTimers();
    const onDelete = vi.fn(async () => {
      throw new Error("Nope");
    });
    const { el, hook } = setup(onDelete);
    const content = document.createElement("span");
    el.appendChild(content);
    content.closest = (selector: string) => (selector === ".swipe-row-content" ? content : null);
    el.closest = (selector: string) => (selector === ".swipe-row-content" ? content : null);
    act(() => hook.result.current.pointerHandlers.onPointerDown(pointer({
      target: content, pointerId: 1, button: 2, clientX: 200, clientY: 100,
    }) as never));
    act(() => hook.result.current.pointerHandlers.onPointerDown(pointer({
      target: document.body, pointerId: 1, button: 0, clientX: 200, clientY: 100,
    }) as never));
    const action = document.createElement("div");
    action.closest = (selector: string) => (selector === ".swipe-row-action" ? action : null);
    act(() => hook.result.current.pointerHandlers.onPointerDown(pointer({
      target: action, pointerId: 1, button: 0, clientX: 200, clientY: 100,
    }) as never));
    el.classList.add("is-lifted");
    act(() => hook.result.current.pointerHandlers.onPointerDown(pointer({
      target: content, pointerId: 1, button: 0, clientX: 200, clientY: 100,
    }) as never));
    act(() => hook.result.current.pointerHandlers.onPointerMove(pointer({
      pointerId: 1, clientX: 250, clientY: 100,
    }) as never));
    el.classList.remove("is-lifted");
    act(() => hook.result.current.pointerHandlers.onPointerDown(pointer({
      target: content, pointerId: 2, button: 0, clientX: 200, clientY: 100,
    }) as never));
    act(() => hook.result.current.pointerHandlers.onPointerMove(pointer({
      pointerId: 2, clientX: 250, clientY: 100,
    }) as never));
    act(() => hook.result.current.pointerHandlers.onPointerCancel(pointer({ type: "pointercancel", pointerId: 2 }) as never));
    expect(hook.result.current.open).toBe(false);
    act(() => hook.result.current.pointerHandlers.onPointerUp(pointer({ pointerId: 99 }) as never));

    act(() => {
      void hook.result.current.commit();
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(180);
    });
    expect(hook.result.current.busy).toBe(false);
    const disabledHook = renderHook(() => useRowSwipe({ enabled: false }));
    act(() => disabledHook.result.current.pointerHandlers.onPointerDown(pointer({
      target: content, pointerId: 1, button: 0, clientX: 0, clientY: 0,
    }) as never));
    el.remove();
    vi.useRealTimers();
  });
  });
});

describe("useRowSwipe part 3", () => {
  beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(matchMedia));
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
  mocks.loadQrDecoder.mockReset().mockResolvedValue(() => ({ data: "fit:ABC123" }));
  mocks.decodeFriendCode.mockReset().mockReturnValue({ detected: true, code: "ABC123" });
  mocks.uploadExerciseGif.mockReset().mockResolvedValue({ url: "https://cdn.test/a.gif" });
});

  afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  if (originalMediaDevices) Object.defineProperty(navigator, "mediaDevices", originalMediaDevices);
  else Object.defineProperty(navigator, "mediaDevices", { value: undefined, configurable: true });
});

  describe("batch 4: useRowSwipe", () => {
const makeRow = () => {
    const el = document.createElement("div");
    Object.defineProperty(el, "clientWidth", { value: 300, configurable: true });
    const content = document.createElement("span");
    el.appendChild(content);
    content.closest = (selector: string) => (selector === ".swipe-row-content" ? content : null);
    el.closest = (selector: string) => (selector === ".swipe-row-content" ? content : null);
    document.body.appendChild(el);
    return { el, content };
  };

const ev = (props: Record<string, unknown>) => ({ stopPropagation: vi.fn(), ...props });

const contentSelector = (selector: string, content: Element) => (selector === ".swipe-row-content" ? content : null);

it("ignores moves with no gesture, wrong pointers, jitter, taps and missing handlers", async () => {
    vi.useFakeTimers();
    const { el, content } = makeRow();
    const hook = renderHook(() => useRowSwipe({ enabled: true }));
    hook.result.current.rootRef.current = el;
    const handlers = () => hook.result.current.pointerHandlers;
    act(() => handlers().onPointerMove(ev({ pointerId: 1, clientX: 10, clientY: 10 }) as never));
    act(() => handlers().onPointerDown(ev({
      target: content, pointerId: 1, button: 0, clientX: 200, clientY: 100,
    }) as never));
    act(() => handlers().onPointerMove(ev({ pointerId: 9, clientX: 250, clientY: 100 }) as never));
    act(() => handlers().onPointerMove(ev({ pointerId: 1, clientX: 201, clientY: 101 }) as never));
    act(() => handlers().onPointerUp(ev({ pointerId: 9 }) as never));
    act(() => handlers().onPointerUp(ev({ pointerId: 1 }) as never));
    expect(hook.result.current.open).toBe(false);
    await act(async () => { await hook.result.current.commit(); });
    expect(hook.result.current.busy).toBe(false);
    el.remove();
  });

it("handles busy commits, successful deletes and missing row refs mid-gesture", async () => {
    vi.useFakeTimers();
    const { el, content } = makeRow();
    content.closest = (selector: string) => contentSelector(selector, content);
    el.closest = (selector: string) => contentSelector(selector, content);
    let resolveDelete!: (value: boolean) => void;
    const onDelete = vi.fn(() => new Promise<boolean>((resolve) => { resolveDelete = resolve; }));
    const hook = renderHook(() => useRowSwipe({ enabled: true, onDelete }));
    hook.result.current.rootRef.current = el;

    let first!: Promise<void>;
    await act(async () => {
      first = hook.result.current.commit();
      void hook.result.current.commit();
      await vi.advanceTimersByTimeAsync(180);
      resolveDelete(true);
      await first;
    });
    expect(onDelete).toHaveBeenCalledTimes(1);
    expect(hook.result.current.busy).toBe(true);

    const second = makeRow();
    second.content.closest = (selector: string) => contentSelector(selector, second.content);
    second.el.closest = (selector: string) => contentSelector(selector, second.content);
    const hook2 = renderHook(() => useRowSwipe({ enabled: true, onDelete: vi.fn(async () => undefined) }));
    hook2.result.current.rootRef.current = second.el;
    const h2 = () => hook2.result.current.pointerHandlers;
    act(() => h2().onPointerDown(ev({
      target: second.content, pointerId: 1, button: 0, clientX: 200, clientY: 100,
    }) as never));
    act(() => h2().onPointerMove(ev({ pointerId: 1, clientX: 250, clientY: 100 }) as never));
    hook2.result.current.rootRef.current = null;
    act(() => h2().onPointerMove(ev({ pointerId: 1, clientX: 260, clientY: 100 }) as never));
    act(() => h2().onPointerUp(ev({ pointerId: 1 }) as never));

    const third = makeRow();
    third.content.closest = (selector: string) => contentSelector(selector, third.content);
    third.el.closest = (selector: string) => contentSelector(selector, third.content);
    const hook3 = renderHook(() => useRowSwipe({ enabled: true, onDelete: vi.fn(async () => undefined) }));
    hook3.result.current.rootRef.current = third.el;
    const h3 = () => hook3.result.current.pointerHandlers;
    act(() => h3().onPointerDown(ev({
      target: third.content, pointerId: 1, button: 0, clientX: 200, clientY: 100,
    }) as never));
    act(() => h3().onPointerMove(ev({ pointerId: 1, clientX: 100, clientY: 100 }) as never));
    hook3.result.current.rootRef.current = null;
    act(() => h3().onPointerUp(ev({ pointerId: 1 }) as never));

    el.remove();
    second.el.remove();
    third.el.remove();
  });

it("cancels gestures on an open row and commits or settles without a root", async () => {
    vi.useFakeTimers();
    const { el, content } = makeRow();
    const onDelete = vi.fn(async () => undefined);
    const hook = renderHook(() => useRowSwipe({ enabled: true, onDelete }));
    hook.result.current.rootRef.current = el;
    const h = () => hook.result.current.pointerHandlers;
    act(() => h().onPointerDown(ev({ target: content, pointerId: 1, button: 0, clientX: 250, clientY: 100 }) as never));
    act(() => h().onPointerMove(ev({ pointerId: 1, clientX: 100, clientY: 100 }) as never));
    act(() => h().onPointerUp(ev({ pointerId: 1 }) as never));
    expect(hook.result.current.open).toBe(true);

    act(() => h().onPointerDown(ev({ target: content, pointerId: 2, button: 0, clientX: 200, clientY: 100 }) as never));
    act(() => h().onPointerCancel(ev({ type: "pointercancel", pointerId: 2 }) as never));
    expect(hook.result.current.open).toBe(true);

    act(() => h().onPointerDown(ev({ target: content, pointerId: 3, button: 0, clientX: 200, clientY: 100 }) as never));
    act(() => h().onPointerMove(ev({ pointerId: 3, clientX: 190, clientY: 100 }) as never));
    act(() => h().onPointerCancel(ev({ type: "pointercancel", pointerId: 3 }) as never));
    expect(hook.result.current.open).toBe(true);
    hook.unmount();
    el.remove();

    const second = makeRow();
    const settled = renderHook(() => useRowSwipe({ enabled: true }));
    settled.result.current.rootRef.current = second.el;
    const h2 = () => settled.result.current.pointerHandlers;
    act(() => h2().onPointerDown(ev({ target: second.content, pointerId: 1, button: 0, clientX: 200, clientY: 100 }) as never));
    act(() => h2().onPointerMove(ev({ pointerId: 1, clientX: 190, clientY: 100 }) as never));
    settled.result.current.rootRef.current = null;
    act(() => h2().onPointerUp(ev({ pointerId: 1 }) as never));
    second.el.remove();

    const committed = renderHook(() => useRowSwipe({ enabled: true, onDelete }));
    await act(async () => {
      const done = committed.result.current.commit();
      await vi.advanceTimersByTimeAsync(500);
      await done;
    });
    expect(onDelete).toHaveBeenCalledTimes(1);
  });
  });
});
