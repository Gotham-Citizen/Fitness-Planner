import { afterEach, describe, expect, it, vi } from "vitest";

import { applyCssStyle } from "../cssStyle";

describe("applyCssStyle", () => {
  it("writes custom properties, unitless values and pixel values", () => {
    const el = document.createElement("div");
    applyCssStyle(el, {
      color: "red",
      opacity: 0.5,
      width: 12,
      marginTop: 4,
      "--gap": 8,
    });
    expect(el.style.getPropertyValue("color")).toBe("red");
    expect(el.style.getPropertyValue("opacity")).toBe("0.5");
    expect(el.style.getPropertyValue("width")).toBe("12px");
    expect(el.style.getPropertyValue("margin-top")).toBe("4px");
    expect(el.style.getPropertyValue("--gap")).toBe("8");
  });

  it("removes stale properties and ignores empty input", () => {
    const el = document.createElement("div");
    applyCssStyle(el, { color: "red", width: 10, "--gap": 4 });
    applyCssStyle(el, { color: "blue" });
    expect(el.style.getPropertyValue("color")).toBe("blue");
    expect(el.style.getPropertyValue("width")).toBe("");
    expect(el.style.getPropertyValue("--gap")).toBe("");
    applyCssStyle(null, { color: "red" });
    applyCssStyle(el, null);
    expect(el.style.getPropertyValue("color")).toBe("");
  });
});

describe("utils coverage edges", () => {
afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = "";
  });

it("skips null style values", () => {
    const el = document.createElement("div");
    applyCssStyle(el, { color: "red", marginTop: null as unknown as number });
    expect(el.style.getPropertyValue("color")).toBe("red");
    applyCssStyle(el, { color: "blue" });
    expect(el.style.getPropertyValue("color")).toBe("blue");
    applyCssStyle(null, { color: "red" });
  });
  });
