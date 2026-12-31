import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { RirPickerSheet } from "../molecules/RirPickerSheet/RirPickerSheet";

const mocks = vi.hoisted(() => ({
  loadQrDecoder: vi.fn(),
  decodeFriendCode: vi.fn(),
  uploadExerciseGif: vi.fn(),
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

beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(matchMedia));
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
  mocks.loadQrDecoder.mockReset().mockResolvedValue(() => ({ data: "fit:ABC123" }));
  mocks.decodeFriendCode.mockReset().mockReturnValue({ detected: true, code: "ABC123" });
  mocks.uploadExerciseGif.mockReset().mockResolvedValue({ url: "https://cdn.test/a.gif" });
});

const preset = (prefix: string) => document.querySelector(`button[aria-label^="${prefix}"]`) as HTMLButtonElement;
const toggle = (label: string) =>
  [...document.querySelectorAll(".segmented-toggle-button")].find((b) => b.textContent === label) as HTMLButtonElement;

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  if (originalMediaDevices) Object.defineProperty(navigator, "mediaDevices", originalMediaDevices);
  else Object.defineProperty(navigator, "mediaDevices", { value: undefined, configurable: true });
});

describe("batch 4: small components", () => {
it("RirPickerSheet ignores a non-finite RPE value and keeps no preset active", () => {
    render(<RirPickerSheet value={Number.NaN} scale="rpe" />);
    expect(document.querySelectorAll('.menu-item[aria-pressed="true"]')).toHaveLength(0);
  });

  it("picks, clears and switches presets in both scales", () => {
    const onSelect = vi.fn();
    const onClose = vi.fn();
    render(<RirPickerSheet value={3} scale="rir" onSelect={onSelect} onClose={onClose} />);
    expect(preset("RIR 3:").getAttribute("aria-pressed")).toBe("true");
    expect(preset("RIR 2:").getAttribute("aria-pressed")).toBe("false");
    preset("RIR 3:").click();
    expect(onSelect).toHaveBeenLastCalledWith(null, "rir");
    expect(onClose).toHaveBeenCalledTimes(1);
    preset("RIR 2:").click();
    expect(onSelect).toHaveBeenLastCalledWith(2, "rir");

    // Re-selecting the active tab keeps the current scale.
    fireEvent.click(toggle("RIR"));
    expect(preset("RIR 3:").getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(toggle("RPE"));
    expect(preset("RPE 7:").getAttribute("aria-pressed")).toBe("true");
    preset("RPE 7:").click();
    expect(onSelect).toHaveBeenLastCalledWith(null, "rpe");
    preset("RPE 8:").click();
    expect(onSelect).toHaveBeenLastCalledWith(2, "rpe");
  });

  it("marks the 4+ preset active for high values and locks the scale when asked", () => {
    const { unmount } = render(<RirPickerSheet value={5} scale="rir" />);
    expect(preset("RIR 4+").getAttribute("aria-pressed")).toBe("true");
    unmount();

    render(<RirPickerSheet value={4} scale="rpe" lockScale />);
    expect(document.querySelector(".segmented-toggle")).toBeNull();
    expect(preset("RPE 6-").getAttribute("aria-pressed")).toBe("true");
  });

  it("commits a typed RIR value on blur and Enter", () => {
    const onSelect = vi.fn();
    render(<RirPickerSheet value={null} scale="rir" onSelect={onSelect} />);
    const input = document.querySelector(".effcell-stp input") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "12" } });
    fireEvent.blur(input);
    expect(onSelect).toHaveBeenLastCalledWith(10, "rir");

    onSelect.mockClear();
    fireEvent.change(input, { target: { value: "nope" } });
    fireEvent.blur(input);
    expect(onSelect).not.toHaveBeenCalled();

    fireEvent.change(input, { target: { value: "" } });
    fireEvent.blur(input);
    expect(onSelect).toHaveBeenLastCalledWith(null, "rir");

    fireEvent.change(input, { target: { value: "2" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onSelect).toHaveBeenLastCalledWith(2, "rir");
    fireEvent.keyDown(input, { key: "a" });
  });

  it("steps RIR up and down and clears at the empty draft", () => {
    const onSelect = vi.fn();
    render(<RirPickerSheet value={null} scale="rir" onSelect={onSelect} />);
    const input = document.querySelector(".effcell-stp input") as HTMLInputElement;
    fireEvent.click(screen.getByLabelText("Increase"));
    expect(onSelect).toHaveBeenLastCalledWith(0.5, "rir");
    fireEvent.click(screen.getByLabelText("Increase"));
    expect(onSelect).toHaveBeenLastCalledWith(1, "rir");
    fireEvent.click(screen.getByLabelText("Decrease"));
    expect(onSelect).toHaveBeenLastCalledWith(0.5, "rir");
    fireEvent.change(input, { target: { value: "0" } });
    fireEvent.click(screen.getByLabelText("Decrease"));
    expect(onSelect).toHaveBeenLastCalledWith(0, "rir");
    fireEvent.change(input, { target: { value: "" } });
    fireEvent.click(screen.getByLabelText("Decrease"));
    expect(onSelect).toHaveBeenLastCalledWith(null, "rir");
    fireEvent.change(input, { target: { value: "bad" } });
    fireEvent.click(screen.getByLabelText("Increase"));
    expect(onSelect).toHaveBeenLastCalledWith(0.5, "rir");
  });

  it("steps and commits RPE values", () => {
    const onSelect = vi.fn();
    render(<RirPickerSheet value={null} scale="rpe" onSelect={onSelect} />);
    const input = document.querySelector(".effcell-stp input") as HTMLInputElement;
    fireEvent.click(screen.getByLabelText("Increase"));
    expect(onSelect).toHaveBeenLastCalledWith(0, "rpe");
    fireEvent.change(input, { target: { value: "8" } });
    fireEvent.click(screen.getByLabelText("Increase"));
    expect(onSelect).toHaveBeenLastCalledWith(1.5, "rpe");
    fireEvent.change(input, { target: { value: "9" } });
    fireEvent.click(screen.getByLabelText("Decrease"));
    expect(onSelect).toHaveBeenLastCalledWith(1.5, "rpe");
    fireEvent.change(input, { target: { value: "" } });
    fireEvent.click(screen.getByLabelText("Decrease"));
    expect(onSelect).toHaveBeenLastCalledWith(null, "rpe");
    fireEvent.change(input, { target: { value: "bad" } });
    fireEvent.click(screen.getByLabelText("Increase"));
    expect(onSelect).toHaveBeenLastCalledWith(0, "rpe");
    fireEvent.change(input, { target: { value: "5" } });
    fireEvent.blur(input);
    expect(onSelect).toHaveBeenLastCalledWith(4, "rpe");
    fireEvent.change(input, { target: { value: "7" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onSelect).toHaveBeenLastCalledWith(3, "rpe");
  });
  });
