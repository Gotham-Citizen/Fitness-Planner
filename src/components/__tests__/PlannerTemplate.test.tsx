import { render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PlannerTemplate } from "../templates";

import "../../utils/i18n";

beforeEach(() => {
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.documentElement.removeAttribute("data-theme");
});

describe("batch 1 screen and session fallbacks", () => {
it("PlannerTemplate renders without a page title or sidebar", () => {
    const { container } = render(<PlannerTemplate main={<p>Body</p>} />);
    expect(container.querySelector("h1")).toBeNull();
    expect(container.querySelector(".app-body")).not.toHaveClass("has-panel");
  });
  });
