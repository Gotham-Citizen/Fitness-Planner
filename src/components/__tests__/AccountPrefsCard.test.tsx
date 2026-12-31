import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AccountPrefsCard } from "../organisms/AccountView/AccountPrefsCard";
import type {  AccountEditor } from "../organisms/AccountView/accountTypes";

import "../../utils/i18n";

beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })));
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("AccountPrefsCard branches", () => {
const editor = (overrides: Partial<Record<string, unknown>> = {}) =>
    ({
      setPicker: vi.fn(),
      openPicker: vi.fn(),
      rowDisabled: false,
      currentGeneralUnit: "kg",
      savingField: null,
      generalUnitError: "",
      effortError: "",
      currentEffort: "rir",
      languageError: "",
      currentLanguageLabel: "English",
      themeLabel: "Sakura",
      timerSummary: "Beep",
      muscleBubbleError: "",
      memeModeError: "",
      currentMemeModeLabel: "Cats",
      planScheduleSummary: "Push",
      ...overrides,
    }) as unknown as AccountEditor;

it("shows saving and error messages and the off effort label", () => {
    render(
      <AccountPrefsCard
        user={{ id: "u1", showMuscleBubbles: 1 } as never}
        editor={editor({
          savingField: "language",
          currentEffort: "off",
          generalUnitError: "unit failed",
          effortError: "effort failed",
          languageError: "language failed",
          muscleBubbleError: "bubbles failed",
          memeModeError: "meme failed",
        })}
      />,
    );
    expect(screen.getByText("Saving…")).toBeInTheDocument();
    expect(screen.getByText("unit failed")).toBeInTheDocument();
    expect(screen.getByText("effort failed")).toBeInTheDocument();
    expect(screen.getByText("language failed")).toBeInTheDocument();
    expect(screen.getByText("bubbles failed")).toBeInTheDocument();
    expect(screen.getByText("meme failed")).toBeInTheDocument();
    const effortRow = screen.getByRole("button", { name: "Effort per set" });
    expect(effortRow).toHaveTextContent("Off");
  });

it("shows muscle bubbles on by default and follows the user setting", () => {
    const { rerender } = render(
      <AccountPrefsCard user={{ id: "u1" } as never} editor={editor()} />,
    );
    const row = () => screen.getByRole("button", { name: "Muscle part bubbles" });
    expect(row()).toHaveTextContent("On");

    rerender(
      <AccountPrefsCard user={{ id: "u1", showMuscleBubbles: 0 } as never} editor={editor()} />,
    );
    expect(row()).toHaveTextContent("Off");

    rerender(
      <AccountPrefsCard user={{ id: "u1", showMuscleBubbles: 1 } as never} editor={editor()} />,
    );
    expect(row()).toHaveTextContent("On");
  });
  });
