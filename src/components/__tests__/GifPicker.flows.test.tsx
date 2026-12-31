import { fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { GifPicker } from "../molecules/GifPicker/GifPicker";

import "../../utils/i18n";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("GifPicker flows", () => {
  it("hides the chip preview when the URL image fails to load", () => {
    const { container } = render(
      <GifPicker url="https://x.test/a.gif" file={null} onUrlChange={vi.fn()} onFileChange={vi.fn()} />,
    );
    const thumb = container.querySelector(".gif-url-chip .gif-chip-thumb") as HTMLElement;
    expect(thumb).toBeInTheDocument();
    fireEvent.error(thumb);
    expect(container.querySelector(".gif-url-chip .gif-chip-thumb")).toBeNull();
    expect(container.querySelector(".gif-url-chip .gif-url-icon")).toBeInTheDocument();
    expect(container.querySelector(".gif-preview")).toBeNull();
    expect(container.querySelector(".gif-hint")).toBeInTheDocument();
  });
});
