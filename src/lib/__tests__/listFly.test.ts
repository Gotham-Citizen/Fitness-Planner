import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { FLY_MS, flyFrameToList, isFlightInProgress, LIST_ICON_ARRIVE } from "../listFly";

type FakeAnimation = { onfinish: (() => void) | null; oncancel: (() => void) | null };
let lastAnimation: FakeAnimation | null = null;

const animate = vi.fn(() => {
  lastAnimation = { onfinish: null, oncancel: null };
  return lastAnimation;
});

const rect = (left: number, top: number, width: number, height = width) =>
  ({ left, top, width, height }) as DOMRect;

describe("listFly", () => {
  beforeEach(() => {
    lastAnimation = null;
    animate.mockClear();
    document.body.innerHTML = "";
    Element.prototype.animate = animate as unknown as typeof Element.prototype.animate;
    window.matchMedia = vi.fn(() => ({ matches: false })) as unknown as typeof window.matchMedia;
    HTMLCanvasElement.prototype.getContext = vi.fn(() => ({ drawImage: vi.fn() })) as unknown as typeof HTMLCanvasElement.prototype.getContext;
  });

  afterEach(() => {
    delete (Element.prototype as { animate?: unknown }).animate;
    delete (window as { matchMedia?: unknown }).matchMedia;
    delete (HTMLCanvasElement.prototype as { getContext?: unknown }).getContext;
  });

  it("flies an image frame to the list icon and removes the layer on finish", () => {
    const target = document.createElement("div");
    target.setAttribute("data-list-fly-target", "");
    target.getBoundingClientRect = () => rect(300, 20, 30);
    const media = document.createElement("div");
    const img = document.createElement("img");
    img.getBoundingClientRect = () => rect(10, 100, 80);
    media.appendChild(img);
    document.body.append(media, target);
    const listener = vi.fn();
    target.addEventListener(LIST_ICON_ARRIVE, listener);

    flyFrameToList(media);
    expect(isFlightInProgress()).toBe(true);
    expect(document.querySelector(".list-fly-layer")).not.toBeNull();
    expect(animate).toHaveBeenCalledWith(expect.any(Array), expect.objectContaining({ duration: FLY_MS }));

    lastAnimation?.onfinish?.();
    expect(isFlightInProgress()).toBe(false);
    expect(document.querySelector(".list-fly-layer")).toBeNull();
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("copies canvas pixels and falls back when motion is reduced or data is missing", () => {
    const target = document.createElement("div");
    target.setAttribute("data-list-fly-target", "");
    target.getBoundingClientRect = () => rect(300, 20, 30);
    const media = document.createElement("div");
    const canvas = document.createElement("canvas");
    canvas.getContext = vi.fn(() => ({ drawImage: vi.fn() })) as unknown as typeof canvas.getContext;
    canvas.getBoundingClientRect = () => rect(10, 100, 80);
    media.appendChild(canvas);
    document.body.append(media, target);

    flyFrameToList(media);
    expect(document.querySelector(".list-fly-layer canvas")).not.toBeNull();
    lastAnimation?.oncancel?.();
    expect(isFlightInProgress()).toBe(false);

    const listener = vi.fn();
    target.addEventListener(LIST_ICON_ARRIVE, listener);
    flyFrameToList(null);
    expect(listener).toHaveBeenCalledTimes(1);

    window.matchMedia = vi.fn(() => ({ matches: true })) as unknown as typeof window.matchMedia;
    flyFrameToList(media);
    expect(listener).toHaveBeenCalledTimes(2);
    expect(isFlightInProgress()).toBe(false);
  });

  it("returns when there is no document or a rect has zero width", () => {
    const target = document.createElement("div");
    target.setAttribute("data-list-fly-target", "");
    target.getBoundingClientRect = () => rect(300, 20, 30);
    const media = document.createElement("div");
    const img = document.createElement("img");
    img.getBoundingClientRect = () => rect(10, 100, 0);
    media.appendChild(img);
    document.body.append(media, target);

    flyFrameToList(media);
    expect(document.querySelector(".list-fly-layer")).toBeNull();
    expect(isFlightInProgress()).toBe(false);

    const originalDocument = document;
    try {
      vi.stubGlobal("document", undefined);
      expect(() => flyFrameToList(media)).not.toThrow();
    } finally {
      vi.stubGlobal("document", originalDocument);
    }
  });
});
