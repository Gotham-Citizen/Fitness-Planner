import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { balanceRanking, MODES, recoveryStallFor, slugsForSide, WINDOWS } from "../organisms/MuscleBalanceView/balanceModel";

import "../../utils/i18n";

const mediaQuery = (matches: boolean) => ({
  matches,
  media: "",
  onchange: null,
  addListener: vi.fn(),
  removeListener: vi.fn(),
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
  dispatchEvent: vi.fn(() => false),
});

beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(() => mediaQuery(true)));
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("muscle balance model and formatters", () => {
const muscles = ["chest", "gluteal", "calves", "upper-back"];

it("defines modes, windows and filters slugs for a side", () => {
    expect(MODES.map((m) => m.id)).toEqual([
      "volume",
      "ready",
      "recovery",
      "fatigue",
      "strength",
    ]);
    expect(WINDOWS.map((w) => w.id)).toEqual([0, 7, 30]);
    expect(slugsForSide(["chest", "gluteal", "upper-back", "calves"], null, "front")).toEqual([
      "chest",
      "calves",
    ]);
    expect(slugsForSide(["chest", "gluteal"], undefined, "back")).toEqual(["gluteal"]);
    expect(slugsForSide(["chest", "gluteal"], new Set(["chest"]), "front")).toEqual(["chest"]);
    expect(slugsForSide(["gluteal", "upper-back"], new Set(["chest"]), "front")).toEqual([]);
  });

it("builds rankings for every balance mode", () => {
    const volume = { chest: 4, gluteal: 2 };
    const fatigue = { chest: 0.8, calves: 0.3, gluteal: 0.1 };
    const strength = { chest: 0.95, calves: 0.3 };
    const volumeRank = balanceRanking("volume", {
      volume,
      fatigue,
      strength,
      muscles,
    });
    expect(volumeRank.ranked.worked).toEqual(["chest", "gluteal"]);
    expect(volumeRank.levels.chest).toBeGreaterThan(0);

    const fatigueRank = balanceRanking("fatigue", {
      volume,
      fatigue,
      strength,
      muscles,
    });
    expect(fatigueRank.ranked.worked).toEqual(["chest", "calves", "gluteal"]);
    expect(fatigueRank.ranked.missed).toEqual(["upper-back"]);

    const recoveryRank = balanceRanking("recovery", {
      volume,
      fatigue,
      strength,
      muscles,
    });
    expect(recoveryRank.levels).toEqual({
      chest: 4,
      calves: 2,
      gluteal: 1,
      "upper-back": 0,
    });
    expect(recoveryRank.ranked.worked).toEqual(["gluteal", "calves", "chest"]);
    expect(recoveryRank.ranked.missed).toEqual(["upper-back"]);

    const readyRank = balanceRanking("ready", {
      volume,
      fatigue,
      strength,
      muscles,
    });
    expect(readyRank.ranked.worked).toEqual(["gluteal", "calves", "chest"]);
    expect(readyRank.ranked.missed).toEqual(["upper-back"]);

    const strengthRank = balanceRanking("strength", {
      volume,
      fatigue,
      strength,
      muscles,
    });
    expect(strengthRank.ranked.worked).toEqual(["chest", "calves", "gluteal", "upper-back"]);
    expect(strengthRank.ranked.missed).toEqual([]);
    expect(strengthRank.levels.chest).toBeGreaterThan(strengthRank.levels.calves);
  });

it("reports recovery stalls in hours and days", () => {
    expect(recoveryStallFor({}, muscles, 36 * 3600000)).toBeNull();
    const hours = recoveryStallFor({ chest: 0.55, gluteal: 0.8 }, muscles, 36 * 3600000);
    expect(hours?.count).toBe(2);
    expect(hours?.eta).toBe("~8h");
    const days = recoveryStallFor({ chest: 0.99, gluteal: 0.9 }, muscles, 36 * 3600000);
    expect(days?.eta).toBe("~3d");
  });
  });
