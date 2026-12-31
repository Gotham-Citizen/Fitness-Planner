import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { WorkoutSessionView } from "../organisms";

import "../../utils/i18n";

const matchMediaMock = () => ({
  matches: true,
  media: "",
  onchange: null,
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
  addListener: vi.fn(),
  removeListener: vi.fn(),
  dispatchEvent: vi.fn(() => false),
});

beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(matchMediaMock));
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
});

describe("WorkoutSessionView", () => {
const baseProps = () => ({
    list: {
      id: "l1",
      name: "Push",
      exercises: [
        { id: "ex1", name: "Bench Press", category: "chest", target: "chest", equipment: "barbell", restSecs: 60, restEnabled: true, rirEnabled: true },
        { id: "ex2", name: "Row", category: "back", target: "back", equipment: "barbell", restSecs: 60, restEnabled: false },
      ],
    } as never,
    session: {
      id: "s1",
      sets: [{ id: "set1", exercise_id: "ex1", reps: 8, weight: 80, weight_unit: "kg", rir: 2 }],
    } as never,
    effortScale: "rir" as const,
    timerSound: "off" as const,
    timerVibrate: false,
    timerFlash: false,
    defaultWeightUnit: "kg" as const,
    invalidSetIds: [],
    onLogSet: vi.fn().mockResolvedValue({ id: "s1", sets: [] }),
    onUpdateSet: vi.fn().mockResolvedValue({ id: "s1", sets: [] }),
    onDeleteSet: vi.fn().mockResolvedValue({ id: "s1", sets: [] }),
    onFinish: vi.fn().mockResolvedValue(undefined),
    onBack: vi.fn(),
  });

it("duplicates the current set through the session view", async () => {
    const props = baseProps();
    const { container } = render(<WorkoutSessionView {...props} />);
    const buttons = container.querySelectorAll<HTMLButtonElement>(".add-set-row button");
    fireEvent.click(buttons[1]);
    await waitFor(() => expect(props.onLogSet).toHaveBeenCalled());
  });

it("renders the empty session and finishes it", () => {
    const props = baseProps();
    props.list = { id: "l1", name: "Push", exercises: [] } as never;
    props.session = { id: "s1", sets: [] } as never;
    const { container } = render(<WorkoutSessionView {...props} />);
    expect(container.querySelector(".workout-list-empty")).toBeInTheDocument();
    fireEvent.click(container.querySelector(".session-footer button") as HTMLElement);
    expect(props.onFinish).toHaveBeenCalledWith("s1", []);
  });

it("edits sets, switches movements, opens the RIR sheet and finishes", async () => {
    const props = baseProps();
    const { container } = render(<WorkoutSessionView {...props} />);
    expect(screen.getByRole("progressbar")).toBeInTheDocument();
    const reps = container.querySelector('input[aria-label*="Reps"]') as HTMLInputElement;
    fireEvent.change(reps, { target: { value: "9" } });
    fireEvent.blur(reps);
    expect(props.onUpdateSet).toHaveBeenCalledWith("s1", "set1", expect.objectContaining({ reps: 9 }));
    const weight = container.querySelector(".set-input-weight") as HTMLInputElement;
    fireEvent.change(weight, { target: { value: "85" } });
    fireEvent.blur(weight);
    expect(props.onUpdateSet).toHaveBeenCalledWith("s1", "set1", expect.objectContaining({ weight: 85 }));
    fireEvent.click(container.querySelector(".set-unit-button") as HTMLElement);
    expect(props.onUpdateSet).toHaveBeenCalledWith("s1", "set1", expect.objectContaining({ weightUnit: "lbs" }));

    fireEvent.click(container.querySelector(".rir-pill") as HTMLElement);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    fireEvent.click(document.querySelector('[aria-label^="RIR 3:"]') as HTMLElement);
    expect(props.onUpdateSet).toHaveBeenCalledWith("s1", "set1", expect.objectContaining({ rir: 3 }));
    expect(screen.queryByRole("dialog")).toBeNull();

    fireEvent.click(container.querySelector(".set-unit-button") as HTMLElement);
    fireEvent.click(container.querySelectorAll(".add-set-row button")[0] as HTMLElement);
    await waitFor(() => expect(props.onLogSet).toHaveBeenCalledWith("s1", "ex1", 2, null, null, "kg", null, "rir"));
    expect(container.querySelector(".add-set-button")).toBeInTheDocument();
    fireEvent.click(container.querySelector(".add-set-button") as HTMLElement);
    expect(container.querySelector(".session-view")).toBeInTheDocument();

    const segments = container.querySelectorAll(".session-progress-segment");
    fireEvent.click(segments[1]);
    expect(container.querySelector(".finish-session-button")).toBeInTheDocument();
    fireEvent.click(container.querySelector(".session-nav .session-nav-step") as HTMLElement);
    expect(container.querySelector(".session-title")).toBeInTheDocument();
    fireEvent.click(segments[1]);
    fireEvent.click(container.querySelector(".finish-session-button") as HTMLElement);
    expect(props.onFinish).toHaveBeenCalled();
    fireEvent.click(container.querySelector(".session-header button") as HTMLElement);
    expect(props.onBack).toHaveBeenCalled();
  });
  });
