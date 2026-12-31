import { afterEach, beforeEach,describe, expect, it, vi } from "vitest";

import { flyThrow, stickToAvatar } from "../throwFlight";

const rect = (left: number, top: number, width = 40, height = 40) =>
  ({ left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON: () => ({}) }) as DOMRect;

const animate = vi.fn(() => ({ finished: Promise.resolve(), cancel: vi.fn() }));





describe("throwFlight part 1", () => {
  describe("utils coverage edges", () => {
afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = "";
  });

it("removes stuck hits after the fade timer", async () => {
    vi.useFakeTimers();
    const originalAnimate = Element.prototype.animate;
    Element.prototype.animate = vi.fn(() => ({ finished: Promise.resolve() })) as unknown as typeof Element.prototype.animate;
    try {
      const avatar = document.createElement("div");
      avatar.style.position = "static";
      document.body.appendChild(avatar);
      stickToAvatar({ avatarEl: avatar, type: "egg", index: 3 });
      expect(avatar.querySelectorAll(".throw-stick")).toHaveLength(1);
      vi.advanceTimersByTime(6500);
      await Promise.resolve();
      await Promise.resolve();
      expect(avatar.querySelectorAll(".throw-stick")).toHaveLength(0);
    } finally {
      Element.prototype.animate = originalAnimate;
    }
  });

it("removes stuck hits when the fade animation rejects", async () => {
    vi.useFakeTimers();
    const originalAnimate = Element.prototype.animate;
    Element.prototype.animate = vi.fn((keyframes: Keyframe[]) => {
      const isFade = Array.isArray(keyframes) && keyframes.length === 2
        && typeof (keyframes[0] as { opacity?: unknown } | undefined)?.opacity === "number"
        && (keyframes[0] as { transform?: unknown } | undefined)?.transform === undefined;
      return { finished: isFade ? Promise.reject(new Error("aborted")) : Promise.resolve() };
    }) as unknown as typeof Element.prototype.animate;
    try {
      const avatar = document.createElement("div");
      document.body.appendChild(avatar);
      stickToAvatar({ avatarEl: avatar, type: "rose", index: 4 });
      vi.advanceTimersByTime(6500);
      await Promise.resolve();
      await Promise.resolve();
      expect(avatar.querySelectorAll(".throw-stick")).toHaveLength(0);
    } finally {
      Element.prototype.animate = originalAnimate;
    }
  });

it("flies throws with fallback targets and unknown types", () => {
    vi.useFakeTimers();
    const from = document.createElement("div");
    const to = document.createElement("div");
    from.getBoundingClientRect = () =>
      ({ left: 0, top: 0, width: 20, height: 20, right: 20, bottom: 20, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect;
    to.getBoundingClientRect = from.getBoundingClientRect;
    const onHit = vi.fn();
    const onDone = vi.fn();
    flyThrow({ fromEl: from, toEl: to, type: "unknown", onHit, onDone });
    vi.advanceTimersByTime(700);
    expect(onHit).toHaveBeenCalledWith(to);
    expect(onDone).toHaveBeenCalled();

    const noFromHit = vi.fn();
    flyThrow({ toEl: to, onHit: noFromHit });
    expect(noFromHit).toHaveBeenCalledWith(to);
    flyThrow({ toEl: null });
  });
  });
});

