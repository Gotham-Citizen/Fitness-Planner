import { fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ComparisonImage } from "../atoms";

import "../../utils/i18n";

describe("ComparisonImage (part 1)", () => {
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.innerHTML = "";
});

describe("atoms", () => {
it("cycles comparison image extensions until nothing is left", () => {
    const { container } = render(<ComparisonImage slug="toilet" />);
    const first = container.querySelector("img");
    expect(first?.getAttribute("src")).toContain("toilet.png");
    fireEvent.error(first as HTMLImageElement);
    expect(container.querySelector("img")?.getAttribute("src")).toContain("toilet.jpg");
    for (let i = 0; i < 10; i += 1) {
      const img = container.querySelector("img");
      if (!img) break;
      fireEvent.error(img);
    }
    expect(container.querySelector("img")).toBeNull();
    const { container: none } = render(<ComparisonImage />);
    expect(none).toBeEmptyDOMElement();
  });
  });
});

describe("ComparisonImage (part 2)", () => {
describe("ComparisonImage", () => {
  it("renders nothing without slug and hides after all candidates fail", () => {
    const { container, rerender } = render(<ComparisonImage />);
    expect(container.firstChild).toBeNull();

    rerender(<ComparisonImage slug="plate" className="c" />);
    for (let i = 0; i < 5; i += 1) {
      const img = container.querySelector("img");
      expect(img).not.toBeNull();
      if (img) fireEvent.error(img);
    }
    expect(container.querySelector("img")).toBeNull();
  });

  it("resets the failure count when the slug changes", () => {
    const { container, rerender } = render(<ComparisonImage slug="a" />);
    const first = container.querySelector("img");
    if (first) fireEvent.error(first);
    expect(container.querySelector("img")?.getAttribute("src")).toContain("a.jpg");
    rerender(<ComparisonImage slug="b" />);
    expect(container.querySelector("img")?.getAttribute("src")).toContain("b.png");
  });
});
});
