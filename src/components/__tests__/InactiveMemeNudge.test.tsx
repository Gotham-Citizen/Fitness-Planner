import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach,describe, expect, it, vi } from "vitest";

import { InactiveMemeNudge } from "../molecules";

import "../../utils/i18n";

const matchMediaStub = (matches: boolean) => () => ({
  matches,
  media: "",
  onchange: null,
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
  addListener: vi.fn(),
  removeListener: vi.fn(),
  dispatchEvent: vi.fn(() => false),
});

describe("InactiveMemeNudge part 1", () => {
  describe("InactiveMemeNudge branch gaps", () => {
it("renders nothing without a reaction", () => {
    const { container } = render(<InactiveMemeNudge reaction={null} />);
    expect(container).toBeEmptyDOMElement();
  });

it("renders a text-only nudge with a starting button", () => {
    const onStart = vi.fn();
    const { container } = render(
      <InactiveMemeNudge
        reaction={{
          id: "1",
          media: null,
          captionKey: "meme.inactiveFormal",
          captionParams: {},
          titleKey: "meme.inactiveFormalTitle",
        }}
        onStart={onStart}
        starting
      />,
    );
    expect(container.querySelector(".inactive-meme-nudge-media")).toBeNull();
    const button = container.querySelector(".inactive-meme-nudge-start") as HTMLButtonElement;
    expect(button).toBeDisabled();
    expect(button).toHaveTextContent(/Starting/i);
    fireEvent.click(button);
    expect(onStart).not.toHaveBeenCalled();
  });

it("renders media and calls onStart when ready", () => {
    const onStart = vi.fn();
    const { container } = render(
      <InactiveMemeNudge
        reaction={{
          id: "2",
          mood: "sad",
          species: "cat",
          media: "/memes/sad.png",
          captionKey: "meme.inactiveSad",
          captionParams: {},
          titleKey: "meme.inactiveTitle",
        }}
        onStart={onStart}
      />,
    );
    const img = container.querySelector(".inactive-meme-nudge-media") as HTMLImageElement;
    expect(img).toBeInTheDocument();
    expect(img).toHaveAttribute("src", "/memes/sad.png");
    const button = screen.getByRole("button");
    expect(button).toBeEnabled();
    fireEvent.click(button);
    expect(onStart).toHaveBeenCalledTimes(1);
  });
  });
});

describe("InactiveMemeNudge part 2", () => {
  beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(matchMediaStub(true)));
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

  afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.innerHTML = "";
});

  describe("InactiveMemeNudge prop defaults", () => {
it("uses the idle button label when started state is omitted", () => {
    const { container } = render(
      <InactiveMemeNudge
        reaction={{
          id: "3",
          mood: "idle",
          species: "cat",
          media: "/memes/idle.png",
          captionKey: "meme.inactiveFormal",
          captionParams: {},
          titleKey: "meme.inactiveFormalTitle",
        }}
      />,
    );
    const button = container.querySelector(".inactive-meme-nudge-start") as HTMLButtonElement;
    expect(button).toBeEnabled();
    expect(button).not.toHaveTextContent(/Starting/i);
  });

it("renders nothing when the reaction prop is omitted", () => {
    const { container } = render(<InactiveMemeNudge />);
    expect(container).toBeEmptyDOMElement();
  });
  });
});

describe("InactiveMemeNudge part 3", () => {
  describe("InactiveMemeNudge branch gaps", () => {
it("renders nothing without a reaction", () => {
    const { container } = render(<InactiveMemeNudge reaction={null} />);
    expect(container).toBeEmptyDOMElement();
  });

it("handles a reaction without media and the starting state", () => {
    const onStart = vi.fn();
    const reaction = {
      titleKey: "home.inactiveTitle",
      captionKey: "home.inactiveCaption",
      captionParams: {},
    };
    const { container, rerender } = render(
      <InactiveMemeNudge reaction={reaction as never} onStart={onStart} />,
    );
    expect(container.querySelector(".inactive-meme-nudge")).toBeInTheDocument();
    expect(container.querySelector(".inactive-meme-nudge-media img")).toBeNull();

    rerender(<InactiveMemeNudge reaction={reaction as never} onStart={onStart} starting />);
    const button = container.querySelector(".inactive-meme-nudge-start") as HTMLButtonElement;
    expect(button).toBeDisabled();
    fireEvent.click(button);
    expect(onStart).not.toHaveBeenCalled();
  });
  });
});
