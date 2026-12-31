import { describe, expect, it } from "vitest";

import {
  FATIGUE_STATES,
  fatigueStateFor,
  fatigueStateOf,
  formatLastTrained,
  halfLifeDecay,
  RECOVERY_HOURS,
} from "../recoveryMetrics";

describe("recoveryMetrics", () => {
  it("computes half-life decay", () => {
    expect(RECOVERY_HOURS).toBe(72);
    expect(halfLifeDecay(0, 100)).toBe(1);
    expect(halfLifeDecay(100, 100)).toBe(0.5);
    expect(halfLifeDecay(200, 100)).toBe(0.25);
  });

  it("maps fatigue values to states", () => {
    expect(fatigueStateOf(0.1)).toBe(FATIGUE_STATES.READY);
    expect(fatigueStateOf(0.25)).toBe(FATIGUE_STATES.RECOVERING);
    expect(fatigueStateOf(0.5)).toBe(FATIGUE_STATES.RECOVERING);
    expect(fatigueStateOf(0.6)).toBe(FATIGUE_STATES.FATIGUED);
    expect(fatigueStateFor(0.1)).toBe("ready");
    expect(fatigueStateFor(0.3)).toBe("recovering");
    expect(fatigueStateFor(0.9)).toBe("fatigued");
  });

  it("formats last-trained times in both languages", () => {
    expect(formatLastTrained(null, "en")).toBe("not trained yet");
    expect(formatLastTrained(null, "zh")).toBe("从未训练");
    expect(formatLastTrained(new Date(Date.now() + 60000).toISOString(), "en")).toBe("just now");
    expect(formatLastTrained(new Date(Date.now() - 5 * 60000).toISOString(), "en")).toBe("5m ago");
    expect(formatLastTrained(new Date(Date.now() - 3 * 3600000).toISOString(), "en")).toBe("3h ago");
    expect(formatLastTrained(new Date(Date.now() - 3 * 86400000).toISOString(), "en")).toBe("3d ago");
    expect(formatLastTrained(new Date(Date.now() - 3 * 86400000).toISOString(), "zh")).toBe("3天前");
  });
});

describe("recoveryMetrics date formatting branches", () => {
const isoAgo = (ms: number) => new Date(Date.now() - ms).toISOString();

it("formats default-language and Chinese relative times", () => {
    expect(formatLastTrained(new Date().toISOString(), "en")).toBe("just now");
    expect(formatLastTrained(new Date().toISOString(), "zh")).toBe("刚刚");
    expect(formatLastTrained(isoAgo(5 * 60000 + 5000), "zh")).toBe("5分钟前");
    expect(formatLastTrained(isoAgo(3 * 3600000 + 5000), "zh")).toBe("3小时前");
  });
  });
