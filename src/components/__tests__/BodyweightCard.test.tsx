import { act,fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { BodyweightCard } from "../organisms";

import "../../utils/i18n";

import type {  User } from "../../types/index";

const daysAgoIso = (days: number, hour = 12) => {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() - days, hour, 0, 0).toISOString();
};

const cardProps = {
  weighIns: [] as never[],
  loading: false,
};

const isoDaysAgo = (days: number) => new Date(Date.now() - days * 86400000).toISOString();

const hideObserver = () =>
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      observe = vi.fn();
      disconnect = vi.fn();
      unobserve = vi.fn();
    },
  );

describe("BodyweightCard part 1", () => {
  beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: true })));
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

  afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

  describe("BodyweightCard branches", () => {
it("uses the profile unit and shows a positive week change", () => {
    const { container } = render(
      <BodyweightCard
        user={{ id: "u1", bodyweightUnit: "lbs", targetWeight: 160 } as never}
        weighIns={[
          { id: "w1", loggedAt: daysAgoIso(14), weight: 150, unit: "lbs" },
          { id: "w2", loggedAt: daysAgoIso(1), weight: 152, unit: "lbs" },
        ] as never}
        loading={false}
        onDeleteWeighIn={vi.fn()}
      />,
    );
    expect(container.querySelector(".metric-current")).toHaveTextContent("lbs");
    expect(container.querySelector(".metric-delta")).toHaveTextContent(/^\(\+2 lbs/);
    expect(container.querySelector(".metric-card-actions")).toHaveTextContent("160");
  });

it("falls back to kg for a profile with no unit or target", async () => {
    const onSetGoal = vi.fn().mockResolvedValue(undefined);
    const { container } = render(
      <BodyweightCard user={{ id: "u2" } as never} {...cardProps} onSetGoal={onSetGoal} />,
    );
    fireEvent.click(container.querySelectorAll<HTMLButtonElement>(".metric-card-actions button")[0]);
    const form = container.querySelector(".bw-goal-form") as HTMLElement;
    fireEvent.change(form.querySelector('input[type="number"]') as HTMLInputElement, { target: { value: "70" } });
    fireEvent.click(form.querySelector("button") as HTMLElement);
    await waitFor(() => expect(onSetGoal).toHaveBeenCalledWith(70));
  });

it("keeps the goal unit, converts it, and reports goal failures", async () => {
    const onSetGoal = vi
      .fn()
      .mockRejectedValueOnce(new Error(""))
      .mockRejectedValueOnce(new Error("boom"));
    const { container } = render(
      <BodyweightCard
        user={{ id: "u3", bodyweightUnit: "kg", targetWeight: 75 } as never}
        {...cardProps}
        onSetGoal={onSetGoal}
      />,
    );
    const goalButton = () =>
      container.querySelectorAll<HTMLButtonElement>(".metric-card-actions button")[0];
    fireEvent.click(goalButton());
    const form = container.querySelector(".bw-goal-form") as HTMLElement;
    const select = form.querySelector("select") as HTMLSelectElement;
    // Same unit: the draft stays as it is.
    fireEvent.change(select, { target: { value: "kg" } });
    expect(select.value).toBe("kg");
    fireEvent.change(select, { target: { value: "lbs" } });
    expect(select.value).toBe("lbs");

    const input = form.querySelector('input[type="number"]') as HTMLInputElement;
    fireEvent.change(input, { target: { value: "" } });
    fireEvent.click(form.querySelector("button") as HTMLElement);
    await waitFor(() => expect(screen.getByRole("alert")).toBeInTheDocument());
    expect(screen.getByRole("alert")).toHaveTextContent("Failed to clear goal.");

    fireEvent.change(input, { target: { value: "70" } });
    fireEvent.click(form.querySelector("button") as HTMLElement);
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("boom"));
    expect(onSetGoal).toHaveBeenCalledTimes(2);
  });

it("logs a weigh-in with no date and reports log failures", async () => {
    const onLogWeighIn = vi.fn().mockResolvedValue(undefined);
    const { container } = render(
      <BodyweightCard user={{ id: "u4", bodyweightUnit: "kg" } as never} {...cardProps} onLogWeighIn={onLogWeighIn} />,
    );
    const actions = container.querySelectorAll<HTMLButtonElement>(".metric-card-actions button");
    fireEvent.click(actions[actions.length - 1]);
    const form = container.querySelector(".bw-form") as HTMLElement;
    fireEvent.change(form.querySelector('input[type="number"]') as HTMLInputElement, { target: { value: "70" } });
    const dateInput = form.querySelector('input[type="date"]') as HTMLInputElement;
    fireEvent.input(dateInput, { target: { value: "" } });
    expect(dateInput.value).toBe("");
    fireEvent.click(form.querySelector("button") as HTMLElement);
    await waitFor(() => expect(onLogWeighIn).toHaveBeenCalledTimes(1));
    expect(onLogWeighIn.mock.calls[0][0].loggedAt).toBeUndefined();
  });

it("reports log failures with and without a message", async () => {
    const onLogWeighIn = vi
      .fn()
      .mockRejectedValueOnce(new Error(""))
      .mockRejectedValueOnce(new Error("offline"));
    const { container } = render(
      <BodyweightCard user={{ id: "u5" } as never} {...cardProps} onLogWeighIn={onLogWeighIn} />,
    );
    const actions = container.querySelectorAll<HTMLButtonElement>(".metric-card-actions button");
    fireEvent.click(actions[actions.length - 1]);
    const form = container.querySelector(".bw-form") as HTMLElement;
    fireEvent.change(form.querySelector('input[type="number"]') as HTMLInputElement, { target: { value: "70" } });
    fireEvent.click(form.querySelector("button") as HTMLElement);
    await waitFor(() => expect(screen.getByRole("alert")).toBeInTheDocument());
    expect(screen.getByRole("alert")).toHaveTextContent("Failed to log weigh-in.");

    fireEvent.click(form.querySelector("button") as HTMLElement);
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("offline"));
    expect(onLogWeighIn).toHaveBeenCalledTimes(2);
  });

it("shows the saving label and stays awake-off without an intersection", () => {
    class FakeObserver {
      observe = () => {};
      unobserve = () => {};
      disconnect = () => {};
      takeRecords = () => [];
    }
    vi.stubGlobal("IntersectionObserver", FakeObserver);
    const { container } = render(
      <BodyweightCard user={{ id: "u6" } as never} {...cardProps} saving />,
    );
    expect(container.querySelector(".metric-card")).not.toHaveClass("is-awake");
    const actions = container.querySelectorAll<HTMLButtonElement>(".metric-card-actions button");
    fireEvent.click(actions[actions.length - 1]);
    expect(container.querySelector(".bw-form button")).toHaveTextContent(/saving/i);
    fireEvent.click(actions[0]);
    expect(container.querySelector(".bw-goal-form button")).toHaveTextContent(/saving/i);
  });

it("shows a hint when no weigh-in falls inside the range", () => {
    const { container } = render(
      <BodyweightCard
        user={{ id: "u7", bodyweightUnit: "kg" } as never}
        weighIns={[{ id: "old", loggedAt: daysAgoIso(400), weight: 70, unit: "kg" }] as never}
        loading={false}
      />,
    );
    expect(container.querySelector(".balance-hint")).toBeInTheDocument();
    expect(container.querySelector(".metric-delta")).toBeNull();
  });
  });
});

