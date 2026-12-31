import { fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PointsShopPage } from "../PointsShopPage/PointsShopPage";

import "../../utils/i18n";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("PointsShopPage", () => {
it("renders the balance, items and redeems or goes back", () => {
    const onRedeem = vi.fn().mockResolvedValue(undefined);
    const onBack = vi.fn();
    const { rerender } = render(
      <PointsShopPage
        banner={null}
        points={20}
        items={{ egg: 1 }}
        costs={{ egg: 5 }}
        today={{ sessionEarned: true }}
        redeeming={null}
        onRedeem={onRedeem}
        onBack={onBack}
      />,
    );
    expect(document.querySelector(".points-balance-value")).toHaveTextContent("20");
    const buttons = document.querySelectorAll<HTMLButtonElement>(".points-item-redeem");
    expect(buttons.length).toBeGreaterThan(0);
    fireEvent.click(buttons[0]);
    expect(onRedeem).toHaveBeenCalled();
    fireEvent.click(document.querySelector(".balance-back") as HTMLElement);
    expect(onBack).toHaveBeenCalled();
    rerender(
      <PointsShopPage
        banner={null}
        points={0}
        items={{}}
        costs={{ egg: 5 }}
        today={null}
        redeeming="egg"
        onRedeem={onRedeem}
        onBack={onBack}
      />,
    );
    expect(document.querySelectorAll<HTMLButtonElement>(".points-item-redeem")[0]).toBeDisabled();
  });
  });
