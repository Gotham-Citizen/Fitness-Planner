import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { TextInput } from "../atoms";

import "../../utils/i18n";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.innerHTML = "";
});

describe("atoms", () => {
it("renders text inputs and textareas with refs", () => {
    const ref = { current: null as HTMLInputElement | null };
    render(<TextInput ref={ref} placeholder="Email" multiline={false} />);
    expect(ref.current).toBeInstanceOf(HTMLInputElement);
    render(<TextInput multiline placeholder="Notes" />);
    expect(screen.getByPlaceholderText("Notes").tagName).toBe("TEXTAREA");
  });
  });
