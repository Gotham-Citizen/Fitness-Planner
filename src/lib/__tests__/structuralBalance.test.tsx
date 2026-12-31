import { describe, expect, it } from "vitest";

import {
  classify,
  computeBalance,
  ratioFor,
  resolveCurrent,
  resolveCurrentReps,
  targetFor,
} from "../structuralBalance";
import {
  BALANCE_STATUSES,
  type BalanceRole,
  EVALUATION_MODES,
  TEMPLATES,
} from "../structuralBalanceTemplates";

const day = (d: number) => new Date(2026, 5, d, 12).toISOString();

const barbell = (id: string) => ({ id, equipment: "barbell" }) as never;
const bodyweight = (id: string) => ({ id, equipment: "body weight" }) as never;

const session = (completedAt: string | null, sets: Record<string, unknown>[], extra: Record<string, unknown> = {}) =>
  ({ completedAt, sets, ...extra }) as never;

const role = (overrides: Partial<BalanceRole>): BalanceRole => ({
  id: "r",
  label: "Role",
  evaluationMode: EVALUATION_MODES.LOAD_RATIO,
  exerciseIds: ["e1"],
  ...overrides,
});

describe("resolveCurrent", () => {
  const exercises = [barbell("bench"), barbell("row"), bodyweight("dip")];

  it("reads a single rep as the load itself", () => {
    const sessions = [session(day(1), [{ exercise_id: "bench", reps: 1, weight: 100, weight_unit: "kg" }])];
    expect(resolveCurrent(sessions, exercises, ["bench"], 80)).toEqual({
      estKg: 100,
      w: 100,
      r: 1,
      d: day(1),
      exId: "bench",
    });
  });

  it("estimates a 1RM with Epley for more than one rep", () => {
    // Epley: 100 * (1 + 5 / 30) = 116.67
    const sessions = [session(day(1), [{ exercise_id: "bench", reps: 5, weight: 100, weight_unit: "kg" }])];
    const best = resolveCurrent(sessions, exercises, ["bench"], 80);
    expect(best?.estKg).toBeCloseTo(116.67, 1);
    expect(best?.r).toBe(5);
  });

  it("keeps the heaviest reading across sessions and whitelisted ids", () => {
    const sessions = [
      session(day(1), [{ exercise_id: "bench", reps: 1, weight: 100, weight_unit: "kg" }]),
      session(day(2), [{ exerciseId: "row", reps: 1, weight: 120, weight_unit: "kg" }]),
      session(day(3), [{ exercise_id: "bench", reps: 1, weight: 90, weight_unit: "kg" }]),
    ];
    const best = resolveCurrent(sessions, exercises, ["bench", "row"], 80);
    expect(best?.exId).toBe("row");
    expect(best?.estKg).toBe(120);
  });

  it("converts pound loads to kg", () => {
    const sessions = [session(day(1), [{ exercise_id: "bench", reps: 1, weight: 220, weight_unit: "lbs" }])];
    expect(resolveCurrent(sessions, exercises, ["bench"], 80)?.estKg).toBeCloseTo(99.79, 1);
  });

  it("reads load for a target rep count when reps is set", () => {
    const sessions = [session(day(1), [{ exercise_id: "bench", reps: 10, weight: 100, weight_unit: "kg" }])];
    const best = resolveCurrent(sessions, exercises, ["bench"], 80, 12);
    expect(best?.repsKg).toBeDefined();
    expect(best?.estKg).toBeUndefined();
    expect(best?.repsKg).toBeGreaterThan(0);
  });

  it("adds bodyweight to bodyweight exercises, using the stamped session weight first", () => {
    const sessions = [
      session(day(1), [{ exercise_id: "dip", reps: 1, weight: 20, weight_unit: "kg" }], { bodyweight: 90, bodyweightUnit: "kg" }),
    ];
    expect(resolveCurrent(sessions, exercises, ["dip"], 70)?.estKg).toBe(110);
  });

  it("falls back to the profile bodyweight when the session has none", () => {
    const sessions = [session(day(1), [{ exercise_id: "dip", reps: 1, weight: 20, weight_unit: "kg" }])];
    expect(resolveCurrent(sessions, exercises, ["dip"], 70)?.estKg).toBe(90);
  });

  it("skips a bodyweight set when no bodyweight is known", () => {
    const sessions = [session(day(1), [{ exercise_id: "dip", reps: 5, weight: 20, weight_unit: "kg" }])];
    expect(resolveCurrent(sessions, exercises, ["dip"], 0)).toBeNull();
  });

  it("ignores unfinished sessions, other exercises, bad reps and empty loads", () => {
    const sessions = [
      session(null, [{ exercise_id: "bench", reps: 1, weight: 200, weight_unit: "kg" }]),
      session(day(1), [
        { exercise_id: "row", reps: 1, weight: 150, weight_unit: "kg" },
        { exercise_id: "bench", reps: 0, weight: 150, weight_unit: "kg" },
        { exercise_id: "bench", reps: "x", weight: 150, weight_unit: "kg" },
        { exercise_id: "bench", reps: 1, weight: 0, weight_unit: "kg" },
        { exercise_id: "bench", reps: 1, weight: null, weight_unit: "kg" },
      ]),
      session(day(2), undefined as never),
      null as never,
    ];
    expect(resolveCurrent(sessions, exercises, ["bench"], 80)).toBeNull();
  });

  it("returns null with no sessions or exercises", () => {
    expect(resolveCurrent(null, null, ["bench"], 80)).toBeNull()
    expect(resolveCurrent([], [], [], 80)).toBeNull();
  });

  it("uses a bare id when the exercise is not in the catalogue", () => {
    const sessions = [session(day(1), [{ exercise_id: "ghost", reps: 1, weight: 50, weight_unit: "kg" }])];
    expect(resolveCurrent(sessions, [], ["ghost"], 80)?.estKg).toBe(50);
  });
});

