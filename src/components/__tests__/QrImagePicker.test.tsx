import { fireEvent, render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { QrImagePicker } from "../molecules";

import "../../utils/i18n";

const utilsMocks = vi.hoisted(() => ({
  decode: vi.fn(),
}));

const qrMocks = vi.hoisted(() => ({
  toDataURL: vi.fn(),
}));

vi.mock("../../utils/index", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../utils/index")>();
  return {
    ...actual,
    decodeFriendCodeFromImage: (...args: unknown[]) => utilsMocks.decode(...args),
  };
});

vi.mock("qrcode", () => ({
  default: {
    toDataURL: (...args: unknown[]) => qrMocks.toDataURL(...args),
  },
}));

const mediaQuery = (matches: boolean) => ({
  matches,
  media: "",
  onchange: null,
  addListener: vi.fn(),
  removeListener: vi.fn(),
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
  dispatchEvent: vi.fn(() => false),
});

beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(() => mediaQuery(true)));
  vi.stubGlobal("ResizeObserver", class {
    observe = vi.fn();
    disconnect = vi.fn();
    unobserve = vi.fn();
  });
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  Reflect.deleteProperty(navigator, "clipboard");
});

describe("QrImagePicker", () => {
it("opens the file dialog and decodes a picked image", async () => {
    const inputClick = vi.spyOn(HTMLInputElement.prototype, "click").mockImplementation(() => {});
    const onDetect = vi.fn();
    const onCancel = vi.fn();
    utilsMocks.decode.mockResolvedValueOnce({ detected: true, code: "FRIEND1" });
    const { container } = render(<QrImagePicker onDetect={onDetect} onCancel={onCancel} />);
    expect(inputClick).toHaveBeenCalledTimes(1);

    const input = container.querySelector(".qr-image-input") as HTMLInputElement;
    fireEvent.change(input);
    expect(utilsMocks.decode).not.toHaveBeenCalled();

    const file = new File(["x"], "qr.png", { type: "image/png" });
    Object.defineProperty(input, "files", { value: [file], configurable: true });
    fireEvent.change(input);
    await waitFor(() => expect(onDetect).toHaveBeenCalledWith("FRIEND1"));
    expect(utilsMocks.decode).toHaveBeenCalledWith(file);
    expect(container.querySelector(".qr-image-error")).toBeNull();

    fireEvent.click(container.querySelectorAll(".qr-image-actions button")[0]);
    expect(inputClick).toHaveBeenCalledTimes(2);
    fireEvent.click(container.querySelectorAll(".qr-image-actions button")[1]);
    expect(onCancel).toHaveBeenCalled();
  });

it("shows invalid and read errors and clears them when reopening the picker", async () => {
    vi.spyOn(HTMLInputElement.prototype, "click").mockImplementation(() => {});
    const { container } = render(<QrImagePicker onDetect={vi.fn()} />);
    const input = container.querySelector(".qr-image-input") as HTMLInputElement;
    const file = new File(["x"], "qr.png", { type: "image/png" });
    Object.defineProperty(input, "files", { value: [file], configurable: true });

    utilsMocks.decode.mockResolvedValueOnce({ detected: false, code: null });
    fireEvent.change(input);
    await waitFor(() =>
      expect(container.querySelector(".qr-image-error")).toHaveTextContent(/QR/i),
    );

    utilsMocks.decode.mockRejectedValueOnce(new Error("bad image"));
    fireEvent.change(input);
    await waitFor(() =>
      expect(container.querySelector(".qr-image-error")).toBeInTheDocument(),
    );
    expect(container.querySelector(".qr-image-error")).not.toHaveTextContent(/QR/i);

    fireEvent.click(container.querySelectorAll(".qr-image-actions button")[0]);
    expect(container.querySelector(".qr-image-error")).toBeNull();
  });
  });
