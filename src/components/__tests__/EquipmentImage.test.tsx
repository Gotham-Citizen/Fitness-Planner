import { fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { EquipmentImage } from "../atoms";

import "../../utils/i18n";

beforeEach(() => {
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.documentElement.removeAttribute("data-theme");
  document.body.innerHTML = "";
});

describe("atoms", () => {
it("hides equipment images after an error", () => {
    const { container } = render(<EquipmentImage equipment="ez barbell" />);
    expect(container.querySelector("img")?.getAttribute("src")).toContain("ez-barbell.png");
    fireEvent.error(container.querySelector("img") as HTMLImageElement);
    expect(container.querySelector("img")).toBeNull();
    const { container: body } = render(<EquipmentImage equipment="body weight" />);
    expect(body.querySelector("img")?.getAttribute("src")).toContain("bodyweight.png");
  });
  });

describe("batch 1 atom fallbacks", () => {
it("EquipmentImage builds a slug for a missing equipment name", () => {
    const { container } = render(<EquipmentImage />);
    expect(container.querySelector("img")).toBeInTheDocument();
  });
  });