describe("resolveCurrentReps", () => {
  it("returns the highest rep count across the whitelist", () => {
    const sessions = [
      session(day(1), [{ exercise_id: "pull", reps: 8, weight: 0 }]),
      session(day(2), [{ exerciseId: "chin", reps: 12, weight: 5 }]),
      session(day(3), [{ exercise_id: "pull", reps: 9.4, weight: 0 }]),
    ];
    expect(resolveCurrentReps(sessions, ["pull", "chin"])).toEqual({ r: 12, w: 5, d: day(2), exId: "chin" });
  });

  it("ignores unfinished sessions and invalid reps", () => {
    const sessions = [
      session(null, [{ exercise_id: "pull", reps: 20 }]),
      session(day(1), [{ exercise_id: "pull", reps: "abc" }, { exercise_id: "pull", reps: 0 }]),
    ];
    expect(resolveCurrentReps(sessions, ["pull"])).toBeNull();
    expect(resolveCurrentReps(null, ["pull"])).toBeNull();
  });
});

describe("targetFor", () => {
  const withFemale = role({ targetPct: 100, targetPctFemale: 80 });

  it("uses the male target by default", () => {
    expect(targetFor(withFemale, "male")).toBe(100);
    expect(targetFor(withFemale, undefined)).toBe(100);
  });

  it("uses the female target for female and other, when it exists", () => {
    expect(targetFor(withFemale, "Female")).toBe(80);
    expect(targetFor(withFemale, "OTHER")).toBe(80);
  });

  it("falls back to the male target when no female target is set", () => {
    expect(targetFor(role({ targetPct: 90 }), "female")).toBe(90);
  });

  it("uses the rep target for rep-count roles", () => {
    const reps = role({ evaluationMode: EVALUATION_MODES.REP_COUNT, repsTarget: 10, repsTargetFemale: 1 });
    expect(targetFor(reps, "male")).toBe(10);
    expect(targetFor(reps, "female")).toBe(1);
    expect(targetFor(role({ evaluationMode: EVALUATION_MODES.REP_COUNT, repsTarget: 5 }), "female")).toBe(5);
  });
});

