import { act } from "react";

import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { NumberWheelSheet } from "../molecules";

import "../../utils/i18n";

const matchMediaMock = (matches = true) => vi.fn(() => ({
  matches,
  media: "",
  onchange: null,
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
  addListener: vi.fn(),
  removeListener: vi.fn(),
  dispatchEvent: vi.fn(() => false),
}));

const matchMediaMock_16 = (matches = false) => vi.fn(() => ({
  matches,
  media: "",
  onchange: null,
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
  addListener: vi.fn(),
  removeListener: vi.fn(),
  dispatchEvent: vi.fn(() => false),
}));

const reactProps = (el: Element): Record<string, (...args: never[]) => unknown> => {
  const key = Object.keys(el).find((name) => name.startsWith("__reactProps$"));
  return (el as unknown as Record<string, Record<string, (...args: never[]) => unknown>>)[key as string];
};

vi.mock("../atoms/HoldToDeleteButton/HoldToDeleteButton", () => ({
  HoldToDeleteButton: ({
    onConfirm,
    ariaLabel,
    children,
  }: {
    onConfirm?: () => unknown;
    ariaLabel?: string;
    children?: React.ReactNode;
  }) => (
    <button type="button" aria-label={ariaLabel} onClick={() => void onConfirm?.()}>
      {children}
    </button>
  ),
}));

describe("NumberWheelSheet part 1", () => {
  beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(() => ({
    matches: false,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })));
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
});

  describe("NumberWheelSheet", () => {
it("commits a tapped value and closes", () => {
    const onChange = vi.fn();
    const onClose = vi.fn();
    render(
      <NumberWheelSheet label="Days" values={[1, 2, 3]} value={2} onChange={onChange} onClose={onClose} formatValue={(n) => `${n} days`} />,
    );
    const options = document.querySelectorAll<HTMLElement>(".wheel-sheet-item");
    expect(options).toHaveLength(3);
    expect(options[1]).toHaveAttribute("aria-selected", "true");
    fireEvent.click(options[2]);
    expect(onChange).toHaveBeenCalledWith(3);
    expect(onClose).toHaveBeenCalled();
  });

it("supports keyboard navigation, commit and close keys", () => {
    const onChange = vi.fn();
    const onClose = vi.fn();
    render(<NumberWheelSheet label="Days" values={[1, 2, 3]} value={2} onChange={onChange} onClose={onClose} />);
    const dialog = document.querySelector(".wheel-sheet") as HTMLElement;
    const list = document.querySelector(".wheel-sheet-list") as HTMLElement;
    list.scrollTo = vi.fn();
    fireEvent.keyDown(dialog, { key: "ArrowDown" });
    expect(list.scrollTo).toHaveBeenCalled();
    fireEvent.keyDown(dialog, { key: "ArrowUp" });
    fireEvent.keyDown(dialog, { key: "Enter" });
    expect(onChange).toHaveBeenCalledWith(2);
    expect(onClose).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(dialog, { key: " " });
    expect(onClose).toHaveBeenCalledTimes(2);
    fireEvent.keyDown(dialog, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(3);
    fireEvent.keyDown(dialog, { key: "Tab" });
    expect(onClose).toHaveBeenCalledTimes(4);
    fireEvent.keyDown(dialog, { key: "x" });
  });

it("updates the selected row on scroll and closes from the backdrop", () => {
    const onClose = vi.fn();
    render(<NumberWheelSheet label="Days" values={[1, 2, 3]} value={1} onClose={onClose} />);
    const list = document.querySelector(".wheel-sheet-list") as HTMLElement;
    Object.defineProperty(list, "scrollTop", { value: 88, configurable: true });
    fireEvent.scroll(list);
    expect(document.querySelectorAll(".wheel-sheet-item")[2]).toHaveAttribute("aria-selected", "true");
    fireEvent.click(document.querySelector(".wheel-sheet") as HTMLElement);
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(document.querySelector(".wheel-sheet-backdrop") as HTMLElement);
    expect(onClose).toHaveBeenCalled();
  });
  });
});

describe("NumberWheelSheet part 2", () => {
  beforeEach(() => {
  vi.stubGlobal("matchMedia", matchMediaMock());
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
  Object.defineProperty(HTMLElement.prototype, "scrollTo", { value: vi.fn(), configurable: true, writable: true });
});

  afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

  describe("NumberWheelSheet minimal guard coverage", () => {
  it("renders default format and handles empty values", () => {
    render(<NumberWheelSheet label="Count" values={[1, 2]} value={9} />);
    expect(screen.getAllByRole("option")[0]).toHaveTextContent("1");
  });

  it("commits on click and keyboard navigation", () => {
    const onChange = vi.fn();
    const onClose = vi.fn();
    render(<NumberWheelSheet label="Count" values={[1, 2, 3]} value={2} onChange={onChange} onClose={onClose} />);
    const list = screen.getByRole("listbox");
    fireEvent.scroll(list);
    fireEvent.keyDown(list, { key: "ArrowDown" });
    fireEvent.keyDown(list, { key: "ArrowUp" });
    fireEvent.keyDown(list, { key: "Enter" });
    expect(onChange).toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
  });

  it("handles escape/tab and missing list ref paths safely", () => {
    const onClose = vi.fn();
    render(<NumberWheelSheet label="Count" values={[1]} value={1} onClose={onClose} />);
    const dialog = screen.getByRole("dialog");
    fireEvent.keyDown(dialog, { key: "Escape" });
    fireEvent.keyDown(dialog, { key: "Tab" });
    expect(onClose).toHaveBeenCalled();
  });
});
});

describe("NumberWheelSheet part 3", () => {
  beforeEach(() => {
  vi.stubGlobal("matchMedia", matchMediaMock_16());
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
  Object.defineProperty(HTMLElement.prototype, "scrollTo", { value: vi.fn(), configurable: true, writable: true });
});

  afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

  describe("NumberWheelSheet detached list guards", () => {
it("returns safely from keyboard scroll and scroll handling after unmount", () => {
    const { unmount } = render(<NumberWheelSheet label="Count" values={[1, 2, 3]} value={2} />);
    const dialog = screen.getByRole("dialog");
    const list = screen.getByRole("listbox");
    const onKeyDown = reactProps(dialog).onKeyDown as unknown as (event: Record<string, unknown>) => void;
    const onScroll = reactProps(list).onScroll as unknown as () => void;

    unmount();
    act(() => {
      onKeyDown({ key: "ArrowDown", preventDefault: vi.fn(), stopPropagation: vi.fn() });
      onScroll();
    });
    expect(document.querySelector(".wheel-sheet")).toBeNull();
  });
  });
});
