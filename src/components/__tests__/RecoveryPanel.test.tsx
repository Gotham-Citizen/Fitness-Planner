import { fireEvent, render } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { RecoveryPanel } from "../organisms/RecoveryPanel/RecoveryPanel";

import "../../utils/i18n";

describe("RecoveryPanel (part 1)", () => {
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

const stubMatchMedia = ({ small = false }: { small?: boolean } = {}) => {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => {
      if (query.includes("max-width: 900px")) return mediaQuery(small);
      if (query.includes("max-width")) return mediaQuery(false);
      return mediaQuery(true);
    }),
  );
};

beforeEach(() => {
  stubMatchMedia();
  vi.stubGlobal("ResizeObserver", class {
    observe = vi.fn();
    disconnect = vi.fn();
    unobserve = vi.fn();
  });
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("RecoveryPanel", () => {
const rows = [
    {
      key: "back|lats",
      name: "lats",
      label: "Lats",
      category: "back",
      categoryLabel: "Back",
      percent: 20,
      state: "recovered",
      lastTrainedAt: "2026-12-19T10:00:00.000Z",
      setCount: 4,
    },
    {
      key: "chest|pectorals",
      name: "pectorals",
      label: "Pectorals",
      category: "chest",
      categoryLabel: "Chest",
      percent: 80,
      state: "fatigued",
      lastTrainedAt: null,
      setCount: 2,
    },
  ];

it("opens the panel, sorts rows, shows states and handles pointer and key selection", async () => {
    const user = userEvent.setup();
    const onSelectMuscle = vi.fn();
    const { container } = render(
      <RecoveryPanel recovery={rows as never} onSelectMuscle={onSelectMuscle} />,
    );
    expect(container.querySelector(".panel-fab--recovery")).toBeInTheDocument();
    fireEvent.click(container.querySelector(".panel-fab--recovery") as HTMLElement);
    const panel = document.querySelector(".recovery-panel") as HTMLElement;
    expect(panel).toHaveClass("is-drawer-open");
    expect(panel.querySelector(".panel-subtitle")).toHaveTextContent(/1 of 2/);
    const listRows = panel.querySelectorAll<HTMLElement>(".recovery-row");
    expect(listRows).toHaveLength(2);
    expect(listRows[0]).toHaveClass("is-recovered");
    expect(listRows[0]).toHaveTextContent(/20%/);
    expect(listRows[1]).toHaveClass("is-fatigued");
    expect(listRows[1]).toHaveTextContent(/Fatigued/);
    expect(listRows[0].querySelector(".recovery-badge")).toHaveTextContent(/Recovered/);
    expect(listRows[0].querySelector(".recovery-sub")).toHaveTextContent(/trained/);
    expect(document.querySelector(".panel-backdrop")).toBeInTheDocument();

    const firstButton = listRows[0].querySelector(".recovery-row-button") as HTMLElement;
    const secondButton = listRows[1].querySelector(".recovery-row-button") as HTMLElement;
    expect(firstButton.tagName).toBe("BUTTON");
    expect(firstButton).toHaveAttribute("type", "button");
    await user.click(firstButton);
    expect(onSelectMuscle).toHaveBeenCalledWith("back", "lats");
    secondButton.focus();
    await user.keyboard("{Enter}");
    expect(onSelectMuscle).toHaveBeenCalledWith("chest", "pectorals");
    await user.keyboard(" ");
    expect(onSelectMuscle).toHaveBeenCalledTimes(3);
    await user.keyboard("x");
    expect(onSelectMuscle).toHaveBeenCalledTimes(3);

    fireEvent.click(panel.querySelector(".panel-drawer-close") as HTMLElement);
    expect(container.querySelector(".panel-fab--recovery")).toBeInTheDocument();
    fireEvent.click(container.querySelector(".panel-fab--recovery") as HTMLElement);
    fireEvent.click(document.querySelector(".panel-backdrop") as HTMLElement);
    expect(document.querySelector(".panel-fab--recovery")).toBeInTheDocument();
  });

it("renders loading and empty states and the non-clickable rows", () => {
    const { container, rerender } = render(
      <RecoveryPanel recovery={[]} loading onSelectMuscle={vi.fn()} />,
    );
    fireEvent.click(container.querySelector(".panel-fab--recovery") as HTMLElement);
    expect(document.querySelector(".recovery-panel .loading")).toBeInTheDocument();
    expect(document.querySelector(".panel-subtitle")).toHaveTextContent(/Loading/);

    rerender(<RecoveryPanel recovery={[]} onSelectMuscle={vi.fn()} />);
    expect(document.querySelector(".recovery-panel .workouts-empty")).toBeInTheDocument();

    rerender(<RecoveryPanel recovery={rows as never} onSelectMuscle={undefined as never} />);
    const row = document.querySelector(".recovery-row") as HTMLElement;
    expect(row).not.toHaveAttribute("role");
    expect(row).not.toHaveAttribute("tabindex");
    expect(row.querySelector("button")).toBeNull();
  });

it("opens as a mobile drawer, closes on Escape, backdrop and right swipe", () => {
    stubMatchMedia({ small: true });
    const onSelectMuscle = vi.fn();
    const { container } = render(
      <RecoveryPanel recovery={rows as never} onSelectMuscle={onSelectMuscle} />,
    );
    fireEvent.click(container.querySelector(".panel-fab--recovery") as HTMLElement);
    let panel = document.querySelector(".recovery-panel") as HTMLElement;
    expect(panel).toHaveAttribute("role", "dialog");
    expect(panel).toHaveAttribute("aria-modal", "true");
    expect(panel).toHaveClass("is-drawer");

    fireEvent.click(panel.querySelector(".recovery-row-button") as HTMLElement);
    expect(onSelectMuscle).toHaveBeenCalledTimes(1);
    expect(container.querySelector(".panel-fab--recovery")).toBeInTheDocument();

    fireEvent.click(container.querySelector(".panel-fab--recovery") as HTMLElement);
    panel = document.querySelector(".recovery-panel") as HTMLElement;
    fireEvent.touchStart(panel, { touches: [{ clientX: 10, clientY: 10 }] });
    fireEvent.touchEnd(panel, { changedTouches: [{ clientX: 100, clientY: 10 }] });
    expect(container.querySelector(".panel-fab--recovery")).toBeInTheDocument();

    fireEvent.click(container.querySelector(".panel-fab--recovery") as HTMLElement);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(container.querySelector(".panel-fab--recovery")).toBeInTheDocument();

    fireEvent.click(container.querySelector(".panel-fab--recovery") as HTMLElement);
    fireEvent.click(document.querySelector(".panel-backdrop") as HTMLElement);
    panel = document.querySelector(".recovery-panel") as HTMLElement;
    expect(panel).toHaveAttribute("aria-hidden", "true");
  });
  });
});

