import { act, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { TabSlide } from "../atoms";

import "../../utils/i18n";

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("leave-one-branch tests", () => {
it("TabSlide finishes the slide timer and drops the exiting layer", () => {
    vi.useFakeTimers();
    const { container, rerender } = render(
      <TabSlide activeKey="a" activeIndex={0}>
        <span>A</span>
      </TabSlide>,
    );
    rerender(
      <TabSlide activeKey="b" activeIndex={1}>
        <span>B</span>
      </TabSlide>,
    );
    expect(container.querySelectorAll(".tab-slide-layer")).toHaveLength(2);
    act(() => vi.advanceTimersByTime(340));
    expect(container.querySelectorAll(".tab-slide-layer")).toHaveLength(1);
    expect(container.querySelector(".is-idle")).toBeInTheDocument();
  });
  });
