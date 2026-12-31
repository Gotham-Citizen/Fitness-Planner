import { createElement } from "react";
import { renderToString } from "react-dom/server";

import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ThrowProjectiles } from "../organisms/ThrowHitOverlay/ThrowProjectiles";
import { ThrowHitOverlay } from "../organisms";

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

const mediaQuery = (matches = false) => vi.fn(() => ({
  matches,
  media: "",
  onchange: null,
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
  addListener: vi.fn(),
  removeListener: vi.fn(),
  dispatchEvent: vi.fn(() => false),
}));

vi.mock("../../utils/index", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../utils/index")>();
  return {
    ...actual,
    loadQrDecoder: (...args: unknown[]) => mocks.loadQrDecoder(...args),
    decodeFriendCode: (...args: unknown[]) => mocks.decodeFriendCode(...args),
  };
});

vi.mock("../../lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../lib/api")>();
  return {
    ...actual,
    uploadExerciseGif: (...args: unknown[]) => mocks.uploadExerciseGif(...args),
  };
});

vi.mock("qrcode", () => ({
  default: { toDataURL: vi.fn(async () => "data:image/png;base64,qr") },
}));

vi.mock("../../hooks/index", () => ({
  useDialogFocus: vi.fn(),
}));

describe("ThrowHitOverlay part 1", () => {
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

  describe("batch 4: ThrowHitOverlay", () => {
it("falls back for a blank item type and updates dims from ResizeObserver", () => {
    vi.useFakeTimers();
    let observerCb: ResizeObserverCallback | null = null;
    const observe = vi.fn();
    const disconnect = vi.fn();
    class FakeResizeObserver {
      // A class constructor cannot be an arrow; the repo's arrow-only rule is waived.
      // eslint-disable-next-line no-restricted-syntax
      constructor(cb: ResizeObserverCallback) { observerCb = cb; }
      observe = observe;
      unobserve = vi.fn();
      disconnect = disconnect;
    }
    vi.stubGlobal("ResizeObserver", FakeResizeObserver);
    const { container, unmount } = render(
      <ThrowHitOverlay
        batch={{
          key: "b1",
          items: [{ id: "i1", fromUserId: "u1", fromName: "Sam", targetName: "Me", createdAt: "", type: "", count: 1 }],
        }}
        onDone={vi.fn()}
      />,
    );
    expect(container.querySelector(".throw-overlay")).toBeInTheDocument();
    expect(observe).toHaveBeenCalled();
    const emit = (width: number, height: number) => {
      act(() => {
        observerCb?.([{ contentRect: { width, height } } as ResizeObserverEntry], {} as ResizeObserver);
      });
    };
    emit(500, 600);
    emit(500, 620);
    emit(500, 620);
    act(() => { vi.advanceTimersByTime(5000); });
    unmount();
    expect(disconnect).toHaveBeenCalled();
  });

it("tracks window resize when ResizeObserver is unavailable", () => {
    vi.useFakeTimers();
    vi.stubGlobal("ResizeObserver", undefined);
    const { unmount } = render(
      <ThrowHitOverlay
        batch={{
          key: "b-resize",
          items: [{ id: "r1", type: "rose", targetX: 10, targetY: 10 }],
        } as never}
        onDone={vi.fn()}
      />,
    );
    act(() => { window.dispatchEvent(new Event("resize")); });
    unmount();
    vi.useRealTimers();
  });

it("renders particle hits for rose throws after they land", () => {
    vi.useFakeTimers();
    const { container, unmount } = render(
      <ThrowHitOverlay
        batch={{
          key: "b2",
          fromName: "Sam",
          items: [{ id: "i2", fromUserId: "u2", fromName: "Sam", targetName: "Me", createdAt: "", type: "rose", count: 1 }],
        }}
        onDone={vi.fn()}
      />,
    );
    act(() => { vi.advanceTimersByTime(5000); });
    expect(container.querySelector(".throw-title")).toBeInTheDocument();
    expect(container.querySelector(".throw-hit-group")?.firstChild).not.toBeNull();
    unmount();
  });
  });
});

