import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { LoadMore } from "../atoms";

import "../../utils/i18n";

beforeEach(() => {
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.documentElement.removeAttribute("data-theme");
  document.body.innerHTML = "";
});

describe("atoms", () => {
it("shows retry or spinner in LoadMore", () => {
    const onRetry = vi.fn();
    const { rerender } = render(<LoadMore loading loadingLabel="Loading" />);
    expect(screen.getByText("Loading")).toBeInTheDocument();
    rerender(<LoadMore error={new Error("fail")} onRetry={onRetry} retryLabel="Retry" />);
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(onRetry).toHaveBeenCalled();
    rerender(<LoadMore />);
    expect(screen.queryByRole("button")).toBeNull();
  });
  });

describe("batch 1 atom fallbacks", () => {
it("LoadMore hides its label when none is given", () => {
    const { container } = render(<LoadMore loading />);
    expect(container.querySelector(".spinner")).toBeInTheDocument();
    expect(container.querySelector(".visually-hidden")).toBeNull();
  });
  });