describe("throwFlight part 2", () => {
  describe("throwFlight branches", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    document.body.innerHTML = "";
  });

  it("does nothing when avatar is missing or window is unavailable path is guarded", () => {
    expect(() => stickToAvatar({ avatarEl: null, type: "egg", index: 0 })).not.toThrow();
  });

  it("sets relative position, caps sticks, and renders tomato splat without animation support", () => {
    const avatar = document.createElement("div");
    avatar.getBoundingClientRect = () => rect(10, 10, 48, 48);
    Object.defineProperty(avatar, "offsetWidth", { value: 48, configurable: true });
    // existing 5 sticks so oldest removed
    for (let i = 0; i < 5; i += 1) {
      const stick = document.createElement("div");
      stick.className = "throw-stick";
      avatar.appendChild(stick);
    }
    const animate = vi.fn(() => ({ finished: Promise.resolve() }));
    (avatar as unknown as { animate: typeof animate }).animate = animate;
    vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: false })));

    stickToAvatar({ avatarEl: avatar, type: "tomato", index: 2 });

    expect(avatar.style.position).toBe("relative");
    expect(avatar.querySelectorAll(":scope > .throw-stick").length).toBe(5);
    expect(animate).toHaveBeenCalled();
  });

  it("renders egg and rose branches and removes with immediate timeout when no animation", () => {
    const avatar = document.createElement("div");
    avatar.style.position = "absolute";
    Object.defineProperty(avatar, "offsetWidth", { value: 0, configurable: true });
    avatar.getBoundingClientRect = () => rect(0, 0, 0, 0);
    vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: true })));
    vi.useFakeTimers();

    stickToAvatar({ avatarEl: avatar, type: "egg", index: 1 });
    stickToAvatar({ avatarEl: avatar, type: "rose" });
    expect(avatar.querySelectorAll(".throw-stick").length).toBe(2);

    vi.advanceTimersByTime(7600);
    expect(avatar.querySelectorAll(".throw-stick").length).toBe(0);
  });

  it("flyThrow hits immediately when reduced motion or missing rects", () => {
    const to = document.createElement("div");
    to.getBoundingClientRect = () => rect(100, 100);
    const onHit = vi.fn();
    const onDone = vi.fn();
    vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: true })));

    flyThrow({ fromEl: null, toEl: to, type: "egg", onHit, onDone });
    expect(onHit).toHaveBeenCalledWith(to);
    expect(onDone).toHaveBeenCalled();

    onHit.mockClear();
    onDone.mockClear();
    vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: false })));
    flyThrow({ fromEl: null, toEl: to, type: "egg", onHit, onDone });
    expect(onHit).toHaveBeenCalledWith(to);
    expect(onDone).toHaveBeenCalled();
  });

  it("flyThrow animates, falls back to egg config, and finishes via promise/timeout", async () => {
    const from = document.createElement("button");
    const to = document.createElement("div");
    from.getBoundingClientRect = () => rect(10, 20, 20, 20);
    to.getBoundingClientRect = () => rect(200, 120, 40, 40);
    document.body.append(from, to);
    const onHit = vi.fn();
    const onDone = vi.fn();
    vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: false })));

    const animState: { resolve?: () => void } = {};
    const animate = vi.fn(() => ({ finished: new Promise<void>((r) => { animState.resolve = r; }) }));
    const original = HTMLElement.prototype.animate;
    // @ts-expect-error test shim
    HTMLElement.prototype.animate = animate;

    flyThrow({ fromEl: from, toEl: to, type: "unknown-type", onHit, onDone });
    expect(document.body.querySelectorAll("span")).toHaveLength(1);
    animState.resolve?.();
    await Promise.resolve();
    await Promise.resolve();
    expect(onHit).toHaveBeenCalledWith(to);
    expect(onDone).toHaveBeenCalled();

    // no animate support -> timeout path
    // @ts-expect-error test shim
    HTMLElement.prototype.animate = undefined;
    vi.useFakeTimers();
    const onHit2 = vi.fn();
    flyThrow({ fromEl: from, toEl: to, type: "egg", onHit: onHit2, onDone: vi.fn() });
    vi.runAllTimers();
    expect(onHit2).toHaveBeenCalled();
    HTMLElement.prototype.animate = original;
  });
});
});

