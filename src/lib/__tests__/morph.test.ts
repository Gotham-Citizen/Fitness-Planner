import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { consumeMorph, forgetMorphSource, markMorphSource, morphIsPending, runMorphUpdate,runReturnMorph } from "../morph";

let transitionFinished: Promise<void>;

let startViewTransition: ReturnType<typeof vi.fn>;

const card = (id = "ex-1", withName = true, withImage = true) => {
  const el = document.createElement("article");
  el.className = "movement-card";
  el.setAttribute("data-movement-id", id);
  const media = document.createElement("span");
  media.className = "movement-card-media";
  if (withImage) media.appendChild(document.createElement("img"));
  if (withName) {
    const name = document.createElement("span");
    name.className = "movement-card-name";
    el.appendChild(name);
  }
  el.appendChild(media);
  return el;
};

type Deferred = { promise: Promise<void>; resolve: () => void };

const deferred = (): Deferred => {
  let resolve = () => {};
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
};

const makeCard = (id = "ex-1") => {
  const el = document.createElement("article");
  el.className = "movement-card";
  el.setAttribute("data-movement-id", id);
  const name = document.createElement("span");
  name.className = "movement-card-name";
  const media = document.createElement("span");
  media.className = "movement-card-media";
  el.append(name, media);
  return el;
};

let transitionFinished_22: Promise<void>;

let skipTransition: ReturnType<typeof vi.fn>;

let startViewTransition_24: ReturnType<typeof vi.fn>;

const card_25 = (id = "ex-1", withImage = true) => {
  const el = document.createElement("article");
  el.className = "movement-card";
  el.setAttribute("data-movement-id", id);
  const name = document.createElement("span");
  name.className = "movement-card-name";
  const media = document.createElement("span");
  media.className = "movement-card-media";
  if (withImage) media.appendChild(document.createElement("img"));
  el.append(name, media);
  return el;
};

const rect = (top: number): DOMRect => ({
  top,
  bottom: top,
  left: 0,
  right: 0,
  width: 0,
  height: 0,
  x: 0,
  y: top,
  toJSON: () => ({}),
});





describe("morph part 1", () => {
  describe("morph baseline branches", () => {
  beforeEach(() => {
    transitionFinished = Promise.resolve();
    startViewTransition = vi.fn((cb: () => void) => {
      cb();
      return { finished: transitionFinished, skipTransition: vi.fn() };
    });
    document.body.innerHTML = "";
    forgetMorphSource();
    Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });
    Object.defineProperty(document, "startViewTransition", {
      value: startViewTransition,
      configurable: true,
      writable: true,
    });
    window.matchMedia = vi.fn(() => ({ matches: false })) as unknown as typeof window.matchMedia;
  });

  afterEach(() => {
    forgetMorphSource();
    delete (document as { startViewTransition?: unknown }).startViewTransition;
    delete (window as { matchMedia?: unknown }).matchMedia;
  });

  it("skips missing names and media images and handles missing return targets", async () => {
    const minimal = card("ex-3", false, false);
    document.body.appendChild(minimal);
    markMorphSource(minimal);
    expect(minimal.querySelector<HTMLElement>(".movement-card-media")?.style.viewTransitionName).toBe("");
    forgetMorphSource();

    const el = card("ex-4");
    const scroller = document.createElement("div");
    scroller.className = "app-main";
    document.body.append(el, scroller);
    markMorphSource(el);
    el.remove();
    const update = vi.fn();
    expect(runReturnMorph(update)).not.toBeNull();
    expect(update).toHaveBeenCalledTimes(1);

    scroller.remove();
    const target = card("ex-5");
    document.body.appendChild(target);
    markMorphSource(target);
    const updateWithoutScroller = vi.fn();
    const transition = runReturnMorph(updateWithoutScroller);
    expect(transition).not.toBeNull();
    expect(updateWithoutScroller).toHaveBeenCalledTimes(1);
    await transitionFinished;
  });
});
});