describe("BodyweightCard part 2", () => {
  beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: true })));
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

  afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

  describe("BodyweightCard", () => {
const recentIso = (daysAgo: number) => new Date(Date.now() - daysAgo * 86400000).toISOString();

const weighIns = [
    { id: "w1", loggedAt: recentIso(10), weight: 70, unit: "kg" },
    { id: "w2", loggedAt: recentIso(1), weight: 72, unit: "kg" },
  ];

it("shows loading and empty states", () => {
    const { rerender } = render(<BodyweightCard user={null} weighIns={[]} loading />);
    expect(document.querySelector(".metric-card .panel-subtitle")).toBeInTheDocument();
    rerender(<BodyweightCard user={null} weighIns={[]} loading={false} />);
    expect(document.querySelector(".metric-card .panel-subtitle")).toBeInTheDocument();
    expect(document.querySelector(".chart")).toBeNull();
  });

it("logs a weigh-in and validates input", async () => {
    const onLogWeighIn = vi.fn().mockResolvedValue(undefined);
    render(
      <BodyweightCard
        user={{ id: "u1", bodyweightUnit: "kg" } as never}
        weighIns={[]}
        loading={false}
        onLogWeighIn={onLogWeighIn}
      />,
    );
    const actionButtons = document.querySelectorAll<HTMLButtonElement>(".metric-card-actions button");
    fireEvent.click(actionButtons[actionButtons.length - 1]);
    const form = document.querySelector(".bw-form") as HTMLElement;
    expect(form).toBeInTheDocument();
    const weightInput = form.querySelector('input[type="number"]') as HTMLInputElement;
    const dateInput = form.querySelector('input[type="date"]') as HTMLInputElement;
    fireEvent.change(weightInput, { target: { value: "0" } });
    expect(form.querySelector("button")).toBeDisabled();
    fireEvent.change(weightInput, { target: { value: "2000" } });
    fireEvent.click(form.querySelector("button") as HTMLElement);
    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(onLogWeighIn).not.toHaveBeenCalled();
    fireEvent.change(weightInput, { target: { value: "70.5" } });
    fireEvent.change(dateInput, { target: { value: "2026-01-02" } });
    fireEvent.click(form.querySelector("button") as HTMLElement);
    await waitFor(() => expect(onLogWeighIn).toHaveBeenCalledWith(expect.objectContaining({
      weight: 70.5,
      unit: "kg",
    })));
    expect(document.querySelector(".bw-form")).toBeNull();
  });

it("sets, converts and clears the goal", async () => {
    const onSetGoal = vi.fn().mockResolvedValue(undefined);
    render(
      <BodyweightCard
        user={{ id: "u1", bodyweightUnit: "kg", targetWeight: 75 } as never}
        weighIns={[]}
        loading={false}
        onSetGoal={onSetGoal}
      />,
    );
    fireEvent.click(document.querySelectorAll<HTMLButtonElement>(".metric-card-actions button")[0]);
    const form = document.querySelector(".bw-goal-form") as HTMLElement;
    expect(form).toBeInTheDocument();
    const select = form.querySelector("select") as HTMLSelectElement;
    fireEvent.change(select, { target: { value: "lbs" } });
    expect(select.value).toBe("lbs");
    const input = form.querySelector('input[type="number"]') as HTMLInputElement;
    fireEvent.change(input, { target: { value: "165" } });
    fireEvent.click(form.querySelector("button") as HTMLElement);
    await waitFor(() => expect(onSetGoal).toHaveBeenCalledWith(expect.closeTo(74.84, 1)));
    expect(document.querySelector(".bw-goal-form")).toBeNull();

    fireEvent.click(document.querySelectorAll<HTMLButtonElement>(".metric-card-actions button")[0]);
    const form2 = document.querySelector(".bw-goal-form") as HTMLElement;
    const input2 = form2.querySelector('input[type="number"]') as HTMLInputElement;
    fireEvent.change(input2, { target: { value: "0" } });
    fireEvent.click(form2.querySelector("button") as HTMLElement);
    expect(screen.getByRole("alert")).toBeInTheDocument();
    fireEvent.change(input2, { target: { value: "" } });
    fireEvent.click(form2.querySelector("button") as HTMLElement);
    await waitFor(() => expect(onSetGoal).toHaveBeenLastCalledWith(null));
  });

it("shows the chart, changes range and opens the history modal", () => {
    render(
      <BodyweightCard
        user={{ id: "u1", bodyweightUnit: "kg" } as never}
        weighIns={weighIns as never}
        loading={false}
        onDeleteWeighIn={vi.fn()}
      />,
    );
    expect(document.querySelector(".chart")).toBeInTheDocument();
    const tabs = document.querySelectorAll<HTMLButtonElement>(".balance-tab");
    fireEvent.click(tabs[tabs.length - 1]);
    expect(document.querySelector(".chart, .balance-hint")).toBeInTheDocument();
    const actionButtons = document.querySelectorAll<HTMLButtonElement>(".metric-card-actions button");
    fireEvent.click(actionButtons[1]);
    expect(document.querySelector(".weigh-ins-modal")).toBeInTheDocument();
    expect(document.querySelector(".bw-history-weeks")).toBeInTheDocument();
  });
  });
});

