import { afterEach, describe, expect, it, vi } from "vitest";

import {
  isAlertSoundOn,
  normalizeTimerSound,
  playTimerSound,
  resolveAlertSound,
  TIMER_SOUNDS,
  vibrateTimerAlert,
} from "../timerAlert";

type StubOscillator = { type: string; frequency: { value: number } }
type AudioStub = {
  Ctx: unknown
  oscillators: StubOscillator[]
  close: ReturnType<typeof vi.fn>
}

// Minimal Web Audio surface: enough for playTimerSound to build its tones and
// to close the context, without a real audio device.
const stubAudio = (): AudioStub => {
  const oscillators: StubOscillator[] = []
  const close = vi.fn()
  class FakeAudioContext {
    currentTime = 0
    destination = {}
    close = close
    createOscillator = () => {
      const osc = {
        type: "sine",
        frequency: { value: 0 },
        connect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
      }
      oscillators.push(osc)
      return osc
    }
    createGain = () => {
      return {
        gain: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
        connect: vi.fn(),
      }
    }
  }
  return { Ctx: FakeAudioContext, oscillators, close }
}

const installAudio = (stub: AudioStub | null) => {
  Object.defineProperty(window, "AudioContext", {
    configurable: true,
    writable: true,
    value: stub ? stub.Ctx : undefined,
  })
}

afterEach(() => {
  vi.useRealTimers()
  installAudio(null)
})

describe("timerAlert", () => {
  it("normalizes sound names with a beep default", () => {
    expect(TIMER_SOUNDS).toEqual(["beep", "chime", "bell"]);
    expect(normalizeTimerSound("chime")).toBe("chime");
    expect(normalizeTimerSound(" BELL ")).toBe("bell");
    expect(normalizeTimerSound("off")).toBe("off");
    expect(normalizeTimerSound("unknown")).toBe("beep");
    expect(normalizeTimerSound(null)).toBe("beep");
  });

  it("resolves the effective alert sound", () => {
    expect(resolveAlertSound(false, "chime")).toBe("off");
    expect(resolveAlertSound(true, "off")).toBe("off");
    expect(resolveAlertSound(true, "chime")).toBe("chime");
    expect(isAlertSoundOn(true, "bell")).toBe(true);
    expect(isAlertSoundOn(false, "bell")).toBe(false);
  });

  it("vibrates without throwing when unsupported", () => {
    expect(() => vibrateTimerAlert()).not.toThrow();
  });
});

describe("playTimerSound", () => {
  it("plays one beep for the default sound", () => {
    const stub = stubAudio();
    installAudio(stub);
    vi.useFakeTimers();

    playTimerSound("beep");

    expect(stub.oscillators).toHaveLength(1);
    expect(stub.oscillators[0].frequency.value).toBe(880);
    expect(stub.close).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1600);
    expect(stub.close).toHaveBeenCalledTimes(1);
  });

  it("plays two tones for a chime", () => {
    const stub = stubAudio();
    installAudio(stub);

    playTimerSound("chime");

    expect(stub.oscillators.map((o) => o.frequency.value)).toEqual([660, 990]);
  });

  it("plays two tones for a bell", () => {
    const stub = stubAudio();
    installAudio(stub);

    playTimerSound("bell");

    expect(stub.oscillators.map((o) => o.frequency.value)).toEqual([520, 1040]);
    expect(stub.oscillators[0].type).toBe("triangle");
  });

  it("makes no sound when muted", () => {
    const stub = stubAudio();
    installAudio(stub);

    playTimerSound("off");

    expect(stub.oscillators).toHaveLength(0);
    expect(stub.close).not.toHaveBeenCalled();
  });

  it("does nothing when the browser has no audio context", () => {
    installAudio(null);
    expect(() => playTimerSound("bell")).not.toThrow();
  });
});
