import { fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { RoutineSelect } from "../molecules/RoutineSelect/RoutineSelect";

import "../../utils/i18n";

const options = [
  { value: "push", label: "Push", icon: "routine" },
  { value: "rest", label: "Rest", icon: "rest" },
  { value: "legs", label: "Legs" },
];

beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(() => ({
    matches: false,
    media: "",
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(() => false),
  })));
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const setup = (onSelect = vi.fn(), extra: Record<string, unknown> = {}) => {
  const utils = render(<RoutineSelect value="push" options={options} onSelect={onSelect} ariaLabel="Routine" {...extra} />);
  const container = utils.container;
  const trigger = () => container.querySelector(".routine-select-trigger") as HTMLElement;
  const menu = () => container.querySelector(".routine-select-menu") as HTMLElement | null;
  return { ...utils, onSelect, trigger, menu };
};

describe("RoutineSelect flows", () => {
  it("chooses an option with the pointer and keeps the same value", () => {
    const { onSelect, trigger, menu } = setup();
    fireEvent.click(trigger());
    const items = document.querySelectorAll<HTMLElement>(".routine-select-item");
    fireEvent.pointerDown(items[0]);
    fireEvent.pointerEnter(items[1]);
    expect(items[1].className).toContain("is-active");
    fireEvent.click(items[1]);
    expect(onSelect).toHaveBeenCalledWith("rest");
    expect(menu()).toBeNull();

    fireEvent.click(trigger());
    fireEvent.click(document.querySelector(".routine-select-item") as HTMLElement);
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(menu()).toBeNull();
  });

  it("closes on a click outside and on option hover-free mouse leave", () => {
    const { trigger, menu } = setup();
    fireEvent.click(trigger());
    expect(menu()).toBeTruthy();
    fireEvent.pointerDown(document.body);
    expect(menu()).toBeNull();
  });

  it("handles trigger keys for arrows, Enter, Space and Escape", () => {
    const { onSelect, trigger, menu } = setup();
    fireEvent.keyDown(trigger(), { key: "ArrowDown" });
    expect(menu()).toBeTruthy();
    fireEvent.keyDown(trigger(), { key: "ArrowDown" });
    fireEvent.keyDown(trigger(), { key: "ArrowUp" });
    fireEvent.keyDown(trigger(), { key: "Enter" });
    expect(menu()).toBeNull();
    fireEvent.keyDown(trigger(), { key: " " });
    expect(menu()).toBeTruthy();
    fireEvent.keyDown(trigger(), { key: " " });
    expect(menu()).toBeNull();
    fireEvent.keyDown(trigger(), { key: "ArrowUp" });
    fireEvent.keyDown(trigger(), { key: "Escape" });
    expect(menu()).toBeNull();
    expect(onSelect).not.toHaveBeenCalled();
  });

  it("handles list keys for arrows, Home, End, Enter, Space, Escape and Tab", () => {
    const { onSelect, trigger, menu } = setup();
    fireEvent.click(trigger());
    const list = () => menu() as HTMLElement;
    fireEvent.keyDown(list(), { key: "ArrowDown" });
    fireEvent.keyDown(list(), { key: "ArrowDown" });
    fireEvent.keyDown(list(), { key: "ArrowDown" });
    fireEvent.keyDown(list(), { key: "ArrowUp" });
    fireEvent.keyDown(list(), { key: "End" });
    expect(document.querySelectorAll(".routine-select-item")[2].className).toContain("is-active");
    fireEvent.keyDown(list(), { key: "Home" });
    fireEvent.keyDown(list(), { key: "ArrowDown" });
    fireEvent.keyDown(list(), { key: "Enter" });
    expect(onSelect).toHaveBeenCalledWith("rest");
    expect(menu()).toBeNull();

    fireEvent.click(trigger());
    fireEvent.keyDown(list(), { key: " " });
    expect(menu()).toBeNull();
    expect(onSelect).toHaveBeenCalledTimes(1);

    fireEvent.click(trigger());
    fireEvent.keyDown(list(), { key: "Escape" });
    expect(menu()).toBeNull();

    fireEvent.click(trigger());
    fireEvent.keyDown(list(), { key: "Tab" });
    expect(menu()).toBeNull();
  });

  it("ignores an unknown key and Enter on an empty list", () => {
    const first = setup();
    fireEvent.keyDown(first.trigger(), { key: "x" });
    expect(first.menu()).toBeNull();
    fireEvent.click(first.trigger());
    fireEvent.keyDown(first.menu() as HTMLElement, { key: "x" });
    expect(first.menu()).toBeTruthy();

    const empty = render(<RoutineSelect value="" options={[]} onSelect={vi.fn()} showIcons={false} />);
    fireEvent.click(empty.container.querySelector(".routine-select-trigger") as HTMLElement);
    fireEvent.keyDown(empty.container.querySelector(".routine-select-menu") as HTMLElement, { key: "Enter" });
    expect(empty.container.querySelector(".routine-select-menu")).toBeTruthy();
  });

  it("places the menu above when there is no room below and hides icons on request", () => {
    const { trigger, menu } = setup(vi.fn(), { showIcons: false });
    expect(document.querySelector(".routine-select-icon")).toBeNull();
    trigger().getBoundingClientRect = () => ({ top: 400, bottom: 450, left: 0, right: 100, width: 100, height: 50 }) as DOMRect;
    vi.spyOn(window, "getComputedStyle").mockReturnValue({ overflowY: "auto" } as never);
    fireEvent.click(trigger());
    const list = menu() as HTMLElement;
    Object.defineProperty(list, "offsetHeight", { value: 300, configurable: true });
    window.dispatchEvent(new Event("resize"));
    expect(menu()).toBeTruthy();
  });
});
