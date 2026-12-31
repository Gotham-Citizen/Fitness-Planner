import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { WorkoutsTemplate } from "../templates";

import "../../utils/i18n";

beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })));
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("WorkoutsTemplate", () => {
it("adds the panel class and renders the sidebar when one is given", () => {
    render(
      <WorkoutsTemplate
        pageTitle="Workouts"
        main={<p>main body</p>}
        sidebar={<aside>recovery</aside>}
      />,
    );
    expect(screen.getByRole("heading", { name: "Workouts" })).toHaveClass("visually-hidden");
    expect(document.querySelector(".app-body.has-panel")).toBeInTheDocument();
    expect(screen.getByText("recovery")).toBeInTheDocument();
    expect(screen.getByText("main body")).toBeInTheDocument();
  });

it("omits the panel class, sidebar and heading when absent", () => {
    render(<WorkoutsTemplate main={<p>main body</p>} />);
    const body = document.querySelector(".app-body");
    expect(body).toBeInTheDocument();
    expect(body).not.toHaveClass("has-panel");
    expect(screen.queryByRole("heading")).toBeNull();
    expect(screen.queryByRole("complementary")).toBeNull();
  });
  });
