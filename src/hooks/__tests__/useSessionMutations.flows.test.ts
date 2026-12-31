import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { useSessionMutations } from "../useSessionMutations";

import type { Session } from "../../types/workout";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("useSessionMutations flows", () => {
  it("rejects when a write returns no session and swallows the logged side chain", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json(null)));
    const args = {
      setActiveSession: vi.fn(),
      showError: vi.fn(),
      translate: vi.fn((key: string) => key),
    };
    const { result } = renderHook(() => useSessionMutations(args as never));
    await act(async () => {
      await expect(result.current.handleLogSet("s1", "ex1", 1, 5, 50, "kg")).rejects.toThrow(
        "Session mutation returned no session",
      );
      await Promise.resolve();
    });
    expect(args.showError).not.toHaveBeenCalled();
  });

  it("swallows a throw while restoring a failed delete", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json({ error: "Down" }, 500)));
    const active = { id: "s1", sets: [{ id: "set1" }, { id: "set2" }] } as unknown as Session;
    const setActiveSession = vi.fn((update: unknown) => {
      if (typeof update === "function") {
        // The optimistic removal succeeds; the restore updater throws.
        setActiveSession.mock.calls.length; // keep reference
      }
    });
    let calls = 0;
    setActiveSession.mockImplementation((update: unknown) => {
      calls += 1;
      if (calls === 2) throw new Error("restore failed");
      if (typeof update === "function") (update as (prev: Session | null) => Session | null)(active);
    });
    const args = {
      activeSession: active,
      setActiveSession,
      showError: vi.fn(),
      translate: vi.fn((key: string) => key),
    };
    const { result } = renderHook(() => useSessionMutations(args as never));
    await act(async () => {
      await expect(result.current.handleDeleteSet("s1", "set1")).resolves.toBeNull();
      await Promise.resolve();
    });
    expect(calls).toBeGreaterThanOrEqual(2);
  });
});
