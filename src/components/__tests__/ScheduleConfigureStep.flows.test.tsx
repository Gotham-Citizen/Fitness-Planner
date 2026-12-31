import { fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ScheduleConfigureStep } from "../organisms/PlanScheduleView/ScheduleConfigureStep";

import { REST_DAY_VALUE } from "../../lib/schedule";
import "../../utils/i18n";

beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(() => ({
    matches: true,
    media: "",
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(() => false),
  })));
  vi.stubGlobal("ResizeObserver", class {
    observe = vi.fn();
    disconnect = vi.fn();
    unobserve = vi.fn();
  });
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("ScheduleConfigureStep flows", () => {
  it("changes a rotation entry from the routine selector", () => {
    const drafts = {
      saving: null,
      error: null,
      fixedDraft: {},
      rotationDraft: [
        { type: "workout", listId: "l1" },
        { type: "rest" },
      ],
      changeEntry: vi.fn(),
      addDay: vi.fn(),
      removeDay: vi.fn(),
      startWeekday: 0,
      pickStartWeekday: vi.fn(),
      setFixedDraft: vi.fn(),
    };
    const choices = {
      fixedOptions: () => [],
      rotationOptions: () => [
        { value: REST_DAY_VALUE, label: "Rest", icon: "rest" },
        { value: "l1", label: "Push", icon: "routine" },
      ],
      loopDayNote: () => null,
      weekStartDayNote: () => null,
    };
    const { container } = render(
      <ScheduleConfigureStep
        mode="rotation"
        locale="en"
        drafts={drafts as never}
        weekStartsOnDraft={0}
        choices={choices as never}
        onPickWeekStart={vi.fn()}
        onPickFixedDay={vi.fn()}
        onGoBack={vi.fn()}
        onGoNext={vi.fn()}
        dayPickerOpen={false}
        onOpenDayPicker={vi.fn()}
        onCloseDayPicker={vi.fn()}
      />,
    );
    fireEvent.click(container.querySelector(".routine-select-trigger") as HTMLElement);
    fireEvent.click(container.querySelector(".routine-select-item") as HTMLElement);
    expect(drafts.changeEntry).toHaveBeenCalledWith(0, REST_DAY_VALUE);
  });
});
