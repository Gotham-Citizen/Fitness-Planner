import { renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { useLibraryTabs } from "../organisms/ExerciseLibrary/useLibraryTabs";

import "../../utils/i18n";

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("leave-one-branch tests", () => {
it("useLibraryTabs skips indicator measurement while tab refs are not attached", () => {
    renderHook(() => useLibraryTabs());
    expect(() => window.dispatchEvent(new Event("resize"))).not.toThrow();
  });
  });
