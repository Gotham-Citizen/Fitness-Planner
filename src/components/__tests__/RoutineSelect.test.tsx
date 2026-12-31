import { fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { RoutineSelect } from "../molecules/RoutineSelect/RoutineSelect";

import i18n from "../../utils/i18n";

vi.mock("../atoms/HoldToDeleteButton/HoldToDeleteButton", () => ({
  HoldToDeleteButton: ({
    onConfirm,
    disabled,
    children,
  }: {
    onConfirm?: () => unknown;
    disabled?: boolean;
    children?: React.ReactNode;
  }) => (
    <button type="button" disabled={disabled} onClick={() => { void onConfirm?.(); }}>
      {children}
    </button>
  ),
}));

beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(() => ({
    matches: false,
    media: "",
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(() => false),
  })));
  vi.stubGlobal("ResizeObserver", class {
    observe = vi.fn();
    disconnect = vi.fn();
    unobserve = vi.fn();
  });
});

afterEach(async () => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  if (i18n.language !== "en") await i18n.changeLanguage("en");
});

describe("RoutineSelect branches", () => {
it("covers placement, scrolling, keys, empty options and trigger close", () => {
    const options = [
      { value: "push", label: "Push", icon: "routine" },
      { value: "rest", label: "Rest", icon: "rest" },
    ];
    const onSelect = vi.fn();
    const port = document.createElement("div");
    port.style.overflowY = "auto";
    document.body.appendChild(port);
    const { container, rerender } = render(
      <RoutineSelect value="push" options={options} onSelect={onSelect} className="" />,
      { container: port },
    );
    const scrollport = port;
    scrollport.getBoundingClientRect = () => ({ top: 0, bottom: 200, left: 0, right: 100, width: 100, height: 200 }) as DOMRect;
    const trigger = container.querySelector(".routine-select-trigger") as HTMLElement;
    trigger.getBoundingClientRect = () => ({ top: 100, bottom: 150, left: 0, right: 100, width: 100, height: 50 }) as DOMRect;
    fireEvent.click(trigger);
    const list = container.querySelector(".routine-select-menu") as HTMLElement;
    Object.defineProperty(list, "offsetHeight", { value: 200, configurable: true });
    rerender(
      <RoutineSelect value="push" options={options} onSelect={onSelect} className="custom" />,
    );
    const list2 = container.querySelector(".routine-select-menu") as HTMLElement;
    Object.defineProperty(list2, "offsetHeight", { value: 200, configurable: true });
    expect(list).toBeTruthy();
    fireEvent.keyDown(trigger, { key: "ArrowDown" });
    fireEvent.click(container.querySelector(".routine-select-trigger") as HTMLElement);
    expect(container.querySelector(".routine-select-menu")).toBeNull();

    const trigger2 = container.querySelector(".routine-select-trigger") as HTMLElement;
    trigger2.getBoundingClientRect = () => ({ top: 100, bottom: 150, left: 0, right: 100, width: 100, height: 50 }) as DOMRect;
    scrollport.getBoundingClientRect = () => ({ top: 0, bottom: 200, left: 0, right: 100, width: 100, height: 200 }) as DOMRect;
    fireEvent.click(trigger2);
    const menu = container.querySelector(".routine-select-menu") as HTMLElement;
    Object.defineProperty(menu, "offsetHeight", { value: 200, configurable: true });
    menu.getBoundingClientRect = () => ({ top: 0, bottom: 50, left: 0, right: 100, width: 100, height: 50 }) as DOMRect;
    const opts = container.querySelectorAll<HTMLElement>(".routine-select-item");
    Object.defineProperty(opts[1], "offsetTop", { value: 100, configurable: true });
    Object.defineProperty(opts[1], "offsetHeight", { value: 20, configurable: true });
    Object.defineProperty(menu, "clientHeight", { value: 10, configurable: true });
    menu.scrollTop = 0;
    fireEvent.keyDown(menu, { key: "ArrowDown" });
    expect(menu.scrollTop).toBe(110);
    Object.defineProperty(opts[0], "offsetTop", { value: 0, configurable: true });
    Object.defineProperty(opts[0], "offsetHeight", { value: 20, configurable: true });
    fireEvent.keyDown(menu, { key: "ArrowUp" });
    expect(menu.scrollTop).toBe(0);
    fireEvent.keyDown(trigger2, { key: "ArrowDown" });
    fireEvent.keyDown(menu, { key: "Escape" });

    const empty = render(<RoutineSelect options={[]} value="" onSelect={onSelect} />);
    fireEvent.click(empty.container.querySelector(".routine-select-trigger") as HTMLElement);
    expect(empty.container.querySelector(".routine-select-menu")).toBeInTheDocument();
    fireEvent.click(empty.container.querySelector(".routine-select-trigger") as HTMLElement);
    expect(empty.container.querySelector(".routine-select-menu")).toBeNull();
    empty.unmount();

    const disabled = render(<RoutineSelect options={options} value="push" onSelect={onSelect} ariaLabel="R" disabled />);
    const dTrigger = disabled.container.querySelector(".routine-select-trigger") as HTMLElement;
    fireEvent.keyDown(dTrigger, { key: "ArrowDown" });
    expect(disabled.container.querySelector(".routine-select-menu")).toBeNull();
    port.remove();
  });
  });
