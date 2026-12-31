import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { getForgottenCandidates, loadTab } from "../organisms/ExerciseLibrary/libraryModel";

import "../../utils/i18n";

describe("libraryModel (part 1)", () => {
const matchMediaMock = (matches = false) => vi.fn(() => ({
  matches,
  media: "",
  onchange: null,
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
  addListener: vi.fn(),
  removeListener: vi.fn(),
  dispatchEvent: vi.fn(() => false),
}));

beforeEach(() => {
  vi.stubGlobal("matchMedia", matchMediaMock());
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("libraryModel undefined parts", () => {
it("returns no forgotten candidates without a parts list", () => {
    expect(getForgottenCandidates(undefined, new Map(), Date.now())).toEqual([]);
    expect(getForgottenCandidates(null, new Map(), Date.now())).toEqual([]);
  });
  });
});

describe("libraryModel (part 2)", () => {
afterEach(() => {
  vi.restoreAllMocks();
});

describe("remaining library model gaps", () => {
it("loadTab falls back to parts when storage throws", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("blocked"); });
    expect(loadTab()).toBe("parts");
  });
  });
});