describe("throwFlight part 3", () => {
  describe("throwFlight", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    animate.mockClear();
    Element.prototype.animate = animate as unknown as typeof Element.prototype.animate;
    document.body.innerHTML = "";
    window.matchMedia = vi.fn(() => ({ matches: false })) as unknown as typeof window.matchMedia;
  });

  afterEach(() => {
    vi.useRealTimers();
    delete (Element.prototype as { animate?: unknown }).animate;
    delete (window as { matchMedia?: unknown }).matchMedia;
  });

  it("sticks a splat to an avatar, limits hits and removes it later", () => {
    const avatar = document.createElement("div");
    document.body.appendChild(avatar);
    for (let i = 0; i < 6; i += 1) stickToAvatar({ avatarEl: avatar, type: "egg", index: i });
    expect(avatar.querySelectorAll(".throw-stick").length).toBeLessThanOrEqual(5);
    expect(avatar.style.position).toBe("relative");
    expect(avatar.innerHTML).toContain("throw-splat".length ? "svg" : "");

    stickToAvatar({ avatarEl: avatar, type: "rose", index: 1 });
    expect(avatar.querySelector(".throw-stick")?.children.length).toBeGreaterThan(0);
    vi.advanceTimersByTime(6500);
    expect(avatar.querySelectorAll(".throw-stick").length).toBeLessThan(5);
    stickToAvatar({ avatarEl: null });
  });

  it("flies an emoji to the target and calls the callbacks", async () => {
    const from = document.createElement("button");
    const to = document.createElement("div");
    from.getBoundingClientRect = () => ({ left: 0, top: 0, width: 20, height: 20 }) as DOMRect;
    to.getBoundingClientRect = () => ({ left: 100, top: 100, width: 40, height: 40 }) as DOMRect;
    document.body.append(from, to);
    const onHit = vi.fn();
    const onDone = vi.fn();
    flyThrow({ fromEl: from, toEl: to, type: "egg", onHit, onDone });
    expect(document.body.querySelector("span")?.textContent).toBeTruthy();
    await vi.runAllTimersAsync();
    expect(onHit).toHaveBeenCalledWith(to);
    expect(onDone).toHaveBeenCalled();
  });

  it("falls back to callbacks when motion is reduced or the target is missing", () => {
    const onHit = vi.fn();
    const onDone = vi.fn();
    flyThrow({ toEl: null, onHit, onDone });
    expect(onHit).toHaveBeenCalledWith(null);
    expect(onDone).toHaveBeenCalled();

    window.matchMedia = vi.fn(() => ({ matches: true })) as unknown as typeof window.matchMedia;
    const to = document.createElement("div");
    flyThrow({ toEl: to, onHit, onDone });
    expect(onHit).toHaveBeenLastCalledWith(to);
    expect(animate).not.toHaveBeenCalledWith(expect.anything(), expect.anything());
  });

  it("renders cabbage leaves and tomato splats on the avatar", () => {
    const avatar = document.createElement("div");
    document.body.appendChild(avatar);
    stickToAvatar({ avatarEl: avatar, type: "cabbage", index: 2 });
    expect(avatar.querySelector(".throw-stick")?.children.length).toBeGreaterThan(0);
    stickToAvatar({ avatarEl: avatar, type: "tomato", index: 3 });
    expect(avatar.querySelectorAll(".throw-stick").length).toBe(2);
    expect(avatar.innerHTML).toContain("svg");
  });

  it("uses a random seed without an index and falls back when no start element exists", () => {
    const avatar = document.createElement("div");
    document.body.appendChild(avatar);
    stickToAvatar({ avatarEl: avatar, type: "egg" });
    expect(avatar.querySelector(".throw-stick")?.children.length).toBeGreaterThan(0);

    const to = document.createElement("div");
    document.body.appendChild(to);
    const onHit = vi.fn();
    const onDone = vi.fn();
    flyThrow({ toEl: to, type: "unknown-item", onHit, onDone });
    expect(onHit).toHaveBeenCalledWith(to);
    expect(onDone).toHaveBeenCalled();
    expect(document.body.querySelector("span")).toBeNull();
  });

  it("skips the avatar animation when motion is reduced", () => {
    window.matchMedia = vi.fn(() => ({ matches: true })) as unknown as typeof window.matchMedia;
    const avatar = document.createElement("div");
    const avatarAnimate = vi.fn();
    avatar.animate = avatarAnimate as unknown as typeof avatar.animate;
    document.body.appendChild(avatar);
    stickToAvatar({ avatarEl: avatar, type: "egg", index: 1 });
    expect(avatar.querySelector(".throw-stick")?.children.length).toBeGreaterThan(0);
    expect(avatarAnimate).not.toHaveBeenCalled();
  });

  it("removes the projectile with a timer when animate is unavailable", () => {
    delete (Element.prototype as { animate?: unknown }).animate;
    const avatar = document.createElement("div");
    document.body.appendChild(avatar);
    stickToAvatar({ avatarEl: avatar, type: "egg", index: 1 });
    vi.advanceTimersByTime(6500);
    expect(avatar.querySelectorAll(".throw-stick").length).toBe(0);

    const from = document.createElement("button");
    const to = document.createElement("div");
    from.getBoundingClientRect = () => ({ left: 0, top: 0, width: 20, height: 20 }) as DOMRect;
    to.getBoundingClientRect = () => ({ left: 100, top: 100, width: 40, height: 40 }) as DOMRect;
    document.body.append(from, to);
    const onHit = vi.fn();
    const onDone = vi.fn();
    flyThrow({ fromEl: from, toEl: to, type: "tomato", onHit, onDone });
    expect(document.body.querySelector("span")?.textContent).toBeTruthy();
    vi.advanceTimersByTime(700);
    expect(document.body.querySelector("span")).toBeNull();
    expect(onHit).toHaveBeenCalledWith(to);
    expect(onDone).toHaveBeenCalled();
  });
});
});
