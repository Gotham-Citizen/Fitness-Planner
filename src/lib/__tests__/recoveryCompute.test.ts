import { describe, expect, it } from "vitest";

import { computeRecovery, sessionTonnages } from "../recoveryCompute";

import type { Exercise, SessionLike } from "../../types/index"

const sessions = (value: unknown): SessionLike[] => value as SessionLike[];

describe("lib coverage edges", () => {
it("covers recovery helpers and tonnage", () => {
    const ex = { id: "e1", category: "chest", target: "chest" } as unknown as Exercise;
    const rows = computeRecovery({
      exercises: [ex],
      allSessions: sessions([
        {
          completedAt: "2026-01-01T10:00:00Z",
          sets: [{ exercise_id: "e1", weight: "20", reps: "5" }],
        },
      ]),
      now: "2026-01-02T10:00:00Z",
    });
    expect(rows[0].setCount).toBe(1);
    const tonnage = sessionTonnages(
      sessions([
        {
          completedAt: "2026-01-01T10:00:00Z",
          sets: [{ exercise_id: "e1", weight: 20, reps: 5 }],
        },
      ])[0],
      new Map([[ex.id, ex]]),
      70,
    );
    expect(tonnage.chest).toBeGreaterThan(0);
  });
  });
