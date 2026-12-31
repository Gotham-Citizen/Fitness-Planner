import { describe, expect, it, vi } from "vitest";

import { lazyLanguageBackend } from "../i18n";

vi.mock("../locales/zh/translation", () => {
  throw new Error("zh bundle broken");
});

describe("i18n lazy backend failure", () => {
  it("reports a failed chunk load to the callback", async () => {
    const error = await new Promise<unknown>((resolve) => {
      (lazyLanguageBackend.read as unknown as (
        lng: string,
        ns: string,
        cb: (err: unknown, data: unknown) => void,
      ) => void)("zh", "translation", (err, data) => {
        expect(data).toBeNull();
        resolve(err);
      });
    });
    expect(error).toBeInstanceOf(Error);
  });
});
