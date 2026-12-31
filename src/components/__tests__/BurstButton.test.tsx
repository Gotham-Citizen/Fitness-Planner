import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { BurstButton } from "../atoms";

import "../../utils/i18n";

describe("BurstButton part 1", () => {
  beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })));
});

  afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

  describe("remaining atom and molecule branches", () => {
it("locks a BurstButton during its burst delay", () => {
    vi.useFakeTimers();
    const onClick = vi.fn();
    const { getByRole } = render(<BurstButton burstDelay={100} onClick={onClick}>Go</BurstButton>);
    const button = getByRole("button");
    fireEvent.click(button);
    fireEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(100); });
    expect(onClick).toHaveBeenCalledTimes(1);
  });
  });
});

describe("BurstButton part 2", () => {
  afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

  describe("leave-one-branch tests", () => {
it("BurstButton runs without a burst delay and resets an existing press timer", () => {
    vi.useFakeTimers();
    const onClick = vi.fn();
    render(<BurstButton onClick={onClick}>Go</BurstButton>);
    const button = screen.getByRole("button", { name: "Go" });
    fireEvent.click(button);
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(2);
    act(() => vi.advanceTimersByTime(1000));
    expect(document.querySelectorAll(".burst-dot")).toHaveLength(0);
  });
  });
});

describe("BurstButton part 3", () => {
  afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.innerHTML = "";
});

  describe("atoms", () => {
it("bursts particles on click and delays the action", () => {
    vi.useFakeTimers();
    const onClick = vi.fn();
    render(<BurstButton onClick={onClick} burstDelay={100}>Go</BurstButton>);
    fireEvent.click(screen.getByRole("button", { name: "Go" }));
    expect(document.querySelectorAll(".burst-dot").length).toBeGreaterThan(0);
    expect(onClick).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(100));
    expect(onClick).toHaveBeenCalledTimes(1);
    act(() => vi.advanceTimersByTime(1000));
    expect(document.querySelectorAll(".burst-dot").length).toBe(0);
  });
  });
});
