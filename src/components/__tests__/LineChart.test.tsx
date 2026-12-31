import { fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { LineChart } from "../atoms/LineChart/LineChart";

import "../../utils/i18n";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.innerHTML = "";
});

describe("atoms", () => {
it("renders the line chart with points, goal and hover", () => {
    const { container, rerender } = render(<LineChart points={[]} />);
    expect(container.querySelector(".empty.small")).toBeInTheDocument();
    const points = [
      { t: Date.UTC(2026, 0, 1), y: 10 },
      { t: Date.UTC(2026, 0, 10), y: 20, note: "note" },
      { t: Date.UTC(2026, 1, 1), y: 15 },
    ];
    rerender(<LineChart points={points} goal={18} unit="kg" animate />);
    expect(container.querySelector("polyline")).toBeInTheDocument();
    const chart = container.querySelector(".chart-i") as HTMLElement;
    fireEvent.mouseMove(chart, { clientX: 50 });
    expect(container.querySelector(".ctip")).toBeInTheDocument();
    fireEvent.mouseLeave(chart);
    expect(container.querySelector(".ctip")).toBeNull();
    rerender(<LineChart points={[points[0]]} invert axes={false} />);
    expect(container.querySelector("circle")).toBeInTheDocument();
  });
  });