describe("morph part 2", () => {
  beforeEach(() => {
  vi.useRealTimers();
  document.body.innerHTML = "";
  forgetMorphSource();
  Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });
  window.matchMedia = vi.fn(() => ({ matches: false })) as unknown as typeof window.matchMedia;
});

  afterEach(() => {
  forgetMorphSource();
  delete (document as { startViewTransition?: unknown }).startViewTransition;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.innerHTML = "";
});

  describe("morph restore branches", () => {
it("handles return morphs with a moved card and page layers", async () => {
    const transitions: Deferred[] = [];
    const startViewTransition = vi.fn((cb: () => void) => {
      cb();
      const transition = deferred();
      transitions.push(transition);
      return { finished: transition.promise, skipTransition: vi.fn() };
    });
    Object.defineProperty(document, "startViewTransition", {
      value: startViewTransition,
      configurable: true,
      writable: true,
    });

    const card = makeCard("ex-2");
    card.getBoundingClientRect = (() => ({ top: 100 })) as never;
    card.querySelector(".movement-card-media")?.appendChild(document.createElement("img"));
    const scroller = document.createElement("div");
    scroller.className = "app-main";
    let scrollTop = 0;
    Object.defineProperty(scroller, "scrollTop", {
      get: () => scrollTop,
      set: (value: number) => {
        scrollTop = value;
      },
      configurable: true,
    });
    document.body.append(card, scroller);
    markMorphSource(card);
    card.getBoundingClientRect = (() => ({ top: 130 })) as never;
    const update = vi.fn();
    expect(runReturnMorph(update)).not.toBeNull();
    expect(update).toHaveBeenCalled();
    expect(scroller.scrollTop).toBe(30);

    const layer = document.createElement("div");
    layer.className = "page-push-enter";
    layer.style.transform = "translateX(-50%)";
    document.body.appendChild(layer);
    markMorphSource(card);
    expect(runReturnMorph(() => undefined)).toBeNull();
    layer.style.transform = "";
    markMorphSource(card);
    runReturnMorph(() => undefined);

    transitions.forEach((transition) => transition.resolve());
    await Promise.resolve();
    await Promise.resolve();
  });
  });
});

