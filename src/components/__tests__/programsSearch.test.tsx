import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach,describe, expect, it, vi } from "vitest";

import { GOAL_CHIPS, programHaystack } from "../organisms/ProgramsView/programsSearch";
import { ProgramsTabs } from "../organisms/ProgramsView/ProgramsTabs";

import "../../utils/i18n";

describe("programsSearch (part 1)", () => {
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("below-90 branch tests", () => {
it("ProgramsTabs renders a string goal chip", () => {
    const saved = GOAL_CHIPS.splice(0, GOAL_CHIPS.length, "custom-part" as never);
    try {
      render(
        <ProgramsTabs
          activeTab="goals"
          goalChip="custom-part"
          onTabChange={vi.fn()}
          onPickGoal={vi.fn()}
          onPickBodyPart={vi.fn()}
          lang="en"
        />,
      );
      expect(screen.getByRole("button", { name: "custom-part" })).toBeInTheDocument();
    } finally {
      GOAL_CHIPS.splice(0, GOAL_CHIPS.length, ...saved);
    }
  });
  });
});

describe("programsSearch (part 2)", () => {
beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: true })));
  vi.stubGlobal("ResizeObserver", class {
    observe = vi.fn();
    disconnect = vi.fn();
    unobserve = vi.fn();
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("programHaystack", () => {
const base = {
    id: "p1",
    goal: "build",
    equipment: "gym",
    name: { en: "Test Plan", zh: "测试计划", es: "Plan de prueba" },
    slots: [],
  };

it("builds a haystack when the preset has no focus targets", () => {
    const haystack = programHaystack(base as never, "en");
    expect(haystack).toContain("test plan");
    expect(haystack).toContain("plan de prueba");
  });

it("includes focus labels when the preset has focus targets", () => {
    const haystack = programHaystack({ ...base, focus: ["pectorals"] } as never, "en");
    expect(haystack).toContain("pectorals");
  });
  });
});
