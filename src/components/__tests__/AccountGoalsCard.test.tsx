import { fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AccountGoalsCard } from "../organisms/AccountView/AccountGoalsCard";

import i18n from "../../utils/i18n";

const mediaQuery = (matches: boolean) => ({
  matches,
  media: "",
  onchange: null,
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
  addListener: vi.fn(),
  removeListener: vi.fn(),
  dispatchEvent: vi.fn(() => false),
});

beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(() => mediaQuery(true)));
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("AccountGoalsCard", () => {
it("shows the empty state and opens the questionnaire", () => {
    const onOpenQuestionnaire = vi.fn();
    const { container, rerender } = render(
      <AccountGoalsCard user={null} onOpenQuestionnaire={onOpenQuestionnaire} />,
    );
    expect(container.querySelector(".account-goals-empty")).toBeInTheDocument();
    expect(container.querySelectorAll(".account-row")).toHaveLength(0);
    fireEvent.click(container.querySelector(".account-goals-actions button") as HTMLElement);
    expect(onOpenQuestionnaire).toHaveBeenCalledTimes(1);

    rerender(<AccountGoalsCard user={{ id: "u1", questionnaire: null }} onOpenQuestionnaire={onOpenQuestionnaire} />);
    expect(container.querySelector(".account-goals-empty")).toBeInTheDocument();
  });

it("shows every answered field when the questionnaire is complete", () => {
    const { container } = render(
      <AccountGoalsCard
        user={{
          id: "u1",
          language: "en",
          questionnaire: {
            goal: "muscle",
            experience: "beginner",
            daysPerWeek: 4,
            equipment: "home",
            sessionMinutes: 45,
          },
          questionnaireUpdatedAt: "2026-01-15T10:00:00Z",
        }}
      />,
    );
    expect(container.querySelectorAll(".account-row")).toHaveLength(6);
    expect(container.textContent).not.toContain("—");
  });

it("uses fallbacks when optional answers and the updated date are missing", () => {
    const { container } = render(
      <AccountGoalsCard
        user={{
          id: "u1",
          questionnaire: { sessionMinutes: 0 },
          questionnaireUpdatedAt: null,
        }}
      />,
    );
    const rows = container.querySelectorAll(".account-row");
    expect(rows).toHaveLength(5);
    expect(container.textContent).toContain("—");
  });

it("falls back to the user language when i18n has no language", () => {
    const original = i18n.language;
    i18n.language = "";
    try {
      const { container } = render(
        <AccountGoalsCard
          user={{ id: "u1", language: "zh", questionnaire: { goal: "muscle" } }}
        />,
      );
      expect(container.querySelectorAll(".account-row")).toHaveLength(5);
    } finally {
      i18n.language = original;
    }
  });
  });
