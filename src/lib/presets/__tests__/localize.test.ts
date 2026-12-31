import { describe, expect, it } from "vitest";

import { localizedText } from "../localize";

describe("presets", () => {
it("resolves localized text with the language fallback chain", () => {
    expect(localizedText({ en: "English", zh: "中文", es: "Español" }, "es")).toBe("Español");
    expect(localizedText({ en: "English", zh: "中文" }, "zh")).toBe("中文");
    expect(localizedText({ en: "English" }, "fr")).toBe("English");
    expect(localizedText({ zh: "中文" }, "fr")).toBe("中文");
    expect(localizedText({ es: "Español" }, "es")).toBe("Español");
    expect(localizedText({ es: "Español" }, "en")).toBe("");
    expect(localizedText({}, "en")).toBe("");
    expect(localizedText(null, "en")).toBe("");
    expect(localizedText(undefined, null)).toBe("");
    expect(localizedText({ en: "English" }, null)).toBe("English");
  });

it("localizes preset text through the fallback chain", () => {
    expect(localizedText({ en: "English", zh: "中文", es: "Español" }, "es")).toBe("Español");
    expect(localizedText({ en: "English", zh: "中文" }, "es")).toBe("English");
    expect(localizedText({ zh: "中文" }, "en")).toBe("中文");
    expect(localizedText({ en: "English" }, null)).toBe("English");
    expect(localizedText({ en: "English" }, "zh-CN")).toBe("English");
    expect(localizedText({}, "en")).toBe("");
    expect(localizedText(null, "en")).toBe("");
    expect(localizedText(undefined, undefined)).toBe("");
  });
  });