describe("BodyweightCard part 3", () => {
  afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

  describe("BodyweightCard branches", () => {
it("uses lbs, waits for view, shows the out-of-range hint and switches goal units", () => {
    hideObserver();
    const onSetGoal = vi.fn().mockResolvedValue(undefined);
    const user = { id: "u1", bodyweightUnit: "lbs" } as User;
    const oldWeighIn = { id: "w1", loggedAt: isoDaysAgo(200), weight: 70, unit: "kg" };
    const { container } = render(
      <BodyweightCard user={user} weighIns={[oldWeighIn] as never} loading={false} onSetGoal={onSetGoal} />,
    );

    expect(container.querySelector(".metric-card")).not.toHaveClass("is-awake");
    expect(container.querySelector(".metric-current")?.textContent).toContain("lbs");
    expect(container.querySelector(".balance-hint")).toBeInTheDocument();
    expect(container.querySelector(".chart")).toBeNull();

    fireEvent.click(container.querySelectorAll<HTMLButtonElement>(".metric-card-actions button")[0]);
    const form = container.querySelector(".bw-goal-form") as HTMLElement;
    const select = form.querySelector("select") as HTMLSelectElement;
    expect(select.value).toBe("lbs");
    fireEvent.change(select, { target: { value: "lbs" } });
    expect(select.value).toBe("lbs");
    fireEvent.change(select, { target: { value: "kg" } });
    expect(select.value).toBe("kg");
    fireEvent.change(select, { target: { value: "lbs" } });
    expect(select.value).toBe("lbs");

    const input = form.querySelector('input[type="number"]') as HTMLInputElement;
    fireEvent.change(input, { target: { value: "70" } });
    fireEvent.click(form.querySelector("button") as HTMLButtonElement);
    expect(onSetGoal).toHaveBeenCalledWith(70);

    const goalOnly = render(
      <BodyweightCard user={{ id: "u2", targetWeight: 70 } as User} weighIns={[]} loading={false} />,
    );
    expect(goalOnly.container.querySelector(".metric-current")).toBeNull();
  });

it("handles log and goal failures, empty dates and missing profile units", async () => {
    hideObserver();
    const onLogWeighIn = vi
      .fn()
      .mockRejectedValueOnce(new Error("log boom"))
      .mockRejectedValueOnce({})
      .mockResolvedValueOnce(undefined);
    const onSetGoal = vi
      .fn()
      .mockRejectedValueOnce(new Error("clear boom"))
      .mockRejectedValueOnce({})
      .mockRejectedValueOnce(new Error("goal boom"))
      .mockRejectedValueOnce({})
      .mockResolvedValueOnce(undefined);
    const { container } = render(
      <BodyweightCard user={null} weighIns={[]} loading={false} onLogWeighIn={onLogWeighIn} onSetGoal={onSetGoal} />,
    );

    const actionButtons = container.querySelectorAll<HTMLButtonElement>(".metric-card-actions button");
    fireEvent.click(actionButtons[actionButtons.length - 1]);
    const logForm = container.querySelector(".bw-form") as HTMLElement;
    const weightInput = logForm.querySelector('input[type="number"]') as HTMLInputElement;
    fireEvent.change(weightInput, { target: { value: "70" } });
    fireEvent.click(logForm.querySelector("button") as HTMLButtonElement);
    await waitFor(() => expect(onLogWeighIn).toHaveBeenCalledTimes(1));
    fireEvent.click(logForm.querySelector("button") as HTMLButtonElement);
    await waitFor(() => expect(onLogWeighIn).toHaveBeenCalledTimes(2));

    const dateInput = logForm.querySelector('input[type="date"]') as HTMLInputElement;
    fireEvent.change(dateInput, { target: { value: "" } });
    fireEvent.click(logForm.querySelector("button") as HTMLButtonElement);
    await waitFor(() => expect(onLogWeighIn).toHaveBeenCalledTimes(3));
    expect(onLogWeighIn).toHaveBeenLastCalledWith({ weight: 70, unit: "kg", loggedAt: undefined });

    fireEvent.click(container.querySelectorAll<HTMLButtonElement>(".metric-card-actions button")[0]);
    const goalForm = container.querySelector(".bw-goal-form") as HTMLElement;
    const goalInput = goalForm.querySelector('input[type="number"]') as HTMLInputElement;
    expect(goalInput.value).toBe("");
    fireEvent.click(goalForm.querySelector("button") as HTMLButtonElement);
    await waitFor(() => expect(onSetGoal).toHaveBeenCalledTimes(1));
    fireEvent.click(goalForm.querySelector("button") as HTMLButtonElement);
    await waitFor(() => expect(onSetGoal).toHaveBeenCalledTimes(2));

    fireEvent.change(goalInput, { target: { value: "70" } });
    fireEvent.click(goalForm.querySelector("button") as HTMLButtonElement);
    await waitFor(() => expect(onSetGoal).toHaveBeenCalledTimes(3));
    fireEvent.click(goalForm.querySelector("button") as HTMLButtonElement);
    await waitFor(() => expect(onSetGoal).toHaveBeenCalledTimes(4));
    fireEvent.click(goalForm.querySelector("button") as HTMLButtonElement);
    await waitFor(() => expect(onSetGoal).toHaveBeenCalledTimes(5));
    expect(onSetGoal).toHaveBeenLastCalledWith(70);
  });

it("handles saving labels, a single neutral week and a negative weekly change", () => {
    hideObserver();
    const user = { id: "u1", bodyweightUnit: "kg" } as User;
    const first = render(
      <BodyweightCard
        user={user}
        weighIns={[{ id: "w1", loggedAt: isoDaysAgo(1), weight: 70, unit: "kg" }] as never}
        loading={false}
      />,
    );
    expect(first.container.querySelector(".metric-delta")).toBeNull();

    const { container, rerender } = render(
      <BodyweightCard
        user={user}
        weighIns={[
          { id: "w1", loggedAt: isoDaysAgo(10), weight: 72, unit: "kg" },
          { id: "w2", loggedAt: isoDaysAgo(1), weight: 70, unit: "kg" },
        ] as never}
        loading={false}
      />,
    );
    expect(container.querySelector(".metric-delta")?.textContent).toContain("(-");
    fireEvent.click(container.querySelectorAll<HTMLButtonElement>(".metric-card-actions button")[2]);
    rerender(
      <BodyweightCard
        user={user}
        weighIns={[
          { id: "w1", loggedAt: isoDaysAgo(10), weight: 72, unit: "kg" },
          { id: "w2", loggedAt: isoDaysAgo(1), weight: 70, unit: "kg" },
        ] as never}
        loading={false}
        saving
      />,
    );
    expect(container.querySelector(".bw-form button")).toBeDisabled();
    fireEvent.click(container.querySelectorAll<HTMLButtonElement>(".metric-card-actions button")[0]);
    expect(container.querySelector(".bw-goal-form button")).toBeDisabled();
    expect(screen.getAllByText(/Saving/i).length).toBeGreaterThan(0);
  });

it("deletes weigh-ins from the history sheet and closes it", async () => {
    hideObserver();
    vi.useFakeTimers();
    try {
      const onDeleteWeighIn = vi.fn()
        .mockRejectedValueOnce(new Error("delete failed"))
        .mockResolvedValueOnce(undefined);
      const weighIns = [
        { id: "w1", loggedAt: isoDaysAgo(1), weight: 70, unit: "kg" },
        { id: "w2", loggedAt: isoDaysAgo(2), weight: 71, unit: "kg" },
      ];
      const { container } = render(
        <BodyweightCard user={{ id: "u1" } as User} weighIns={weighIns as never} loading={false} onDeleteWeighIn={onDeleteWeighIn} />,
      );
      fireEvent.click(container.querySelectorAll<HTMLButtonElement>(".metric-card-actions button")[1]);
      const dialog = document.querySelector(".weigh-ins-modal") as HTMLElement;
      expect(dialog).toBeInTheDocument();

      const deleteButtons = dialog.querySelectorAll<HTMLButtonElement>(".bw-history-row button");
      fireEvent.pointerDown(deleteButtons[0], { pointerId: 1, button: 0 });
      await act(async () => { vi.advanceTimersByTime(1600); });
      expect(onDeleteWeighIn).toHaveBeenCalledWith("w1");

      fireEvent.pointerDown(deleteButtons[1], { pointerId: 2, button: 0 });
      await act(async () => { vi.advanceTimersByTime(1600); });
      expect(onDeleteWeighIn).toHaveBeenCalledWith("w2");

      fireEvent.click(dialog.querySelector(".modal-header button") as HTMLButtonElement);
      await act(async () => { vi.advanceTimersByTime(500); });
      expect(document.querySelector(".weigh-ins-modal")).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
  });
});
