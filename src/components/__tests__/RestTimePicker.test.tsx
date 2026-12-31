import { act, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { RestTimePicker } from "../molecules";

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

describe("RestTimePicker (part 1)", () => {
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

describe("RestTimePicker", () => {
it("renders the sheet, lets the wheel move and commits rows", () => {
    const onSelect = vi.fn();
    const onClose = vi.fn();
    const onSelectOff = vi.fn();
    render(
      <RestTimePicker
        value={60}
        onSelect={onSelect}
        onClose={onClose}
        onSelectOff={onSelectOff}
        offLabel="Off"
        presentation="sheet"
        ariaLabel="Rest time"
      />,
    );
    const picker = document.querySelector(".rest-time-picker--sheet") as HTMLElement;
    expect(picker).toHaveAttribute("role", "dialog");
    expect(picker).toHaveAttribute("aria-label", "Rest time");
    const list = picker.querySelector(".rest-time-picker__list") as HTMLElement;
    list.scrollTo = vi.fn();
    const active = picker.querySelector(".rest-time-picker__item.is-active") as HTMLElement;
    expect(active).toHaveTextContent("1:00");

    const items = picker.querySelectorAll<HTMLElement>(".rest-time-picker__item");
    fireEvent.click(items[0]);
    expect(list.scrollTo).toHaveBeenCalled();
    fireEvent.click(picker.querySelectorAll(".rest-time-picker__item")[0]);
    expect(onSelectOff).toHaveBeenCalled();
    expect(onClose).toHaveBeenCalledTimes(1);

    Object.defineProperty(list, "scrollTop", { value: 44, configurable: true });
    fireEvent.scroll(list);
    expect(picker.querySelector(".rest-time-picker__item.is-active")).toHaveTextContent("30s");

    fireEvent.keyDown(picker, { key: "ArrowDown" });
    fireEvent.keyDown(picker, { key: "ArrowUp" });
    fireEvent.keyDown(picker, { key: "Enter" });
    expect(onSelect).toHaveBeenCalledWith(30);
    fireEvent.keyDown(picker, { key: " " });
    fireEvent.keyDown(picker, { key: "Escape" });
    fireEvent.keyDown(picker, { key: "Tab" });
    fireEvent.keyDown(picker, { key: "x" });
    expect(onClose.mock.calls.length).toBeGreaterThan(2);

    fireEvent.click(picker);
    expect(onClose).toHaveBeenCalledTimes(5);
    fireEvent.click(picker.parentElement as HTMLElement);
    expect(onClose).toHaveBeenCalledTimes(6);
  });

it("renders the popover at its anchor and closes on outside input", () => {
    const anchor = document.createElement("button");
    anchor.getBoundingClientRect = () => ({
      left: 10,
      top: 10,
      right: 100,
      bottom: 40,
      width: 90,
      height: 30,
      x: 10,
      y: 10,
      toJSON: () => ({}),
    }) as DOMRect;
    document.body.appendChild(anchor);
    const onClose = vi.fn();
    const onSelect = vi.fn();
    const { container } = render(
      <RestTimePicker
        value={90}
        anchorEl={anchor}
        onClose={onClose}
        onSelect={onSelect}
        formatValue={(secs) => `R${secs}`}
        ariaLabel="Rest"
      />,
    );
    expect(container).toBeEmptyDOMElement();
    const picker = document.querySelector(".rest-time-picker") as HTMLElement;
    expect(picker).toBeInTheDocument();
    expect(picker).not.toHaveClass("rest-time-picker--sheet");
    expect(picker.style.left).toBe("10px");
    expect(picker.querySelector(".rest-time-picker__item.is-active")).toHaveTextContent("R90");

    fireEvent.mouseDown(picker);
    fireEvent.mouseDown(anchor);
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.mouseDown(document.body);
    expect(onClose).toHaveBeenCalledTimes(1);

    act(() => {
      window.dispatchEvent(new Event("resize"));
      document.dispatchEvent(new Event("scroll"));
    });
    const list = picker.querySelector(".rest-time-picker__list") as HTMLElement;
    list.scrollTo = vi.fn();
    fireEvent.click(picker.querySelectorAll(".rest-time-picker__item")[0]);
    fireEvent.click(picker.querySelectorAll(".rest-time-picker__item")[0]);
    expect(onSelect).toHaveBeenCalledWith(30);

    anchor.remove();
  });

it("renders nothing without an anchor in popover mode", () => {
    const { container } = render(<RestTimePicker value={60} onClose={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
  });
  });
});

describe("RestTimePicker (part 2)", () => {
const mediaQuery = (matches = false) => vi.fn(() => ({
  matches,
  media: "",
  onchange: null,
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
  addListener: vi.fn(),
  removeListener: vi.fn(),
  dispatchEvent: vi.fn(() => false),
}));

beforeEach(() => {
  vi.stubGlobal("matchMedia", mediaQuery());
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("remaining molecule and organism branches", () => {
it("renders RestTimePicker off row without a custom label", () => {
    render(
      <RestTimePicker
        presentation="sheet"
        value={60}
        onSelect={vi.fn()}
        onClose={vi.fn()}
        onSelectOff={vi.fn()}
      />,
    );
  });
  });
});
