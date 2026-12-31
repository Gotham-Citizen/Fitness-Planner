import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { FriendRow } from "../molecules";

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
  const actual = await importOriginal<typeof import("../../lib/api")>();
  return {
    ...actual,
    uploadExerciseGif: (...args: unknown[]) => mocks.uploadExerciseGif(...args),
  };
});

vi.mock("qrcode", () => ({
  default: { toDataURL: vi.fn(async () => "data:image/png;base64,qr") },
}));

describe("FriendRow part 1", () => {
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

  describe("batch 4: small components", () => {
it("FriendRow falls back to an empty user, email name and question mark", () => {
    const { container, rerender } = render(
      <FriendRow item={{ id: "r1", status: "incoming", direction: "incoming" } as never} />,
    );
    expect(container.textContent).toContain("?");
    expect(container.querySelectorAll(".friend-row-name")).toHaveLength(1);

    rerender(
      <FriendRow
        item={{ id: "r2", status: "incoming", direction: "incoming", user: { id: "u2", email: "a@b.test" } } as never}
      />,
    );
    expect(container.querySelector(".friend-row-name")?.textContent).toBe("a@b.test");
  });
  });
});

describe("FriendRow part 2", () => {
  afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

  describe("remaining simple gaps", () => {
it("fires FriendRow throw and remove actions", () => {
    vi.useFakeTimers();
    const onThrow = vi.fn();
    const onRemove = vi.fn();
    const { container } = render(
      <FriendRow
        item={{ id: "r1", status: "accepted", user: { id: "u1", name: "Ann" } } as never}
        onThrow={onThrow}
        onRemove={onRemove}
      />,
    );
    fireEvent.click(container.querySelector(".throw-item-button") as HTMLElement);
    expect(onThrow).toHaveBeenCalledWith(expect.objectContaining({ type: expect.any(String), source: "friend" }));
    const hold = container.querySelectorAll(".friend-row-action");
    const remove = hold[hold.length - 1] as HTMLElement;
    fireEvent.keyDown(remove, { key: " " });
    act(() => { vi.advanceTimersByTime(2000); });
    expect(onRemove).toHaveBeenCalledWith("r1");
  });
  });
});

describe("FriendRow part 3", () => {
  afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

  describe("below-90 branch tests", () => {
it("FriendRow falls back to an empty user and a question-mark name", () => {
    render(
      <FriendRow
        item={{ id: "r1", status: "pending", direction: "outgoing" } as never}
      />,
    );
    expect(screen.getAllByText("?").length).toBeGreaterThan(0);
  });
  });
});
