import { afterEach, describe, expect, it, vi } from "vitest";

import { buildFinishReaction, buildInactiveReaction, buildQuitReaction, buildRankUpReaction, INACTIVITY_DAYS, MEME_MODES, normalizeMemeMode } from "../memes";







describe("memes part 1", () => {
  describe("memes default mode branches", () => {
it("treats an omitted or null mode as off for rank, quit and inactive builders", () => {
    expect(buildRankUpReaction()).toBeNull();
    expect(buildRankUpReaction(null)).toBeNull();
    expect(buildQuitReaction()).toBeNull();
    expect(buildQuitReaction(null)).toBeNull();

    const inactive = buildInactiveReaction();
    expect(inactive).not.toBeNull();
    if (!inactive) throw new Error("expected inactive nudge");
    expect(inactive.media).toBeNull();
    expect(inactive.captionKey).toBe("meme.inactiveFormal");
    expect(buildInactiveReaction(null)?.captionKey).toBe("meme.inactiveFormal");
  });
  });
});

describe("memes part 2", () => {
  afterEach(() => {
  vi.restoreAllMocks();
});

  describe("memes branch95", () => {
  it("handles undefined/null mode inputs for all builders", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.1);
    expect(buildFinishReaction(undefined)).toBeNull();
    expect(buildFinishReaction(null)).toBeNull();
    expect(buildRankUpReaction(undefined, undefined, undefined)).toBeNull();
    expect(buildRankUpReaction(null, null, null)).toBeNull();
    expect(buildQuitReaction(undefined)).toBeNull();
    expect(buildQuitReaction(null)).toBeNull();

    const off = buildInactiveReaction(undefined);
    expect(off?.media).toBeNull();
    const offNull = buildInactiveReaction(null);
    expect(offNull?.captionKey).toBe("meme.inactiveFormal");
  });

  it("covers both-species and random branches with explicit modes", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.99);
    const both = buildFinishReaction("both");
    expect(["cats", "dogs"]).toContain(both?.species);

    const rank = buildRankUpReaction("dog", "A", "B");
    expect(rank?.mood).toBe("sideEye");
    expect(rank?.captionParams).toEqual({ from: "A", to: "B" });

    const quit = buildQuitReaction("both");
    expect(["sad", "sideEye"]).toContain(quit?.mood);

    const inactive = buildInactiveReaction("dog");
    expect(inactive && "mood" in inactive ? inactive.mood : null).toBe("annoyed");
  });
});
});

describe("memes part 3", () => {
  describe("memes null-mode builders", () => {
  it("accepts a null mode in finish reactions", () => {
    expect(buildFinishReaction(null)).toBeNull();
    expect(buildFinishReaction(undefined)).toBeNull();
    expect(buildInactiveReaction(" ")).not.toBeNull();
  });
});
});

describe("memes part 4", () => {
  describe("memes", () => {
  it("exposes modes and re-exports normalization", () => {
    expect(MEME_MODES).toEqual(["off", "cat", "dog", "both"]);
    expect(INACTIVITY_DAYS).toBe(5);
    expect(normalizeMemeMode("cat")).toBe("cat");
    expect(normalizeMemeMode("unknown")).toBe("off");
  });

  it("returns no reaction for finish/rank/quit when mode is off", () => {
    expect(buildFinishReaction("off")).toBeNull();
    expect(buildFinishReaction()).toBeNull();
    expect(buildRankUpReaction("off")).toBeNull();
    expect(buildQuitReaction("off")).toBeNull();
  });

  it("builds finish reactions for cat, dog and both", () => {
    const cat = buildFinishReaction("cat");
    expect(cat?.species).toBe("cats");
    expect(cat?.mood).toBe("celebrate");
    expect(cat?.titleKey).toBe("meme.finishTitle");
    expect(cat?.media).toContain("memes/");
    expect(cat?.captionParams).toEqual({});
    expect(buildFinishReaction("dog")?.species).toBe("dogs");
    expect(["cats", "dogs"]).toContain(buildFinishReaction("both")?.species);
    expect(cat?.id).not.toBe(buildFinishReaction("cat")?.id);
  });

  it("builds rank-up reactions with a mood chosen at random", () => {
    const spy = vi.spyOn(Math, "random").mockReturnValue(0.1);
    const shocked = buildRankUpReaction("cat", "Iron", "Bronze");
    expect(shocked?.mood).toBe("shock");
    expect(shocked?.captionParams).toEqual({ from: "Iron", to: "Bronze" });
    expect(shocked?.titleKey).toBe("meme.rankUpTitle");

    spy.mockReturnValue(0.9);
    const calm = buildRankUpReaction("cat", "Iron", "Bronze");
    expect(calm?.mood).toBe("sideEye");
    expect(calm?.captionKey).toBe("meme.notBad");
    spy.mockRestore();
  });

  it("builds quit reactions", () => {
    const spy = vi.spyOn(Math, "random").mockReturnValue(0.1);
    expect(buildQuitReaction("dog")?.mood).toBe("sad");
    spy.mockReturnValue(0.9);
    expect(buildQuitReaction("dog")?.mood).toBe("sideEye");
    spy.mockRestore();
  });

  it("builds inactive reactions, including a text-only nudge when off", () => {
    const off = buildInactiveReaction("off");
    expect(off?.media).toBeNull();
    expect(off?.captionKey).toBe("meme.inactiveFormal");

    const spy = vi.spyOn(Math, "random").mockReturnValue(0.1);
    const sad = buildInactiveReaction("cat");
    expect(sad && "mood" in sad ? sad.mood : null).toBe("sad");
    spy.mockReturnValue(0.9);
    const annoyed = buildInactiveReaction("cat");
    expect(annoyed && "mood" in annoyed ? annoyed.mood : null).toBe("annoyed");
    spy.mockRestore();
  });
});
});
