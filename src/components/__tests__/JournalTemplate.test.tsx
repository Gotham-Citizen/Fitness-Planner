import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { JournalTemplate } from "../templates";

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

describe("JournalTemplate", () => {
it("renders the hidden page title when one is given", () => {
    render(<JournalTemplate pageTitle="Journal" journal={<p>journal body</p>} />);
    expect(screen.getByRole("heading", { name: "Journal" })).toHaveClass("visually-hidden");
    expect(screen.getByText("journal body")).toBeInTheDocument();
    expect(document.querySelector(".app-body")).toBeInTheDocument();
  });

it("omits the heading when no page title is given", () => {
    render(<JournalTemplate journal={<p>journal body</p>} cards={<p>cards</p>} banner={<p>banner</p>} />);
    expect(screen.queryByRole("heading")).toBeNull();
    expect(screen.getByText("cards")).toBeInTheDocument();
    expect(screen.getByText("banner")).toBeInTheDocument();
  });
  });
