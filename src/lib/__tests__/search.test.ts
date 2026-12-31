import { afterEach, describe, expect, it } from "vitest";

import { approximateScore, levenshtein, normalizeForSearch } from "../search";

afterEach(() => {
  localStorage.removeItem("batch1-null");
});

describe("search", () => {
  it("normalizes accents, case and punctuation", () => {
    expect(normalizeForSearch("  Pressión  ")).toBe("pression");
    expect(normalizeForSearch("Bench-Press!")).toBe("bench press");
    expect(normalizeForSearch(null)).toBe("");
  });

  it("computes the Levenshtein distance", () => {
    expect(levenshtein("bench", "bench")).toBe(0);
    expect(levenshtein("", "abc")).toBe(3);
    expect(levenshtein("abc", "")).toBe(3);
    expect(levenshtein("kitten", "sitting")).toBe(3);
  });

  it("scores exact, prefix, typo and subsequence matches", () => {
    expect(approximateScore("press", "press")).toBe(1);
    expect(approximateScore("bench", "bench press")).toBe(1);
    expect(approximateScore("bnch", "bench press")).toBeGreaterThan(0.5);
    expect(approximateScore("sqt", "squat")).toBe(0.55);
    expect(approximateScore("xyz", "bench press")).toBeNull();
    expect(approximateScore("", "bench")).toBeNull();
  });

  it("requires every query token to match", () => {
    expect(approximateScore("bench press", "bench press")).toBe(1);
    expect(approximateScore("bench fly", "bench press")).toBeNull();
  });
});

describe("search and storage branches", () => {
it("approximateScore scores a prefix token and every distance tier", () => {
    const prefixed = approximateScore("squ bar", "barbell squat");
    expect(prefixed).toBeGreaterThan(0);
    expect(approximateScore("abcde", "abxde")).toBeGreaterThan(0);
    expect(approximateScore("abcdefgh", "abcdefgx")).toBeGreaterThan(0);
    expect(approximateScore("abcdefghi", "abcdefghx")).toBeGreaterThan(0);
  });
  });
