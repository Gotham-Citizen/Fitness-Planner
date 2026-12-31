import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { GifPicker } from "../molecules/GifPicker/GifPicker";

import { MAX_GIF_BYTES } from "../../lib/api";
import "../../utils/i18n";

const reducedMatchMedia = () => ({
  matches: true,
  media: "",
  onchange: null,
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
  addListener: vi.fn(),
  removeListener: vi.fn(),
  dispatchEvent: vi.fn(() => false),
});

beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(reducedMatchMedia));
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
});

describe("GifPicker", () => {
const gif = () => new File([new Uint8Array(4)], "a.gif", { type: "image/gif" });

beforeEach(() => {
    vi.stubGlobal("URL", Object.assign(URL, {
      createObjectURL: vi.fn(() => "blob:gif"),
      revokeObjectURL: vi.fn(),
    }));
  });

it("picks, shows and removes a GIF file", () => {
    const onUrlChange = vi.fn();
    const onFileChange = vi.fn();
    const { container, rerender } = render(
      <GifPicker url="" file={null} onUrlChange={onUrlChange} onFileChange={onFileChange} />,
    );
    const input = container.querySelector(".gif-file-input") as HTMLInputElement;
    const clickSpy = vi.spyOn(input, "click").mockImplementation(() => {});
    fireEvent.click(container.querySelector(".gif-dropzone button") as HTMLElement);
    expect(clickSpy).toHaveBeenCalled();
    fireEvent.click(container.querySelector(".gif-dropzone") as HTMLElement);
    expect(clickSpy).toHaveBeenCalledTimes(2);

    const wrong = new File(["x"], "a.png", { type: "image/png" });
    fireEvent.change(input, { target: { files: [wrong] } });
    expect(onFileChange).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toBeInTheDocument();

    const tooBig = new File([new Uint8Array(MAX_GIF_BYTES + 1)], "big.gif", { type: "image/gif" });
    fireEvent.change(input, { target: { files: [tooBig] } });
    expect(onFileChange).not.toHaveBeenCalled();

    const picked = gif();
    fireEvent.change(input, { target: { files: [picked] } });
    expect(onUrlChange).toHaveBeenCalledWith("");
    expect(onFileChange).toHaveBeenCalledWith(picked);

    rerender(<GifPicker url="" file={picked} onUrlChange={onUrlChange} onFileChange={onFileChange} />);
    expect(container.querySelector(".gif-file-chip")).toBeInTheDocument();
    expect(container.querySelector(".gif-chip-thumb")).toBeInTheDocument();
    fireEvent.click(container.querySelector(".gif-remove-btn") as HTMLElement);
    expect(onFileChange).toHaveBeenCalledWith(null);
  });

it("shows URL chips, preview failure and removes URLs", () => {
    const onUrlChange = vi.fn();
    const onFileChange = vi.fn();
    const { container, rerender } = render(
      <GifPicker url=" https://x.test/a.gif " file={null} onUrlChange={onUrlChange} onFileChange={onFileChange} />,
    );
    expect(container.querySelector(".gif-preview")).toBeInTheDocument();
    fireEvent.error(container.querySelector(".gif-preview") as HTMLElement);
    expect(container.querySelector(".gif-preview")).toBeNull();
    expect(container.querySelector(".gif-hint")).toBeInTheDocument();
    fireEvent.click(container.querySelector(".gif-remove-btn") as HTMLElement);
    expect(onUrlChange).toHaveBeenCalledWith("");

    rerender(<GifPicker url="https://x.test/a.gif" file={null} disabled onUrlChange={onUrlChange} onFileChange={onFileChange} />);
    expect(container.querySelector(".gif-remove-btn")).toBeDisabled();
    fireEvent.click(container.querySelector(".gif-dropzone") as HTMLElement);
    fireEvent.dragOver(container.querySelector(".gif-dropzone") as HTMLElement, { dataTransfer: { files: [gif()] } });
    fireEvent.drop(container.querySelector(".gif-dropzone") as HTMLElement, { dataTransfer: { files: [gif()] } });
    expect(onFileChange).not.toHaveBeenCalled();
  });

it("handles drag and drop of files and URLs", () => {
    const onUrlChange = vi.fn();
    const onFileChange = vi.fn();
    const { container } = render(
      <GifPicker url="" file={null} onUrlChange={onUrlChange} onFileChange={onFileChange} />,
    );
    const zone = container.querySelector(".gif-dropzone") as HTMLElement;
    fireEvent.dragOver(zone, { dataTransfer: { files: [] } });
    expect(zone).toHaveClass("is-dragover");
    fireEvent.dragLeave(zone, { relatedTarget: container });
    expect(zone).not.toHaveClass("is-dragover");
    fireEvent.drop(zone, { dataTransfer: { files: [gif()] } });
    expect(onFileChange).toHaveBeenCalledWith(expect.objectContaining({ name: "a.gif" }));
    onFileChange.mockClear();
    onUrlChange.mockClear();
    fireEvent.drop(zone, {
      dataTransfer: {
        files: [],
        getData: (type: string) => (type === "text/uri-list" ? "# comment\nhttps://x.test/b.gif\n" : ""),
      },
    });
    expect(onUrlChange).toHaveBeenCalledWith("https://x.test/b.gif");
    expect(onFileChange).toHaveBeenCalledWith(null);
  });

it("handles paste of links and clipboard images", () => {
    const onUrlChange = vi.fn();
    const onFileChange = vi.fn();
    render(<GifPicker url="" file={null} onUrlChange={onUrlChange} onFileChange={onFileChange} />);
    const paste = (data: Record<string, unknown>, target?: HTMLElement) => {
      const event = new Event("paste", { bubbles: true, cancelable: true });
      Object.defineProperty(event, "clipboardData", { value: data });
      const dispatchTarget = target ?? document;
      act(() => {
        dispatchTarget.dispatchEvent(event);
      });
      return event;
    };
    const textEvent = paste({ getData: (type: string) => (type === "text" ? "https://x.test/a.gif" : ""), items: [] });
    expect(textEvent.defaultPrevented).toBe(true);
    expect(onUrlChange).toHaveBeenCalledWith("https://x.test/a.gif");
    expect(document.querySelector(".gif-pasted")).toBeInTheDocument();

    onUrlChange.mockClear();
    const input = document.createElement("input");
    document.body.appendChild(input);
    paste({ getData: (type: string) => (type === "text" ? "https://x.test/b.gif" : ""), items: [] }, input);
    expect(onUrlChange).not.toHaveBeenCalled();

    const gifItem = {
      type: "image/gif",
      getAsFile: () => gif(),
    };
    onFileChange.mockClear();
    paste({ getData: () => "", items: [gifItem] });
    expect(onFileChange).toHaveBeenCalledWith(expect.objectContaining({ name: "a.gif" }));

    onUrlChange.mockClear();
    paste({
      getData: (type: string) => (type === "text/html" ? '<img src="https://x.test/c.gif">' : ""),
      items: [{ type: "image/png", getAsFile: () => new File(["x"], "c.png", { type: "image/png" }) }],
    });
    expect(onUrlChange).toHaveBeenCalledWith("https://x.test/c.gif");

    const pngEvent = paste({ getData: () => "", items: [{ type: "image/png", getAsFile: () => new File(["x"], "c.png", { type: "image/png" }) }] });
    expect(pngEvent.defaultPrevented).toBe(true);
    expect(screen.getByRole("alert")).toBeInTheDocument();
    input.remove();
  });

it("covers megabytes, plain-text drops, blank file picks and null clipboard data", () => {
    const onUrlChange = vi.fn();
    const onFileChange = vi.fn();
    const big = new File([new Uint8Array(1048576)], "big.gif", { type: "image/gif" });
    const { container, rerender } = render(
      <GifPicker url="" file={big} onUrlChange={onUrlChange} onFileChange={onFileChange} />,
    );
    expect(container.querySelector(".gif-file-size")?.textContent).toContain("MB");
    const input = container.querySelector(".gif-file-input") as HTMLInputElement;
    fireEvent.change(input, { target: { files: [] } });
    expect(onFileChange).not.toHaveBeenCalled();

    const zone = container.querySelector(".gif-dropzone") as HTMLElement;
    const leave = new Event("dragleave", { bubbles: true, cancelable: true });
    Object.defineProperty(leave, "relatedTarget", { value: zone.firstElementChild });
    act(() => { zone.dispatchEvent(leave); });
    fireEvent.drop(zone, {
      dataTransfer: {
        files: [],
        getData: (type: string) => (type === "text/plain" ? "https://x.test/plain.gif" : ""),
      },
    });
    expect(onUrlChange).toHaveBeenCalledWith("https://x.test/plain.gif");
    onUrlChange.mockClear();
    fireEvent.drop(zone, { dataTransfer: { files: [], getData: () => "" } });
    fireEvent.drop(zone, { dataTransfer: { files: [], getData: () => "not a link" } });
    expect(onUrlChange).not.toHaveBeenCalled();

    const bare = new Event("paste", { bubbles: true, cancelable: true });
    act(() => { document.dispatchEvent(bare); });
    const paste = (data: Record<string, unknown>, target: HTMLElement = document.body) => {
      const event = new Event("paste", { bubbles: true, cancelable: true });
      Object.defineProperty(event, "clipboardData", { value: data });
      act(() => { target.dispatchEvent(event); });
      return event;
    };
    const inputEl = document.createElement("input");
    document.body.appendChild(inputEl);
    paste({ getData: () => "", items: [] }, inputEl);
    paste({ getData: () => "", items: [{ type: "image/gif", getAsFile: () => gif() }] }, inputEl);
    paste({ getData: () => "", items: [{ type: "image/png", getAsFile: () => null }] });
    paste({ getData: () => "", items: [{ type: "image/", getAsFile: () => undefined }] });
    expect(screen.getByRole("alert")).toBeInTheDocument();
    inputEl.remove();

    vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: vi.fn(() => ""), revokeObjectURL: vi.fn() }));
    rerender(<GifPicker url="" file={gif()} onUrlChange={onUrlChange} onFileChange={onFileChange} />);
    expect(container.querySelector(".gif-chip-thumb")).toBeNull();
  });
  });
