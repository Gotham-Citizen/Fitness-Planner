import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { ThrowParticles, ThrowSplat } from "../organisms/ThrowHitOverlay/ThrowParticles";

import { buildBurstSpec, DRIP_MS } from "../../utils/index";

const specFor = (item: string, index = 0) =>
  buildBurstSpec({ item, index, count: 1, width: 400, height: 800 });

describe("ThrowParticles", () => {
  it("renders rose petals and cabbage leaves with leaf-specific sizing", () => {
    const rose = specFor("rose");
    const { container, rerender } = render(<ThrowParticles spec={rose} delay={120} />);
    const petals = container.querySelectorAll(".throw-particle");
    expect(petals.length).toBe(rose.petals?.length);
    expect(petals.length).toBeGreaterThan(0);
    expect(container.querySelector(".throw-particle-leaf")).toBeNull();
    const first = petals[0] as HTMLElement;
    expect(first.style.width).toBe(`${rose.petals?.[0].size}px`);
    expect(first.style.height).toBe(`${(rose.petals?.[0]?.size ?? 0) * 1.3}px`);
    expect(first.style.animationDelay).toBe("120ms");
    expect(first.style.getPropertyValue("--rot")).toBe(`${rose.petals?.[0].rotation}deg`);

    const cabbage = specFor("cabbage");
    rerender(<ThrowParticles spec={cabbage} delay={0} />);
    const leaves = container.querySelectorAll(".throw-particle-leaf");
    expect(leaves.length).toBe(cabbage.petals?.length);
    const leaf = leaves[0] as HTMLElement;
    expect(leaf.style.height).toBe(`${cabbage.petals?.[0].size}px`);
    expect(leaf.style.borderRadius).toBe("70% 0 70% 0");
  });

  it("renders an empty particle list when petals are missing", () => {
    const spec = { ...specFor("rose"), petals: null };
    const { container } = render(<ThrowParticles spec={spec} delay={0} />);
    expect(container.querySelector(".throw-particles")).not.toBeNull();
    expect(container.querySelectorAll(".throw-particle").length).toBe(0);
  });
});

describe("ThrowSplat", () => {
  it("renders an egg splat with drips and yolk", () => {
    const spec = specFor("egg");
    const egg = spec.egg!;
    const { container } = render(<ThrowSplat spec={spec} delay={50} />);
    const splat = container.querySelector(".throw-splat") as HTMLElement;
    expect(splat).not.toBeNull();
    expect(splat.getAttribute("aria-hidden")).toBe("true");
    expect(splat.style.left).toBe(`${spec.x}px`);
    expect(splat.style.top).toBe(`${spec.y}px`);
    expect(splat.style.animationDelay).toBe("50ms");
    expect(splat.style.getPropertyValue("--rot")).toBe(`${spec.rotation}deg`);

    const svg = container.querySelector("svg.throw-egg-white");
    expect(svg?.getAttribute("width")).toBe(`${egg.radius * 3}`);
    expect(svg?.querySelector("path")?.getAttribute("d")).toBe(egg.path);

    const drips = container.querySelectorAll(".throw-drip-egg");
    expect(drips.length).toBe(egg.drips.length);
    const drip = drips[0] as HTMLElement;
    expect(drip.style.width).toBe(`${egg.drips[0].width}px`);
    expect(drip.style.height).toBe(`${egg.drips[0].length}px`);
    expect(drip.style.animationDelay).toBe(`${50 + egg.drips[0].delay}ms`);
    expect(drip.style.animationDuration).toBe(`${egg.drips[0].duration}ms`);

    const yolk = container.querySelector(".throw-yolk") as HTMLElement;
    expect(yolk.style.width).toBe(`${egg.yolk.size}px`);
    expect(yolk.style.getPropertyValue("--yolk-fall")).toBe(`${egg.yolk.fall}px`);
    expect(container.querySelector(".throw-yolk-highlight")).not.toBeNull();
  });

  it("renders a tomato splat with blobs, stem and drip duration fallback", () => {
    const spec = specFor("tomato");
    const tomato = spec.tomato!;
    const { container, rerender } = render(<ThrowSplat spec={spec} delay={0} />);
    expect(container.querySelectorAll(".throw-tomato-blob").length).toBe(tomato.blobs.length);
    const blob = container.querySelector(".throw-tomato-blob") as HTMLElement;
    expect(blob.style.width).toBe(`${tomato.blobs[0].width}px`);
    expect(blob.style.height).toBe(`${tomato.blobs[0].height}px`);
    expect(blob.style.backgroundColor).toBeTruthy();

    const drip = container.querySelector(".throw-drip-tomato") as HTMLElement;
    expect(drip.style.height).toBe(`${tomato.drip.height}px`);
    expect(drip.style.animationDuration).toBe(`${DRIP_MS}ms`);

    const stem = container.querySelector("svg.throw-tomato-stem") as HTMLElement;
    expect(stem.getAttribute("width")).toBe(`${tomato.stem.size}`);
    expect(stem.style.getPropertyValue("--stem-rot")).toBe(`${tomato.stem.rotate}deg`);
    expect(stem.querySelector("path")?.getAttribute("d")).toBe(tomato.stem.path);
    expect(stem.querySelector("circle")).not.toBeNull();

    // A missing drip duration falls back to DRIP_MS.
    const fallback = { ...spec, tomato: { ...tomato, drip: { ...tomato.drip, duration: 0 } } };
    rerender(<ThrowSplat spec={fallback} delay={0} />);
    const fallbackDrip = container.querySelector(".throw-drip-tomato") as HTMLElement;
    expect(fallbackDrip.style.animationDuration).toBe(`${DRIP_MS}ms`);
  });

  it("renders nothing for other kinds or missing splat data", () => {
    const rose = specFor("rose");
    const { container, rerender } = render(<ThrowSplat spec={rose} delay={0} />);
    expect(container.firstChild).toBeNull();

    const eggSpec = specFor("egg");
    rerender(<ThrowSplat spec={{ ...eggSpec, egg: null }} delay={0} />);
    expect(container.firstChild).toBeNull();

    const tomatoSpec = specFor("tomato");
    rerender(<ThrowSplat spec={{ ...tomatoSpec, tomato: null }} delay={0} />);
    expect(container.firstChild).toBeNull();
  });
});
