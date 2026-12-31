import { advance, ARROW_KEYS, restState, SIZES, toItem } from "../atoms/JellyRadio/jellyRadioModel";

describe("toItem", () => {
  it("normalizes a plain value", () => {
    expect(toItem("a", 2)).toEqual({
      value: "a",
      label: "a",
      icon: null,
      disabled: false,
      index: 2,
    });
  });

  it("normalizes an object option", () => {
    expect(toItem({ value: 1, label: "One", icon: "x", disabled: true }, 0)).toEqual({
      value: 1,
      label: "One",
      icon: "x",
      disabled: true,
      index: 0,
    });
  });

  it("falls back to the value as the label", () => {
    expect(toItem({ value: 7 }, 1).label).toBe("7");
    expect(toItem({ value: 7 }, 1).icon).toBeNull();
    expect(toItem({ value: 7 }, 1).disabled).toBe(false);
  });
});

describe("restState", () => {
  it("starts at rest", () => {
    const state = restState();
    expect(state.sx).toBe(1);
    expect(state.target_sy).toBe(1);
    expect(state.v_x).toBe(0);
  });
});

describe("constants", () => {
  it("keeps the size table and keyboard keys", () => {
    expect(SIZES.md).toEqual([36, 13, 16]);
    expect(ARROW_KEYS).toContain("ArrowLeft");
    expect(ARROW_KEYS).toContain("Home");
  });
});

describe("advance", () => {
  it("does nothing before the axis start time", () => {
    const state = restState();
    state.start_x = 100;

    expect(advance(state, "x", 1 / 60, 50)).toBe(false);
    expect(state.x).toBe(0);
  });

  it("reports an axis already on its target as settled", () => {
    const state = restState();
    expect(advance(state, "sy", 1 / 60, 0)).toBe(false);
    expect(state.sy).toBe(1);
  });

  it("springs toward the target and settles exactly on it", () => {
    const state = restState();
    state.target_x = 40;
    state.k_x = 240;
    state.c_x = 24;

    let moving = true;
    let frames = 0;
    while (moving && frames < 600) {
      moving = advance(state, "x", 1 / 60, 0);
      frames += 1;
    }

    expect(moving).toBe(false);
    expect(frames).toBeLessThan(600);
    expect(state.x).toBe(40);
    expect(state.v_x).toBe(0);
  });

  it("stays stable on a long frame step", () => {
    const state = restState();
    state.target_sx = 1.08;
    state.k_sx = 300;
    state.c_sx = 26;

    advance(state, "sx", 0.5, 0);

    expect(Number.isFinite(state.sx)).toBe(true);
    expect(state.sx).toBeGreaterThan(1);
    expect(state.sx).toBeLessThan(1.2);
  });
});