describe("RecoveryPanel (part 2)", () => {
const mediaQuery = () => ({
  matches: false,
  media: "",
  onchange: null,
  addListener: vi.fn(),
  removeListener: vi.fn(),
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
  dispatchEvent: vi.fn(() => false),
});

beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(mediaQuery));
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("RecoveryPanel branch edges", () => {
  it("sorts equal percentages by label, shows recovering and handles missing data", () => {
    const rows = [
      {
        key: "a",
        name: "chest",
        label: "Beta",
        category: "chest",
        categoryLabel: "Chest",
        percent: 50,
        state: "recovering",
        lastTrainedAt: null,
        setCount: 1,
      },
      {
        key: "b",
        name: "lats",
        label: "Alpha",
        category: "back",
        categoryLabel: "Back",
        percent: 50,
        state: "recovered",
        lastTrainedAt: null,
        setCount: 1,
      },
    ];
    const { container, unmount } = render(
      <RecoveryPanel recovery={rows as never} onSelectMuscle={vi.fn()} />,
    );
    fireEvent.click(container.querySelector(".panel-fab--recovery") as HTMLElement);
    expect(document.querySelector(".recovery-badge.is-recovering")).not.toBeNull();
    expect(document.querySelectorAll(".recovery-row")[0]?.textContent).toContain("Lats");
    unmount();

    render(<RecoveryPanel onSelectMuscle={vi.fn()} />);
    expect(document.querySelector(".recovery-panel")).not.toBeNull();
  });
});
});
