import { afterEach, describe, expect, it, vi } from "vitest";

import { decodeFriendCode, decodeFriendCodeFromImage, loadQrDecoder,parseFriendCode } from "../friendInvite";

vi.mock("jsqr", () => ({ default: vi.fn(() => ({ data: "fp-xyz" })) }));

describe("friendInvite (part 1)", () => {
const originalCreateObjectURL = URL.createObjectURL;

const originalRevokeObjectURL = URL.revokeObjectURL;

const stubObjectUrl = () => {
  const revoke = vi.fn();
  Object.defineProperty(URL, "createObjectURL", {
    value: vi.fn(() => "blob:test"),
    configurable: true,
    writable: true,
  });
  Object.defineProperty(URL, "revokeObjectURL", {
    value: revoke,
    configurable: true,
    writable: true,
  });
  return revoke;
};

const stubImage = (width: number, height: number, fail = false) => {
  class FakeImage {
    naturalWidth = width;
    naturalHeight = height;
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    // eslint-disable-next-line no-restricted-syntax
    constructor() {
      let current = "";
      Object.defineProperty(this, "src", {
        get: () => current,
        set: (value: string) => {
          current = value;
          queueMicrotask(() => {
            if (fail) this.onerror?.();
            else this.onload?.();
          });
        },
        configurable: true,
      });
    }
  }
  vi.stubGlobal("Image", FakeImage);
};

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
  Object.defineProperty(URL, "createObjectURL", {
    value: originalCreateObjectURL,
    configurable: true,
    writable: true,
  });
  Object.defineProperty(URL, "revokeObjectURL", {
    value: originalRevokeObjectURL,
    configurable: true,
    writable: true,
  });
});

describe("friendInvite parsing and image decoding branches", () => {
it("returns a code found directly in query-string style text", () => {
    expect(parseFriendCode("friendCode=fp-direct")).toBe("fp-direct");
  });

it("rejects images with missing dimensions", async () => {
    stubObjectUrl();
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({} as never);
    stubImage(0, 100);
    await expect(decodeFriendCodeFromImage(new Blob(["x"]))).rejects.toThrow("Image has no dimensions");
    stubImage(100, 0);
    await expect(decodeFriendCodeFromImage(new Blob(["x"]))).rejects.toThrow("Image has no dimensions");
  });

it("rejects a missing canvas context", async () => {
    stubObjectUrl();
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    stubImage(100, 100);
    await expect(decodeFriendCodeFromImage(new Blob(["x"]))).rejects.toThrow("Canvas context unavailable");
  });

it("decodes a picked image, downscales it and revokes the object URL", async () => {
    const revoke = stubObjectUrl();
    const drawImage = vi.fn();
    const getImageData = vi.fn(() => ({ data: new Uint8ClampedArray(4), width: 1, height: 1 }));
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ drawImage, getImageData } as never);
    stubImage(2000, 1000);
    await expect(decodeFriendCodeFromImage(new Blob(["x"]))).resolves.toEqual({
      detected: true,
      code: "fp-xyz",
    });
    expect(drawImage).toHaveBeenCalled();
    expect(revoke).toHaveBeenCalledWith("blob:test");
  });

it("rejects an image that fails to load", async () => {
    stubObjectUrl();
    stubImage(100, 100, true);
    await expect(decodeFriendCodeFromImage(new Blob(["x"]))).rejects.toThrow("Image could not be decoded");
  });
  });
});

describe("friendInvite (part 2)", () => {
describe("utils", () => {
it("parses friend codes from many payloads", () => {
    expect(parseFriendCode("fp-abc123")).toBe("fp-abc123");
    expect(parseFriendCode("FP-ABC123")).toBe("fp-abc123");
    expect(parseFriendCode("  fp-abc  ")).toBe("fp-abc");
    expect(parseFriendCode("")).toBeNull();
    expect(parseFriendCode(null)).toBeNull();
    expect(parseFriendCode("not-a-code")).toBeNull();
    expect(parseFriendCode("https://example.com/?friendCode=fp-abc")).toBe("fp-abc");
    expect(parseFriendCode("https://example.com/#/add?code=fp-xyz")).toBe("fp-xyz");
    expect(parseFriendCode("https://example.com/#fp-hash")).toBeNull();
    expect(parseFriendCode("https://example.com/?friend_code=fp-under")).toBe("fp-under");
    expect(parseFriendCode("https%3A%2F%2Fexample.com%2F%3Fcode%3Dfp-enc")).toBe("fp-enc");
    expect(parseFriendCode("%E0%A4%A")).toBeNull();
  });

it("decodes QR frames", () => {
    const imageData = { data: new Uint8ClampedArray(4), width: 1, height: 1 } as ImageData;
    expect(decodeFriendCode(imageData, () => null)).toEqual({ detected: false, code: null });
    expect(decodeFriendCode(imageData, () => ({ data: "fp-abc" }))).toEqual({ detected: true, code: "fp-abc" });
    expect(decodeFriendCode(imageData, () => ({ data: "hello" }))).toEqual({ detected: true, code: null });
  });

it("loads the QR decoder and handles missing images", async () => {
    const decoder = await loadQrDecoder();
    expect(typeof decoder).toBe("function");
    expect(await decodeFriendCodeFromImage(null)).toEqual({ detected: false, code: null });
  });
  });
});
