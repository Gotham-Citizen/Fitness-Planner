import { afterEach, describe, expect, it, vi } from "vitest";

import { blobPath, buildBurstSpec, place, rnd, stepMs } from "../throwBurst";

describe("throwBurst (part 1)", () => {
describe("throwBurst", () => {
  it("creates deterministic seeded values and blob paths", () => {
    expect(rnd(1, 2)).toBeGreaterThanOrEqual(0);
    expect(rnd(1, 2)).toBeLessThan(1);
    expect(rnd(1, 2)).toBe(rnd(1, 2));
    const path = blobPath(30, 4, 5);
    expect(path.startsWith("M")).toBe(true);
    expect(path.endsWith("Z")).toBe(true);
    expect(path).toContain("C");
  });

  it("scales the stagger step with the item count", () => {
    expect(stepMs(1)).toBe(1600);
    expect(stepMs(3)).toBe(1600);
    expect(stepMs(4)).toBe(1200);
    expect(stepMs(6)).toBe(1200);
    expect(stepMs(7)).toBe(900);
  });

  it("places bursts inside the stage", () => {
    const pos = place(3, 4, 400, 800);
    expect(pos.x).toBeGreaterThanOrEqual(40);
    expect(pos.x).toBeLessThanOrEqual(360);
    expect(pos.y).toBeGreaterThanOrEqual(96);
    expect(pos.y).toBeLessThanOrEqual(704);
    expect(pos.fromLeft).toBe(false);
    expect(place(2, 4, 400, 800).fromLeft).toBe(true);
  });

  it("builds specs for each throw kind", () => {
    const rose = buildBurstSpec({ item: "rose", index: 0, count: 2, width: 500, height: 800 });
    expect(rose.kind).toBe("rose");
    expect(rose.petals?.length).toBeGreaterThan(0);
    expect(rose.egg).toBeNull();
    expect(rose.s).toBeLessThanOrEqual(240);

    const cabbage = buildBurstSpec({ item: "cabbage", index: 1, count: 8, width: 200, height: 400 });
    expect(cabbage.kind).toBe("cabbage");
    expect(cabbage.petals?.length).toBe(10);

    const egg = buildBurstSpec({ item: "egg", index: 2, count: 1, width: 400, height: 800 });
    expect(egg.kind).toBe("egg");
    expect(egg.egg?.path).toContain("M");
    expect(egg.egg?.drips.length).toBeGreaterThan(0);
    expect(egg.tomato).toBeNull();

    const tomato = buildBurstSpec({ item: "tomato", index: 3, count: 1, width: 400, height: 800 });
    expect(tomato.kind).toBe("tomato");
    expect(tomato.tomato?.blobs.length).toBe(5);
    expect(tomato.petals).toBeNull();

    const unknown = buildBurstSpec({ item: "unknown", index: 4, width: 300, height: 300 });
    expect(unknown.kind).toBe("egg");
  });
});
});

describe("throwBurst (part 2)", () => {
describe("utils coverage edges", () => {
afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = "";
  });

it("builds burst specs for all petal counts", () => {
    expect(buildBurstSpec({ item: "cabbage", index: 1, count: 1, width: 200, height: 200 }).petals).toHaveLength(14);
    expect(buildBurstSpec({ item: "cabbage", index: 1, count: 7, width: 200, height: 200 }).petals).toHaveLength(10);
    expect(buildBurstSpec({ item: "rose", index: 1, count: 1, width: 200, height: 200 }).petals).toHaveLength(16);
    expect(buildBurstSpec({ item: "rose", index: 1, count: 7, width: 200, height: 200 }).petals).toHaveLength(12);
  });
  });
});
