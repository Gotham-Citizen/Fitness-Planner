import { describe, expect, it, vi } from "vitest";

import { storedLanguage } from "../i18n";

const fakeI18n = vi.hoisted(() => {
  const instance: Record<string, unknown> = {};
  instance.use = vi.fn(() => instance);
  instance.init = vi.fn(() => instance);
  instance.on = undefined;
  return instance;
});

vi.mock("i18next", () => ({ default: fakeI18n }));
vi.mock("react-i18next", () => ({ initReactI18next: { type: "3rdParty", init: vi.fn() } }));

describe("i18n instance without an event hook", () => {
  it("initializes when i18n.on is not a function", () => {
    expect(fakeI18n.on).toBeUndefined();
    expect(typeof storedLanguage()).toBe("string");
  });
});
