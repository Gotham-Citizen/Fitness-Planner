import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { useAuthBootstrap } from "../useAuthBootstrap";

const mocks = vi.hoisted(() => ({
  fetchCsrfToken: vi.fn(),
  fetchMe: vi.fn(),
  clearStoredLanguage: vi.fn(),
}));

vi.mock("../../lib/index", () => ({
  fetchCsrfToken: (...args: unknown[]) => mocks.fetchCsrfToken(...args),
  fetchMe: (...args: unknown[]) => mocks.fetchMe(...args),
}));

vi.mock("../../utils/index", () => ({
  clearStoredLanguage: (...args: unknown[]) => mocks.clearStoredLanguage(...args),
}));

const user = { id: "u1", name: "Ada", email: "ada@example.com" };

afterEach(() => {
  vi.clearAllMocks();
});

describe("useAuthBootstrap", () => {
  it("fetches the CSRF token then the user and marks auth loaded", async () => {
    const order: string[] = [];
    mocks.fetchCsrfToken.mockImplementation(async () => {
      order.push("csrf");
    });
    mocks.fetchMe.mockImplementation(async () => {
      order.push("me");
      return { user };
    });

    const { result } = renderHook(() => useAuthBootstrap());
    expect(result.current.authLoaded).toBe(false);
    expect(result.current.authenticated).toBe(false);

    await waitFor(() => expect(result.current.authLoaded).toBe(true));
    expect(order).toEqual(["csrf", "me"]);
    expect(result.current.user).toEqual(user);
    expect(result.current.authenticated).toBe(true);
    expect(mocks.clearStoredLanguage).not.toHaveBeenCalled();
  });

  it("clears the user and stored language when the user lookup fails", async () => {
    mocks.fetchCsrfToken.mockResolvedValue(undefined);
    mocks.fetchMe.mockRejectedValue(new Error("401"));

    const { result } = renderHook(() => useAuthBootstrap());
    await waitFor(() => expect(result.current.authLoaded).toBe(true));
    expect(result.current.user).toBeNull();
    expect(result.current.authenticated).toBe(false);
    expect(mocks.clearStoredLanguage).toHaveBeenCalledTimes(1);
  });

  it("does not call fetchMe when the CSRF request fails", async () => {
    mocks.fetchCsrfToken.mockRejectedValue(new Error("network"));

    const { result } = renderHook(() => useAuthBootstrap());
    await waitFor(() => expect(result.current.authLoaded).toBe(true));
    expect(mocks.fetchMe).not.toHaveBeenCalled();
    expect(mocks.clearStoredLanguage).toHaveBeenCalledTimes(1);
  });

  it("exposes setUser so callers can replace the user", async () => {
    mocks.fetchCsrfToken.mockResolvedValue(undefined);
    mocks.fetchMe.mockResolvedValue({ user: null });

    const { result } = renderHook(() => useAuthBootstrap());
    await waitFor(() => expect(result.current.authLoaded).toBe(true));
    expect(result.current.authenticated).toBe(false);

    act(() => result.current.setUser(user as never));
    expect(result.current.user).toEqual(user);
    expect(result.current.authenticated).toBe(true);
  });

  it("clears the user when a protected request reports auth lost", async () => {
    mocks.fetchCsrfToken.mockResolvedValue(undefined);
    mocks.fetchMe.mockResolvedValue({ user });

    const { result } = renderHook(() => useAuthBootstrap());
    await waitFor(() => expect(result.current.authenticated).toBe(true));
    expect(result.current.user).toEqual(user);

    act(() => {
      window.dispatchEvent(new Event("fitplan:auth-lost"));
    });
    expect(result.current.user).toBeNull();
    expect(result.current.authenticated).toBe(false);
    expect(mocks.clearStoredLanguage).toHaveBeenCalledTimes(1);
  });

  it("ignores an auth-lost event after unmount", async () => {
    mocks.fetchCsrfToken.mockResolvedValue(undefined);
    mocks.fetchMe.mockResolvedValue({ user });

    const { result, unmount } = renderHook(() => useAuthBootstrap());
    await waitFor(() => expect(result.current.authenticated).toBe(true));
    unmount();

    window.dispatchEvent(new Event("fitplan:auth-lost"));
    expect(mocks.clearStoredLanguage).not.toHaveBeenCalled();
  });

  it("leaves the user unset when it unmounts while the user lookup is pending", async () => {
    mocks.fetchCsrfToken.mockResolvedValue(undefined);
    let resolveMe: (value: { user: typeof user }) => void = () => {};
    mocks.fetchMe.mockReturnValue(
      new Promise((resolve) => {
        resolveMe = resolve;
      }),
    );

    const { result, unmount } = renderHook(() => useAuthBootstrap());
    await waitFor(() => expect(mocks.fetchMe).toHaveBeenCalled());
    unmount();
    await act(async () => {
      resolveMe({ user });
    });
    expect(result.current.user).toBeNull();
    expect(mocks.clearStoredLanguage).not.toHaveBeenCalled();
  });

  it("skips the session reset when the user lookup rejects after unmount", async () => {
    mocks.fetchCsrfToken.mockResolvedValue(undefined);
    let rejectMe: (reason: unknown) => void = () => {};
    mocks.fetchMe.mockReturnValue(
      new Promise((_resolve, reject) => {
        rejectMe = reject;
      }),
    );

    const { result, unmount } = renderHook(() => useAuthBootstrap());
    await waitFor(() => expect(mocks.fetchMe).toHaveBeenCalled());
    unmount();
    await act(async () => {
      rejectMe(new Error("401"));
    });
    expect(result.current.user).toBeNull();
    expect(mocks.clearStoredLanguage).not.toHaveBeenCalled();
  });

  it("stops before fetchMe when unmounted while the CSRF request is pending", async () => {
    let resolveCsrf: () => void = () => {};
    mocks.fetchCsrfToken.mockReturnValue(
      new Promise<void>((resolve) => {
        resolveCsrf = resolve;
      }),
    );

    const { unmount } = renderHook(() => useAuthBootstrap());
    unmount();
    await act(async () => {
      resolveCsrf();
    });
    expect(mocks.fetchMe).not.toHaveBeenCalled();
  });

  it("ignores a CSRF failure that arrives after unmount", async () => {
    let rejectCsrf: (error: Error) => void = () => {};
    mocks.fetchCsrfToken.mockReturnValue(
      new Promise<void>((_, reject) => {
        rejectCsrf = reject;
      }),
    );

    const { unmount } = renderHook(() => useAuthBootstrap());
    unmount();
    await act(async () => {
      rejectCsrf(new Error("late failure"));
      await Promise.resolve();
    });
    expect(mocks.fetchMe).not.toHaveBeenCalled();
    expect(mocks.clearStoredLanguage).not.toHaveBeenCalled();
  });

  it("ignores the user response when unmounted while fetchMe is pending", async () => {
    mocks.fetchCsrfToken.mockResolvedValue(undefined);
    let resolveMe: (value: { user: typeof user }) => void = () => {};
    mocks.fetchMe.mockReturnValue(
      new Promise((resolve) => {
        resolveMe = resolve;
      }),
    );

    const { unmount } = renderHook(() => useAuthBootstrap());
    await waitFor(() => expect(mocks.fetchMe).toHaveBeenCalled());
    unmount();
    await act(async () => {
      resolveMe({ user });
      await Promise.resolve();
    });
    expect(mocks.clearStoredLanguage).not.toHaveBeenCalled();
  });
});