describe("ratioFor", () => {
  const current = { estKg: 90, repsKg: 60, w: 0, r: 5, d: null, exId: "x" };

  it("load ratio: compares estimated 1RM to the anchor", () => {
    const r = role({ anchorRoleId: "anchor" });
    expect(ratioFor(r, current, { anchorCurrent: { estKg: 100, w: 0, r: 1, d: null, exId: "a" }, bodyweightKg: 80 })).toBe(90);
  });

  it("load ratio: null without a usable anchor", () => {
    const r = role({});
    expect(ratioFor(r, current, { anchorCurrent: null, bodyweightKg: 80 })).toBeNull();
    expect(ratioFor(r, current, { anchorCurrent: { estKg: 0, w: 0, r: 1, d: null, exId: "a" }, bodyweightKg: 80 })).toBeNull();
  });

  it("bodyweight ratio: uses load-for-reps when reps is above 1, else the 1RM", () => {
    const withReps = role({ evaluationMode: EVALUATION_MODES.BODYWEIGHT_RATIO, reps: 12 });
    expect(ratioFor(withReps, current, { bodyweightKg: 80 })).toBe(75);
    const single = role({ evaluationMode: EVALUATION_MODES.BODYWEIGHT_RATIO, reps: 1 });
    expect(ratioFor(single, current, { bodyweightKg: 90 })).toBe(100);
  });

  it("bodyweight ratio: null without bodyweight or a load", () => {
    const r = role({ evaluationMode: EVALUATION_MODES.BODYWEIGHT_RATIO, reps: 1 });
    expect(ratioFor(r, current, { bodyweightKg: 0 })).toBeNull();
    expect(ratioFor(r, { ...current, estKg: undefined, repsKg: undefined }, { bodyweightKg: 80 })).toBeNull();
  });

  it("rep count: reps as a share of the target", () => {
    const r = role({ evaluationMode: EVALUATION_MODES.REP_COUNT });
    expect(ratioFor(r, { ...current, r: 5 }, { bodyweightKg: 80, targetPct: 10 })).toBe(50);
    expect(ratioFor(r, current, { bodyweightKg: 80 })).toBeNull();
  });
});

describe("classify", () => {
  it("returns no-data for a missing reading", () => {
    expect(classify(null, 100)).toBe(BALANCE_STATUSES.NO_DATA);
    expect(classify(undefined, 100)).toBe(BALANCE_STATUSES.NO_DATA);
    expect(classify(Number.NaN, 100)).toBe(BALANCE_STATUSES.NO_DATA);
  });

  it("returns weak when no target is set", () => {
    expect(classify(90, undefined)).toBe(BALANCE_STATUSES.WEAK);
    expect(classify(90, null)).toBe(BALANCE_STATUSES.WEAK);
    expect(classify(90, Number.POSITIVE_INFINITY)).toBe(BALANCE_STATUSES.WEAK);
  });

  it("returns balanced at or above target", () => {
    expect(classify(100, 100)).toBe(BALANCE_STATUSES.BALANCED);
    expect(classify(120, 100)).toBe(BALANCE_STATUSES.BALANCED);
  });

  it("returns borderline within the 5% band below target", () => {
    expect(classify(95, 100)).toBe(BALANCE_STATUSES.BORDERLINE);
    expect(classify(95.5, 100)).toBe(BALANCE_STATUSES.BORDERLINE);
  });

  it("returns weak below the band", () => {
    expect(classify(94.9, 100)).toBe(BALANCE_STATUSES.WEAK);
  });
});

