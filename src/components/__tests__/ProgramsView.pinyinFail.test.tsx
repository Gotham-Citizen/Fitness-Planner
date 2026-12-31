import { fireEvent, render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ProgramsView } from "../organisms/ProgramsView/ProgramsView";

import i18n from "../../utils/i18n";

vi.mock("../organisms/ProgramsView/programsPinyin", () => Promise.reject(new Error("pinyin unavailable")));

beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(() => ({
    matches: false,
    media: "",
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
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

afterEach(async () => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  if (i18n.language !== "en") await i18n.changeLanguage("en");
});

describe("ProgramsView pinyin failure", () => {
  it("still searches by plain text when the pinyin module fails to load", async () => {
    const { container } = render(<ProgramsView exercises={null} questionnaire={null} authenticated />);
    const search = container.querySelector(".programs-search-bar input") as HTMLInputElement;
    fireEvent.change(search, { target: { value: "push" } });
    await waitFor(() => expect(container.querySelector(".programs-results")).toBeInTheDocument());
    await Promise.resolve();
  });
});
