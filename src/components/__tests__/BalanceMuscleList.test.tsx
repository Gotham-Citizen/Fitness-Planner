import { createRef } from "react";

import { fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { BalanceMuscleList, type BalanceMuscleListProps } from "../organisms/MuscleBalanceView/BalanceMuscleList";

import "../../utils/i18n";

describe("BalanceMuscleList (part 1)", () => {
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

describe("BalanceMuscleList", () => {
const formatters = {
    barPercentFor: vi.fn(() => 50),
    badgeFor: vi.fn(() => "L2"),
    detailFor: vi.fn(() => "detail"),
  };

const baseProps = {
    mode: "volume" as const,
    side: "front" as const,
    visibleSlugs: ["chest"],
    otherSideCount: 0,
    recoveryStall: null,
    selected: null,
    onToggle: vi.fn(),
    formatters,
    strengthTrained: {},
    listRef: createRef<HTMLUListElement>(),
  };

it("renders rows, selection and toggles", () => {
    const onToggle = vi.fn();
    const { container } = render(
      <BalanceMuscleList {...baseProps} selected="chest" onToggle={onToggle} />,
    );
    const row = container.querySelector(".recovery-row") as HTMLElement;
    expect(row).toHaveClass("is-volume", "is-selected");
    const button = row.querySelector(".recovery-row-button") as HTMLButtonElement;
    expect(button).toHaveAttribute("aria-pressed", "true");
    expect(button.getAttribute("aria-label")).toContain("Deselect");
    expect(row.querySelector(".recovery-badge")).toHaveTextContent("L2");
    expect(row.querySelector(".recovery-sub")).toHaveTextContent("detail");
    expect(row.querySelector(".recovery-bar")).toHaveAttribute("aria-valuenow", "50");
    fireEvent.click(button);
    expect(onToggle).toHaveBeenCalledWith("chest");
  });

it("renders mode classes and strength untrained state", () => {
    const { container, rerender } = render(
      <BalanceMuscleList {...baseProps} mode="recovery" />,
    );
    expect(container.querySelector(".recovery-row")).toHaveClass("is-recovering");
    rerender(<BalanceMuscleList {...baseProps} mode="fatigue" />);
    expect(container.querySelector(".recovery-row")).toHaveClass("is-fatigued");
    rerender(<BalanceMuscleList {...baseProps} mode="ready" />);
    expect(container.querySelector(".recovery-row")).toHaveClass("is-ready");
    rerender(
      <BalanceMuscleList
        {...baseProps}
        mode="strength"
        strengthTrained={{ chest: false }}
      />,
    );
    expect(container.querySelector(".recovery-row")).toHaveClass("is-untrained");
  });

it("renders every empty-state message", () => {
    const empty = (props: Partial<BalanceMuscleListProps>) => {
      const { container, unmount } = render(
        <BalanceMuscleList {...baseProps} {...props} visibleSlugs={[]} />,
      );
      const text = container.querySelector(".balance-hint")?.textContent ?? "";
      unmount();
      return text;
    };
    expect(empty({ mode: "ready", otherSideCount: 2 })).toContain("2 ready on Back");
    expect(empty({ mode: "ready", otherSideCount: 0 })).toContain("Nothing ready right now");
    expect(empty({ mode: "recovery", otherSideCount: 2 })).toContain("2 recovering on Back");
    expect(
      empty({ mode: "recovery", otherSideCount: 0, recoveryStall: { count: 2, eta: "~8h" } }),
    ).toContain("~8h");
    expect(empty({ mode: "recovery", otherSideCount: 0 })).toContain(
      "Nothing recovering right now",
    );
    expect(empty({ mode: "fatigue", otherSideCount: 2 })).toContain("2 fatigued on Back");
    expect(empty({ mode: "fatigue", otherSideCount: 0 })).toContain("fully recovered");
    expect(empty({ mode: "volume", otherSideCount: 0 })).toContain("Nothing here right now");
  });
  });
});

describe("BalanceMuscleList (part 2)", () => {
describe("BalanceMuscleList branch edges", () => {
  it("shows empty copy when muscles exist on the other side", () => {
    const baseProps = {
      side: "front" as const,
      visibleSlugs: [] as string[],
      otherSideCount: 2,
      recoveryStall: null,
      selected: null,
      onToggle: vi.fn(),
      formatters: {
        barPercentFor: vi.fn(() => 0),
        badgeFor: vi.fn(() => ""),
        detailFor: vi.fn(() => ""),
      },
      strengthTrained: {},
      listRef: createRef<HTMLUListElement>(),
    };
    for (const mode of ["ready", "recovery", "fatigue"] as const) {
      const { container, unmount } = render(<BalanceMuscleList {...baseProps} side="back" mode={mode} />);
      expect(container.querySelector(".balance-empty")).not.toBeNull();
      unmount();
    }
  });
});
});
