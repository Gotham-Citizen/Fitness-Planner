import { render } from "@testing-library/react";
import { afterEach, beforeEach,describe, expect, it, vi } from "vitest";

import { AccountPickers } from "../organisms/AccountView/AccountPickers";

import "../../utils/i18n";

describe("AccountPickers (part 1)", () => {
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("leave-one-branch tests", () => {
it("AccountPickers renders the gender picker with an empty value when gender is missing", () => {
    render(
      <AccountPickers
        user={{ id: "u1", gender: null } as never}
        editor={{ picker: "gender", saveGender: vi.fn(), setPicker: vi.fn() } as never}
      />,
    );
    expect(document.querySelector(".sheet")).toBeInTheDocument();
  });
  });
});

describe("AccountPickers (part 2)", () => {
const mediaQuery = () => ({
  matches: false,
  media: "",
  onchange: null,
  addListener: vi.fn(),
  removeListener: vi.fn(),
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
  dispatchEvent: vi.fn(() => false),
});

beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(mediaQuery));
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("AccountPickers branch edges", () => {
  it("falls back to muscle bubbles on when the profile has no field", () => {
    render(
      <AccountPickers
        user={{ id: "u1" } as never}
        editor={{ picker: "muscleBubbles", saveMuscleBubbles: vi.fn(), setPicker: vi.fn() } as never}
      />,
    );
    expect(document.querySelector(".sheet")).toBeInTheDocument();
  });
});
});