describe("ThrowHitOverlay part 2", () => {
  beforeEach(() => {
  vi.stubGlobal("matchMedia", mediaQuery());
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

  afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

  describe("final simple branch coverage", () => {
it("renders ThrowHitOverlay without a window", () => {
    vi.stubGlobal("window", undefined);
    const html = renderToString(
      <ThrowHitOverlay
        batch={{
          key: "b1",
          fromName: "Sam",
          items: [{
            id: "i1",
            fromUserId: "u1",
            fromName: "Sam",
            targetName: "Me",
            createdAt: "",
            type: "egg",
            count: 1,
          }],
        }}
        onDone={vi.fn()}
      />,
    );
    expect(html).toContain("throw-overlay");
  });
  });
});

describe("ThrowHitOverlay part 3", () => {
  describe("SSR fallbacks without browser globals", () => {
it("uses the fallback stage size for ThrowHitOverlay", () => {
    const html = renderToString(createElement(ThrowHitOverlay, {
      batch: {
        key: "b1",
        items: [{ id: "i1", fromUserId: "u1", fromName: "Sam", targetName: "Me", createdAt: "", type: "egg", count: 1 }],
      },
      onDone: () => undefined,
    }));
    expect(html).toContain("throw-overlay");
  });
  });
});

describe("ThrowHitOverlay part 4", () => {
  describe("ThrowHitOverlay", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("renders nothing without a batch or items", () => {
    const done = vi.fn();
    const { container, rerender } = render(<ThrowHitOverlay batch={null} onDone={done} />);
    expect(container.firstChild).toBeNull();
    rerender(<ThrowHitOverlay batch={{ key: "b1", items: [] }} onDone={done} />);
    expect(container.firstChild).toBeNull();
  });

  it("reveals the summary and enables Done after the last hit lands", () => {
    const done = vi.fn();
    const { container } = render(
      <ThrowHitOverlay
        batch={{ key: "b1", fromName: "Sam", items: [{ id: "i1", fromUserId: "u1", fromName: "Sam", targetName: "Me", createdAt: "", type: "egg", count: 2 }] }}
        onDone={done}
      />,
    );
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(container.querySelectorAll(".throw-projectile").length).toBe(2);
    const button = screen.getByRole("button");
    expect(button).toBeDisabled();

    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(container.querySelector(".throw-title")).not.toBeNull();
    expect(container.querySelector(".throw-bottom")?.classList.contains("is-visible")).toBe(true);
    expect(button).not.toBeDisabled();
    act(() => {
      button.click();
    });
    expect(done).toHaveBeenCalled();
  });

  it("animates projectiles from all four edges and cancels them on unmount", () => {
    const cancel = vi.fn();
    const animate = vi.fn((frames: unknown[], options: unknown) => {
      void frames;
      void options;
      return { cancel };
    });
    Object.defineProperty(HTMLElement.prototype, "animate", { value: animate, configurable: true });
    vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: false, media: "" })));
    try {
      const specs = [
        { x: 10, y: 20, delay: 0, type: "egg" },
        { x: 30, y: 40, delay: 50, type: "rose" },
        { x: 50, y: 60, delay: 100, type: "egg" },
        { x: 70, y: 80, delay: 150, type: "unknown" },
      ];
      const { container, unmount } = render(<ThrowProjectiles specs={specs} width={300} height={400} />);
      expect(container.querySelectorAll(".throw-projectile")).toHaveLength(4);
      expect(animate).toHaveBeenCalledTimes(4);
      const frames = animate.mock.calls[0][0] as Array<{ transform: string }>;
      expect(frames).toHaveLength(5);
      // Unknown throw types fall back to the egg emoji.
      expect(container.querySelectorAll(".throw-projectile")[3].textContent).not.toBe("");
      unmount();
      expect(cancel).toHaveBeenCalledTimes(4);
    } finally {
      delete (HTMLElement.prototype as unknown as { animate?: unknown }).animate;
      vi.unstubAllGlobals();
    }
  });

  it("hides projectiles for reduced motion and tolerates missing animations", () => {
    vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: true, media: "" })));
    const reduced = render(
      <ThrowProjectiles specs={[{ x: 1, y: 2, delay: 0, type: "egg" }]} width={100} height={100} />,
    );
    const node = reduced.container.querySelector(".throw-projectile") as HTMLElement;
    expect(node.style.opacity).toBe("0");
    reduced.unmount();

    vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: false, media: "" })));
    Object.defineProperty(HTMLElement.prototype, "animate", { value: () => undefined, configurable: true });
    try {
      const noAnimation = render(
        <ThrowProjectiles specs={[{ x: 1, y: 2, delay: 0, type: "egg" }]} width={100} height={100} />,
      );
      noAnimation.unmount();
    } finally {
      delete (HTMLElement.prototype as unknown as { animate?: unknown }).animate;
      vi.unstubAllGlobals();
    }
  });

  it("uses the rose wording for a rose-only batch", () => {
    render(
      <ThrowHitOverlay
        batch={{ key: "b2", items: [{ id: "i2", fromUserId: "u2", fromName: "Sam", targetName: "Me", createdAt: "", type: "rose", count: 1 }] }}
        onDone={vi.fn()}
      />,
    );
    expect(screen.getByText("?").closest(".throw-who")).not.toBeNull();
    expect(screen.getByRole("dialog").getAttribute("aria-label")).toMatch(/rose/i);
  });
});
});