describe("morph part 3", () => {
  describe("morph", () => {
  beforeEach(() => {
    transitionFinished_22 = Promise.resolve();
    skipTransition = vi.fn();
    startViewTransition_24 = vi.fn((cb: () => void) => {
      cb();
      return { finished: transitionFinished_22, skipTransition };
    });
    document.body.innerHTML = "";
    forgetMorphSource();
    Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });
    Object.defineProperty(document, "startViewTransition", {
      value: startViewTransition_24,
      configurable: true,
      writable: true,
    });
    window.matchMedia = vi.fn(() => ({ matches: false })) as unknown as typeof window.matchMedia;
  });

  afterEach(() => {
    consumeMorph();
    forgetMorphSource();
    delete (document as { startViewTransition?: unknown }).startViewTransition;
    delete (window as { matchMedia?: unknown }).matchMedia;
  });

  it("marks and consumes a pending morph source", () => {
    const el = card_25();
    document.body.appendChild(el);
    markMorphSource(el);
    expect(el.querySelector<HTMLElement>(".movement-card-name")?.style.viewTransitionName).toBe("movement-title");
    expect(el.querySelector<HTMLElement>(".movement-card-media")?.style.viewTransitionName).toBe("movement-gif");
    expect(morphIsPending()).toBe(true);
    expect(consumeMorph()).toBe(true);
    expect(consumeMorph()).toBe(false);
    expect(morphIsPending()).toBe(false);
  });

  it("only tags elements that exist and a card with a frame", () => {
    const empty = document.createElement("article");
    empty.className = "movement-card";
    document.body.appendChild(empty);
    markMorphSource(empty);
    expect(empty.style.viewTransitionName).toBe("");

    const plain = card_25("ex-plain", false);
    document.body.appendChild(plain);
    markMorphSource(plain);
    expect(plain.querySelector<HTMLElement>(".movement-card-name")?.style.viewTransitionName).toBe("movement-title");
    expect(plain.querySelector<HTMLElement>(".movement-card-media")?.style.viewTransitionName).toBe("");
  });

  it("skips morphing when reduced motion is enabled or the card is missing", () => {
    window.matchMedia = vi.fn(() => ({ matches: true })) as unknown as typeof window.matchMedia;
    const el = card_25();
    document.body.appendChild(el);
    markMorphSource(el);
    expect(morphIsPending()).toBe(false);
    markMorphSource(null);
    expect(morphIsPending()).toBe(false);
  });

  it("treats an old mark as not pending", () => {
    const now = vi.spyOn(performance, "now");
    now.mockReturnValue(1000);
    try {
      const el = card_25();
      document.body.appendChild(el);
      markMorphSource(el);
      expect(morphIsPending()).toBe(true);
      now.mockReturnValue(3000);
      expect(morphIsPending()).toBe(false);
      expect(consumeMorph()).toBe(false);
    } finally {
      now.mockRestore();
    }
  });

  it("runs updates directly without a pending morph or transition support", () => {
    const update = vi.fn();
    const after = vi.fn();
    runMorphUpdate(update, after);
    expect(update).toHaveBeenCalledTimes(1);
    expect(after).toHaveBeenCalledTimes(1);
    expect(startViewTransition_24).not.toHaveBeenCalled();
  });

  it("runs updates directly when the document is hidden", () => {
    const el = card_25();
    document.body.appendChild(el);
    markMorphSource(el);
    Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
    const update = vi.fn();
    expect(runMorphUpdate(update)).toBeNull();
    expect(update).toHaveBeenCalledTimes(1);
    expect(startViewTransition_24).not.toHaveBeenCalled();
  });

  it("wraps updates and return morphs in view transitions", async () => {
    const el = card_25();
    const scroller = document.createElement("div");
    scroller.className = "app-main";
    document.body.append(el, scroller);
    markMorphSource(el);
    const update = vi.fn();
    const after = vi.fn();
    const transition = runMorphUpdate(update, after);
    expect(transition).not.toBeNull();
    expect(startViewTransition_24).toHaveBeenCalledTimes(1);
    expect(update).toHaveBeenCalled();
    expect(after).toHaveBeenCalled();
    await transitionFinished_22;

    startViewTransition_24.mockClear();
    const next = card_25("ex-2");
    document.body.appendChild(next);
    markMorphSource(next);
    consumeMorph();
    markMorphSource(next);
    const backUpdate = vi.fn();
    const returned = runReturnMorph(backUpdate);
    expect(returned).not.toBeNull();
    expect(backUpdate).toHaveBeenCalled();
    expect(next.style.viewTransitionName).toBe("");
    await transitionFinished_22;
  });

  it("runs a transition without an after callback", async () => {
    const el = card_25();
    document.body.appendChild(el);
    markMorphSource(el);
    const update = vi.fn();
    const transition = runMorphUpdate(update);
    expect(transition).not.toBeNull();
    expect(update).toHaveBeenCalledTimes(1);
    await transitionFinished_22;
  });

  it("skips the active transition before starting the next one", async () => {
    let finishFirst!: () => void;
    const firstFinished = new Promise<void>((resolve) => { finishFirst = resolve; });
    const firstSkip = vi.fn();
    startViewTransition_24.mockImplementationOnce((cb: () => void) => {
      cb();
      return { finished: firstFinished, skipTransition: firstSkip };
    });
    const el = card_25();
    document.body.appendChild(el);
    markMorphSource(el);
    expect(runMorphUpdate(vi.fn())).not.toBeNull();
    expect(runMorphUpdate(vi.fn())).not.toBeNull();
    expect(firstSkip).toHaveBeenCalledTimes(1);
    finishFirst();
    await firstFinished;
  });

  it("ignores an error from skipping the active transition", async () => {
    let finish!: () => void;
    const finished = new Promise<void>((resolve) => { finish = resolve; });
    startViewTransition_24.mockImplementationOnce((cb: () => void) => {
      cb();
      return { finished, skipTransition: () => { throw new Error("already skipped"); } };
    });
    const el = card_25();
    document.body.appendChild(el);
    markMorphSource(el);
    runMorphUpdate(vi.fn());
    expect(runMorphUpdate(vi.fn())).not.toBeNull();
    finish();
    await finished;
  });

  it("falls back when starting an update transition throws", () => {
    const el = card_25();
    document.body.appendChild(el);
    markMorphSource(el);
    startViewTransition_24.mockImplementationOnce(() => {
      throw new Error("unsupported");
    });
    const update = vi.fn();
    const after = vi.fn();
    expect(runMorphUpdate(update, after)).toBeNull();
    expect(update).toHaveBeenCalledTimes(1);
    expect(after).toHaveBeenCalledTimes(1);
    expect(el.querySelector<HTMLElement>(".movement-card-name")?.style.viewTransitionName).toBe("");
    expect(el.querySelector<HTMLElement>(".movement-card-media")?.style.viewTransitionName).toBe("");
  });

  it("falls back when a return morph has no source or page transition fails", () => {
    const update = vi.fn();
    expect(runReturnMorph(update)).toBeNull();
    expect(update).toHaveBeenCalledTimes(1);

    const el = card_25();
    document.body.appendChild(el);
    markMorphSource(el);
    startViewTransition_24.mockImplementation(() => {
      throw new Error("unsupported");
    });
    expect(runReturnMorph(update)).toBeNull();
    expect(update).toHaveBeenCalledTimes(2);
  });

  it("returns directly when the page is offscreen or no card matches", async () => {
    const el = card_25("ex-off");
    document.body.appendChild(el);
    markMorphSource(el);
    const layer = document.createElement("div");
    layer.className = "page-push-enter";
    layer.style.transform = "translateX(-10px)";
    document.body.appendChild(layer);
    const update = vi.fn();
    expect(runReturnMorph(update)).toBeNull();
    expect(update).toHaveBeenCalledTimes(1);
    layer.remove();

    const missing = card_25("ex-missing");
    document.body.appendChild(missing);
    markMorphSource(missing);
    missing.remove();
    expect(runReturnMorph(vi.fn())).not.toBeNull();
    await transitionFinished_22;
  });

  it("scrolls the list so the returning card sits under the detail", async () => {
    const el = card_25("ex-scroll");
    const scroller = document.createElement("div");
    scroller.className = "app-main";
    Object.defineProperty(scroller, "scrollTop", { value: 0, writable: true, configurable: true });
    document.body.append(el, scroller);
    const rectSpy = vi.spyOn(el, "getBoundingClientRect");
    rectSpy.mockReturnValue(rect(120));
    markMorphSource(el);
    rectSpy.mockReturnValue(rect(20));
    expect(runReturnMorph(vi.fn())).not.toBeNull();
    expect(scroller.scrollTop).toBe(-100);
    rectSpy.mockRestore();
    await transitionFinished_22;
  });

  it("cleans up when a return transition rejects", async () => {
    let rejectFinished!: (reason?: unknown) => void;
    transitionFinished_22 = new Promise<void>((_, reject) => { rejectFinished = reject; });
    const el = card_25("ex-reject");
    document.body.appendChild(el);
    markMorphSource(el);
    const update = vi.fn();
    expect(runReturnMorph(update)).not.toBeNull();
    expect(update).toHaveBeenCalledTimes(1);
    rejectFinished(new Error("aborted"));
    await transitionFinished_22.catch(() => {});
    await Promise.resolve();
    expect(morphIsPending()).toBe(false);
    expect(el.querySelector<HTMLElement>(".movement-card-name")?.style.viewTransitionName).toBe("");
  });
});
});