describe("computeBalance", () => {
  it("evaluates the Poliquin template against anchor-relative ratios", () => {
    const exercises = [
      barbell("0030"),
      barbell("0047"),
      bodyweight("0251"),
    ];
    const sessions = [
      session(day(1), [
        { exercise_id: "0030", reps: 1, weight: 100, weight_unit: "kg" },
        { exercise_id: "0047", reps: 1, weight: 91, weight_unit: "kg" },
      ]),
      session(day(2), [{ exercise_id: "0251", reps: 1, weight: 20, weight_unit: "kg" }], { bodyweight: 80, bodyweightUnit: "kg" }),
    ];
    const rows = computeBalance({
      sessions,
      exercises,
      template: TEMPLATES.poliquin,
      bodyweightKg: 80,
      gender: "male",
    });
    const byId = Object.fromEntries(rows.map((row) => [row.roleId, row]));

    expect(rows).toHaveLength(TEMPLATES.poliquin.roles.length);
    expect(byId.narrowBench.status).toBe(BALANCE_STATUSES.BALANCED);
    expect(byId.narrowBench.actualPct).toBe(100);
    expect(byId.inclineBench.actualPct).toBeCloseTo(91, 5);
    expect(byId.inclineBench.status).toBe(BALANCE_STATUSES.BALANCED);
    // Dips: 80 kg bodyweight + 20 kg load = 100 kg, against an anchor of 100 kg: 100 % vs 117 %.
    expect(byId.dips.actualPct).toBeCloseTo(100, 5);
    expect(byId.dips.status).toBe(BALANCE_STATUSES.WEAK);
    expect(byId.barbellCurl.status).toBe(BALANCE_STATUSES.NO_DATA);
    expect(byId.barbellCurl.actualPct).toBeNull();
    expect(byId.barbellCurl.configuredExerciseId).toBe("0031");
    expect(byId.barbellCurl.mappedExerciseId).toBeNull();
  });

  it("marks a row as needing an anchor when the anchor has no reading", () => {
    const rows = computeBalance({
      sessions: [session(day(1), [{ exercise_id: "0047", reps: 1, weight: 90, weight_unit: "kg" }])],
      exercises: [barbell("0047")],
      template: TEMPLATES.poliquin,
      bodyweightKg: 80,
    });
    const incline = rows.find((row) => row.roleId === "inclineBench");
    expect(incline?.needsAnchor).toBe(true);
    expect(incline?.actualPct).toBeNull();
    expect(incline?.status).toBe(BALANCE_STATUSES.NO_DATA);
  });

  it("evaluates the ATG template with rep-count and bodyweight-ratio rows", () => {
    const exercises = [barbell("0085"), bodyweight("3193"), bodyweight("0652")];
    const sessions = [
      session(day(1), [
        { exercise_id: "0085", reps: 12, weight: 60, weight_unit: "kg" },
        { exercise_id: "3193", reps: 1, weight: 0 },
        { exercise_id: "0652", reps: 5, weight: 0 },
      ], { bodyweight: 80, bodyweightUnit: "kg" }),
    ];
    const rows = computeBalance({ sessions, exercises, template: TEMPLATES.atg, bodyweightKg: 80, gender: "male" });
    const byId = Object.fromEntries(rows.map((row) => [row.roleId, row]));

    // 60 kg for 12 reps, read as a load at 12 reps, is 60 kg = 75 % of 80 kg bodyweight.
    expect(byId.romanianDeadlift.actualPct).toBeCloseTo(75, 5);
    expect(byId.romanianDeadlift.status).toBe(BALANCE_STATUSES.WEAK);
    expect(byId.nordicCurl.status).toBe(BALANCE_STATUSES.BALANCED);
    expect(byId.nordicCurl.actualPct).toBe(100);
    // 5 of 10 pull-ups is 50 %, which is below the 100 % classification target.
    expect(byId.pullups.actualPct).toBe(50);
    expect(byId.pullups.status).toBe(BALANCE_STATUSES.WEAK);
    expect(byId.atgDips.status).toBe(BALANCE_STATUSES.NO_DATA);
  });

  it("flags bodyweight-ratio rows when bodyweight is unknown", () => {
    const rows = computeBalance({
      sessions: [session(day(1), [{ exercise_id: "0085", reps: 12, weight: 60, weight_unit: "kg" }])],
      exercises: [barbell("0085")],
      template: TEMPLATES.atg,
      bodyweightKg: 0,
    });
    const rdl = rows.find((row) => row.roleId === "romanianDeadlift");
    expect(rdl?.needsBodyweight).toBe(true);
    expect(rdl?.actualPct).toBeNull();
    expect(rdl?.status).toBe(BALANCE_STATUSES.NO_DATA);
  });

  it("handles a template with an unknown role and no sessions", () => {
    const rows = computeBalance({
      sessions: null,
      exercises: null,
      template: TEMPLATES.thibaudeauPowerlifting,
      bodyweightKg: 80,
      gender: "female",
    });
    expect(rows.every((row) => row.status === BALANCE_STATUSES.NO_DATA)).toBe(true);
    expect(rows.every((row) => row.needsBodyweight === false)).toBe(true);
  });
});

