import { fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ReorderControls } from "../molecules";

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

describe("ScanSourceSheet, ReorderControls and InviteCard", () => {
it("nudges rows up and down within bounds", () => {
    const onNudge = vi.fn();
    const { container, rerender } = render(
      <ReorderControls index={0} total={3} onNudge={onNudge} upLabel="Up" downLabel="Down" />,
    );
    const up = container.querySelector('.reorder-controls-btn[data-move="up"] button') as HTMLButtonElement;
    const down = container.querySelector('.reorder-controls-btn[data-move="down"] button') as HTMLButtonElement;
    expect(up).toBeDisabled();
    expect(down).not.toBeDisabled();
    expect(up).toHaveAccessibleName("Up");
    fireEvent.click(down);
    expect(onNudge).toHaveBeenCalledWith(1);

    rerender(<ReorderControls index={2} total={3} onNudge={onNudge} upLabel="Up" downLabel="Down" />);
    const lastUp = container.querySelector('.reorder-controls-btn[data-move="up"] button') as HTMLButtonElement;
    const lastDown = container.querySelector('.reorder-controls-btn[data-move="down"] button') as HTMLButtonElement;
    expect(lastUp).not.toBeDisabled();
    expect(lastDown).toBeDisabled();
    fireEvent.click(lastUp);
    expect(onNudge).toHaveBeenCalledWith(-1);
    fireEvent.click(lastDown);

    rerender(<ReorderControls index={1} total={3} />);
    fireEvent.click(container.querySelector('.reorder-controls-btn[data-move="up"] button') as HTMLElement);
  });
  });
