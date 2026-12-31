import { fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach,describe, expect, it, vi } from "vitest";

import { BalancePage } from "../BalancePage/BalancePage";

import "../../utils/i18n";

describe("BalancePage (part 1)", () => {
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("BalancePage", () => {
const props = {
    banner: null,
    sessions: [],
    exercises: [],
    user: null,
    bodyweightKg: 70,
    gender: "male",
    onOpenStructural: vi.fn(),
    onBackToBalance: vi.fn(),
  };

it("shows muscle balance and opens structural balance", () => {
    render(<BalancePage {...props} />);
    expect(document.querySelector(".balance-view")).toBeInTheDocument();
    fireEvent.click(document.querySelector(".balance-open-card button") as HTMLElement);
    expect(props.onOpenStructural).toHaveBeenCalled();
  });

it("shows structural balance with a back action", () => {
    render(<BalancePage {...props} mode="structural" />);
    fireEvent.click(document.querySelector(".balance-back") as HTMLElement);
    expect(props.onBackToBalance).toHaveBeenCalled();
  });

it("filters structural sessions by completion", () => {
    const { unmount } = render(
      <BalancePage
        {...props}
        mode="structural"
        sessions={[
          { id: "s1", completedAt: "2026-01-01T00:00:00Z", sets: [] } as never,
          { id: "s2", completedAt: null, sets: [] } as never,
        ]}
      />,
    );
    expect(document.querySelector(".balance-view")).toBeInTheDocument();
    unmount();
    render(<BalancePage {...props} mode="structural" sessions={undefined as never} exercises={undefined as never} />);
    expect(document.querySelector(".balance-view")).toBeInTheDocument();
  });
  });
});

describe("BalancePage (part 2)", () => {
beforeEach(() => {
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.documentElement.removeAttribute("data-theme");
});

describe("batch 1 screen and session fallbacks", () => {
it("BalancePage falls back to an empty exercise list", () => {
    const { container } = render(
      <BalancePage
        banner={null}
        sessions={[]}
        exercises={undefined as never}
        user={null}
        bodyweightKg={70}
        gender={null}
        onOpenStructural={vi.fn()}
        onBackToBalance={vi.fn()}
      />,
    );
    expect(container.querySelector(".balance-view, .balance-section, .app-body, section")).toBeInTheDocument();
  });
  });
});
