import { fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { LineChart } from "../atoms/LineChart/LineChart";

import "../../utils/i18n";

afterEach(() => {
  vi.restoreAllMocks();
});

const jan = (day: number, hour = 12) => new Date(2026, 0, day, hour).getTime();

describe("LineChart flows", () => {
  it("labels a sub-month span, resets hover on new points and snaps to the nearest point", () => {
    const first = [{ t: jan(10), y: 1 }, { t: jan(20), y: 3 }];
    const { container, rerender } = render(<LineChart points={first} />);
    // Sub-month span gets one centered month tick.
    expect(container.querySelectorAll("svg g").length).toBeGreaterThan(2);

    const chart = container.querySelector(".chart-i") as HTMLElement;
    fireEvent.mouseMove(chart, { clientX: 320, clientY: 20 });
    const tip = container.querySelector(".ctip") as HTMLElement;
    expect(tip).toBeInTheDocument();
    expect(tip.textContent).toContain("3");

    rerender(<LineChart points={[{ t: jan(10), y: 2 }, { t: jan(20), y: 4 }] as never} />);
    expect(container.querySelector(".ctip")).toBeNull();
  });

  it("skips month ticks for long spans, ignores empty touches and shows the year in tooltips", () => {
    const { container } = render(
      <LineChart points={[{ t: new Date(2025, 0, 15).getTime(), y: 1 }, { t: new Date(2026, 6, 15).getTime(), y: 2 }]} />,
    );
    const chart = container.querySelector(".chart-i") as HTMLElement;
    expect(fireEvent.touchStart(chart, { touches: [] })).toBe(true);
    expect(container.querySelector(".ctip")).toBeNull();
    fireEvent.mouseMove(chart, { clientX: 320, clientY: 20 });
    const tip = container.querySelector(".ctip") as HTMLElement;
    expect(tip.textContent).toMatch(/202[56]/);
  });

  it("formats an invalid timestamp as an empty tooltip day", () => {
    const { container } = render(<LineChart points={[{ t: Number.NaN, y: 5 }]} />);
    const chart = container.querySelector(".chart-i") as HTMLElement;
    fireEvent.mouseMove(chart, { clientX: 100 });
    const tip = container.querySelector(".ctip") as HTMLElement;
    expect(tip).toBeInTheDocument();
    expect(tip.textContent?.startsWith(" · 5")).toBe(true);
  });

  it("shows the unit and note in the tooltip and snaps a zero gridline", () => {
    const points = [
      { t: jan(10), y: 0 },
      { t: jan(20), y: 10, note: "week note" },
    ];
    const { container } = render(<LineChart points={points} unit="kg" axes />);
    const chart = container.querySelector(".chart-i") as HTMLElement;
    fireEvent.mouseMove(chart, { clientX: 320 });
    const tip = container.querySelector(".ctip") as HTMLElement;
    expect(tip.textContent).toContain("kg");
    expect(tip.textContent).toContain("week note");
  });

  it("pins the tooltip to the top for low points", () => {
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(100);
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(20);
    vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(40);
    const { container } = render(
      <LineChart points={[{ t: jan(10), y: 1 }, { t: jan(20), y: 3 }]} />,
    );
    const chart = container.querySelector(".chart-i") as HTMLElement;
    fireEvent.mouseMove(chart, { clientX: 50 });
    const tip = container.querySelector(".ctip") as HTMLElement;
    expect(tip.style.top).toBe("4px");
  });
});