describe("structuralBalance fallback branches", () => {
  it("covers unit fallbacks, zero weights and target-rep readings", () => {
    const exercises = [barbell("bench"), bodyweight("dip")];
    const rows = session(day(1), [
      { exercise_id: "bench", reps: 1, weight: 0, weight_unit: undefined },
      { exercise_id: "bench", reps: 1, weight: "20" },
    ]);
    expect(resolveCurrent([rows], exercises, ["bench"], 80)?.estKg).toBe(20);

    const stamped = session(
      day(1),
      [{ exercise_id: "dip", reps: 1, weight: 0, weightUnit: undefined }],
      { bodyweight: 90 },
    );
    expect(resolveCurrent([stamped], exercises, ["dip"], 80)?.estKg).toBe(90);

    const twoSets = session(day(1), [
      { exercise_id: "bench", reps: 10, weight: 100, weight_unit: "kg" },
      { exercise_id: "bench", reps: 8, weight: 90, weight_unit: "kg" },
    ]);
    expect(resolveCurrent([twoSets], exercises, ["bench"], 80, 12)?.repsKg).toBeGreaterThan(0);

    const bodyweightReps = session(
      day(1),
      [
        { exercise_id: "dip", reps: 5, weight: 0, weight_unit: "kg" },
        { exercise_id: "dip", reps: 5, weight: 0, weight_unit: "kg" },
      ],
      { bodyweight: 90 },
    );
    expect(resolveCurrent([bodyweightReps], exercises, ["dip"], 80, 12)?.repsKg).toBeGreaterThan(0);
  });

  it("keeps the best rep count and handles a missing sets list", () => {
    const sessions = [
      session(day(1), [{ exercise_id: "pull", reps: 10 }]),
      session(day(2), [{ exercise_id: "pull", reps: 5 }]),
    ];
    expect(resolveCurrentReps(sessions, ["pull"])?.r).toBe(10);
    expect(resolveCurrentReps([session(day(1), undefined as never)], ["pull"])).toBeNull();
  });

  it("covers ratio fallbacks and template roles with no reps or exercise ids", () => {
    const current = { estKg: 90, repsKg: 60, w: 0, r: 5, d: null, exId: "x" };
    expect(ratioFor(role({}), { ...current, estKg: undefined }, {
      anchorCurrent: { estKg: 100, w: 0, r: 1, d: null, exId: "a" },
      bodyweightKg: 80,
    })).toBe(0);
    expect(ratioFor(role({ evaluationMode: EVALUATION_MODES.BODYWEIGHT_RATIO }), current, {
      bodyweightKg: 80,
    })).toBe(112.5);

    const noRepsTemplate = {
      id: "custom",
      name: "Custom",
      roles: [role({ evaluationMode: EVALUATION_MODES.BODYWEIGHT_RATIO, exerciseIds: ["bench"] })],
    } as never;
    const rows = computeBalance({
      sessions: [session(day(1), [{ exercise_id: "bench", reps: 1, weight: 50, weight_unit: "kg" }])],
      exercises: [barbell("bench")],
      template: noRepsTemplate,
      bodyweightKg: 80,
    });
    expect(rows[0].current?.estKg).toBe(50);
    expect(rows[0].actualPct).toBeCloseTo(62.5, 5);

    const emptyIdsTemplate = {
      id: "empty",
      name: "Empty",
      roles: [role({ exerciseIds: [] })],
    } as never;
    const emptyRows = computeBalance({
      sessions: null,
      exercises: null,
      template: emptyIdsTemplate,
      bodyweightKg: 80,
    });
    expect(emptyRows[0].configuredExerciseId).toBeNull();
    expect(emptyRows[0].status).toBe(BALANCE_STATUSES.NO_DATA);
  });
});
