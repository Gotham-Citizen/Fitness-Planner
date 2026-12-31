import { describe, expect, it } from "vitest";

import { strengthMetaOf } from "../strength";

import type {  Exercise } from "../../types/index";

describe("strength session guards", () => {
const bench = { id: "1", name: "Bench", target: "chest", category: "chest", equipment: "barbell" } as Exercise;

it("handles string dates, incomplete sessions, missing sets and invalid sets", () => {
    const now = Date.UTC(2026, 0, 14, 12);
    const recent = new Date(now - 3600000).toISOString();
    const meta = strengthMetaOf({
      exercises: [bench],
      now: new Date(now).toISOString(),
      sessions: [
        { id: "a", startedAt: recent, sets: [{ exercise_id: "1", reps: 5, weight: 50 }] },
        { id: "c", completedAt: recent },
        {
          id: "d",
          completedAt: recent,
          sets: [
            { exercise_id: "1", reps: 0, weight: 50 },
            { exerciseId: "1", reps: 3, weight: 50 },
          ],
        },
      ] as never,
    });
    expect(meta.trained.chest).toBe(true);
    expect(meta.values.chest).toBe(1);
  });
  });
