import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useFriends } from "../useFriends";

describe("useFriends (part 1)", () => {
// The API client uses the global `fetch`, so replacing it mocks every endpoint
// at the network boundary. Each test decides what the server returns.
const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const baseArgs = () => ({
  authenticated: true,
  view: "friends" as const,
  inviteCode: null,
  selfCode: null,
  showError: vi.fn(),
  // The hook takes a translate function, so tests can return the key itself.
  translate: vi.fn((key: string) => key),
});

// Keep the args object stable across renders. The hook's load effect depends on
// its callbacks, so new functions on every render would re-fetch the list.
const renderFriends = () => {
  const args = baseArgs();
  return { args, ...renderHook(() => useFriends(args)) };
};

describe("useFriends", () => {
  it("loads the friends list on mount", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({
        friends: [{ id: "f1", status: "accepted", direction: "outgoing", user: { id: "u1", name: "Alex" } }],
        incoming: [],
        outgoing: [],
      }),
    );

    const { result } = renderFriends();

    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/friends",
      expect.objectContaining({ method: undefined, credentials: "include" }),
    );
    expect(result.current.friends?.friends).toHaveLength(1);
  });

  it("shows an empty list and an error when the load fails", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ error: "Server down" }, 500));

    const { result, args } = renderFriends();

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.friends).toEqual({ friends: [], incoming: [], outgoing: [] });
    expect(args.showError).toHaveBeenCalledWith("Server down");
  });

  it("maps a friend error code to a translated message", async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ friends: [], incoming: [], outgoing: [] }))
      .mockResolvedValueOnce(jsonResponse({ error: "self", code: "FRIEND_SELF" }, 400));

    const { result, args } = renderFriends();
    await waitFor(() => expect(result.current.friends).not.toBeNull());

    await act(async () => {
      await result.current.addFriendByEmail("me@example.com").catch(() => {});
    });

    expect(args.translate).toHaveBeenCalledWith("friends.selfError");
    expect(args.showError).toHaveBeenCalledWith("friends.selfError");
  });

  it("sends addFriendByEmail as a POST and updates the list", async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ friends: [], incoming: [], outgoing: [] }))
      .mockResolvedValueOnce(
        jsonResponse({
          friends: [],
          incoming: [],
          outgoing: [{ id: "r1", status: "pending", direction: "outgoing", user: { id: "u1", name: "Sam" } }],
        }),
      );

    const { result } = renderFriends();
    await waitFor(() => expect(result.current.friends).not.toBeNull());

    await act(async () => {
      await result.current.addFriendByEmail("sam@example.com");
    });

    const [url, init] = fetchMock.mock.calls[1];
    expect(url).toBe("/api/friends/requests");
    expect(init?.method).toBe("POST");
    expect(init?.body).toBe(JSON.stringify({ email: "sam@example.com" }));
    expect(result.current.friends?.outgoing).toHaveLength(1);
    expect(result.current.busy).toBe(false);
  });
});
});

describe("useFriends (part 2)", () => {
const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

const deferred = <T,>() => {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
};

describe("useFriends branches", () => {
const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });

afterEach(() => {
    vi.unstubAllGlobals();
  });

const baseArgs = (overrides: Partial<Parameters<typeof useFriends>[0]> = {}) => ({
    authenticated: true,
    view: "friends" as const,
    inviteCode: null as string | null,
    selfCode: null as string | null,
    showError: vi.fn(),
    translate: vi.fn((key: string) => key),
    ...overrides,
  });

it("handles non-array payloads, 401 loads and signed-out renders", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ friends: "bad", incoming: 5, outgoing: null }));
    const { result } = renderHook(() => useFriends(baseArgs()));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.friends).toEqual({ friends: [], incoming: [], outgoing: [] });

    fetchMock.mockResolvedValueOnce(jsonResponse({ error: "Unauthorized" }, 401));
    const unauthorizedArgs = baseArgs();
    const second = renderHook(() => useFriends(unauthorizedArgs));
    await waitFor(() => expect(second.result.current.loading).toBe(false));
    expect(second.result.current.friends).toEqual({ friends: [], incoming: [], outgoing: [] });
    expect(unauthorizedArgs.showError).not.toHaveBeenCalled();
  });

it("skips every request while signed out and returns null from refresh", async () => {
    const args = baseArgs({ authenticated: false, inviteCode: "CODE1" });
    const { result } = renderHook(() => useFriends(args));
    expect(fetchMock).not.toHaveBeenCalled();
    await act(async () => {
      expect(await result.current.refresh()).toBeNull();
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

it("does not reload when the user leaves the friends view after the first load", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ friends: [], incoming: [], outgoing: [] }));
    const args = baseArgs();
    const { result, rerender } = renderHook(({ a }) => useFriends(a), { initialProps: { a: args } });
    await waitFor(() => expect(result.current.friends).not.toBeNull());
    expect(fetchMock).toHaveBeenCalledTimes(1);

    rerender({ a: { ...args, view: "home" } });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

it("refreshes the list and maps refresh errors, including 401", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ friends: [], incoming: [], outgoing: [] }));
    const args = baseArgs();
    const { result } = renderHook(() => useFriends(args));
    await waitFor(() => expect(result.current.friends).not.toBeNull());

    fetchMock.mockResolvedValueOnce(
      jsonResponse({
        friends: [{ id: "f1", status: "accepted", direction: "outgoing", user: { id: "u1", name: "Alex" } }],
        incoming: [],
        outgoing: [],
      }),
    );
    await act(async () => {
      await result.current.refresh();
    });
    expect(result.current.friends?.friends).toHaveLength(1);

    fetchMock.mockResolvedValueOnce(jsonResponse({ error: "exists", code: "FRIEND_EXISTS" }, 400));
    await act(async () => {
      expect(await result.current.refresh()).toBeNull();
    });
    expect(args.showError).toHaveBeenCalledWith("friends.exists");

    vi.mocked(args.showError).mockClear();
    fetchMock.mockResolvedValueOnce(jsonResponse({ error: "Unauthorized" }, 401));
    await act(async () => {
      expect(await result.current.refresh()).toBeNull();
    });
    expect(args.showError).not.toHaveBeenCalled();
  });

it("reports action errors: coded error, empty message fallback and plain message", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ friends: [], incoming: [], outgoing: [] }));
    const args = baseArgs();
    const { result } = renderHook(() => useFriends(args));
    await waitFor(() => expect(result.current.friends).not.toBeNull());

    fetchMock.mockResolvedValueOnce(jsonResponse({ error: "exists", code: "FRIEND_EXISTS" }, 400));
    await act(async () => {
      await result.current.addFriendByEmail("sam@example.com").catch(() => {});
    });
    expect(args.translate).toHaveBeenCalledWith("friends.exists");

    fetchMock.mockRejectedValueOnce(new Error(""));
    await act(async () => {
      await result.current.addFriendByCode("ABC").catch(() => {});
    });
    expect(args.translate).toHaveBeenCalledWith("friends.addError");
    expect(args.showError).toHaveBeenCalledWith("friends.addError");

    fetchMock.mockRejectedValueOnce(new Error("Network down"));
    await act(async () => {
      await result.current.addFriendByEmail("sam@example.com").catch(() => {});
    });
    expect(args.showError).toHaveBeenLastCalledWith("Network down");
  });

it("keeps the list when an action returns no payload, and covers the clear and request actions", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ friends: [], incoming: [], outgoing: [] }));
    const args = baseArgs();
    const { result } = renderHook(() => useFriends(args));
    await waitFor(() => expect(result.current.friends).not.toBeNull());

    fetchMock.mockResolvedValueOnce(jsonResponse(null));
    await act(async () => {
      await result.current.acceptRequest("r1");
    });
    expect(result.current.friends).toEqual({ friends: [], incoming: [], outgoing: [] });

    const updated = {
      friends: [{ id: "f1", status: "accepted", direction: "outgoing", user: { id: "u1", name: "Alex" } }],
      incoming: [],
      outgoing: [],
    };
    fetchMock
      .mockResolvedValueOnce(jsonResponse(updated))
      .mockResolvedValueOnce(jsonResponse({ friends: [], incoming: [], outgoing: [] }))
      .mockResolvedValueOnce(jsonResponse({ friends: [], incoming: [], outgoing: [] }));
    await act(async () => {
      await result.current.cancelRequest("r1");
      await result.current.remove("f1");
      await result.current.acceptRequest("r2");
    });

    act(() => {
      result.current.clearSearch();
      result.current.clearInvite();
      result.current.clearFriends();
    });
    expect(result.current.friends).toEqual({ friends: [], incoming: [], outgoing: [] });
  });

it("searches friends: self guard, found profile, no-argument lookup and failure", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ friends: [], incoming: [], outgoing: [] }));
    const args = baseArgs({ selfCode: "ME123" });
    const { result } = renderHook(() => useFriends(args));
    await waitFor(() => expect(result.current.friends).not.toBeNull());

    let selfResult: unknown = "unset";
    await act(async () => {
      selfResult = await result.current.searchFriend({ code: " me123 " });
    });
    expect(selfResult).toBeNull();
    expect(args.showError).toHaveBeenCalledWith("friends.selfError");
    expect(fetchMock).toHaveBeenCalledTimes(1);

    fetchMock.mockResolvedValueOnce(jsonResponse({ user: { id: "u9", name: "Sam" } }));
    await act(async () => {
      selfResult = await result.current.searchFriend({ email: "sam@example.com" });
    });
    expect(selfResult).toEqual({ id: "u9", name: "Sam" });
    expect(result.current.searchResult).toEqual({ id: "u9", name: "Sam" });

    fetchMock.mockResolvedValueOnce(jsonResponse({}));
    await act(async () => {
      selfResult = await result.current.searchFriend();
    });
    expect(selfResult).toBeNull();
    expect(args.showError).toHaveBeenLastCalledWith("friends.notFound");

    fetchMock.mockRejectedValueOnce(new Error("Offline"));
    await act(async () => {
      await expect(result.current.searchFriend({ email: "x@example.com" })).rejects.toThrow("Offline");
    });
    expect(args.showError).toHaveBeenLastCalledWith("Offline");
  });

it("handles invite lookups: found, repeated code, missing and failure", async () => {
    fetchMock.mockImplementation((input) => {
      const url = String(input);
      if (url.includes("/friends/lookup")) {
        return Promise.resolve(jsonResponse({ user: { id: "u9", name: "Sam" } }));
      }
      return Promise.resolve(jsonResponse({ friends: [], incoming: [], outgoing: [] }));
    });
    const args = baseArgs({ inviteCode: "CODE1" });
    const { result, rerender } = renderHook(({ a }) => useFriends(a), { initialProps: { a: args } });
    await waitFor(() => expect(result.current.invite?.status).toBe("found"));
    expect(fetchMock).toHaveBeenCalledTimes(2);

    rerender({ a: { ...args, view: "home", translate: vi.fn((key: string) => key) } });
    await waitFor(() => expect(result.current.invite?.status).toBe("found"));
    expect(fetchMock).toHaveBeenCalledTimes(2);

    fetchMock.mockImplementation((input) => {
      const url = String(input);
      if (url.includes("/friends/lookup")) return Promise.resolve(jsonResponse({}));
      return Promise.resolve(jsonResponse({ friends: [], incoming: [], outgoing: [] }));
    });
    const missingArgs = baseArgs({ inviteCode: "CODE2" });
    const missing = renderHook(() => useFriends(missingArgs));
    await waitFor(() => expect(missing.result.current.invite?.status).toBe("missing"));
    expect(missingArgs.showError).toHaveBeenCalledWith("friends.inviteMissing");

    fetchMock.mockImplementation((input) => {
      const url = String(input);
      if (url.includes("/friends/lookup")) return Promise.reject(new Error("Offline"));
      return Promise.resolve(jsonResponse({ friends: [], incoming: [], outgoing: [] }));
    });
    const failedArgs = baseArgs({ inviteCode: "CODE3" });
    const failed = renderHook(() => useFriends(failedArgs));
    await waitFor(() => expect(failed.result.current.invite?.status).toBe("missing"));
    expect(failedArgs.showError).toHaveBeenCalledWith("friends.inviteMissing");
  });

it("ignores load and invite results that land after unmount", async () => {
    const load = deferred<Response>();
    fetchMock.mockReturnValueOnce(load.promise);
    const first = renderHook(() => useFriends(baseArgs()));
    first.unmount();
    await act(async () => {
      load.resolve(jsonResponse({ friends: [], incoming: [], outgoing: [] }));
    });

    const failedLoad = deferred<Response>();
    fetchMock.mockReturnValueOnce(failedLoad.promise);
    const second = renderHook(() => useFriends(baseArgs()));
    second.unmount();
    await act(async () => {
      failedLoad.reject(new Error("Late failure"));
    });

    const invite = deferred<Response>();
    fetchMock.mockImplementation((input) => {
      const url = String(input);
      if (url.includes("/friends/lookup")) return invite.promise;
      return Promise.resolve(jsonResponse({ friends: [], incoming: [], outgoing: [] }));
    });
    const thirdArgs = baseArgs({ inviteCode: "CODE9" });
    const third = renderHook(() => useFriends(thirdArgs));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(4));
    third.unmount();
    await act(async () => {
      invite.resolve(jsonResponse({ user: null }));
    });

    const inviteFail = deferred<Response>();
    fetchMock.mockImplementation((input) => {
      const url = String(input);
      if (url.includes("/friends/lookup")) return inviteFail.promise;
      return Promise.resolve(jsonResponse({ friends: [], incoming: [], outgoing: [] }));
    });
    const fourthArgs = baseArgs({ inviteCode: "CODE10" });
    const fourth = renderHook(() => useFriends(fourthArgs));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(6));
    fourth.unmount();
    await act(async () => {
      inviteFail.reject(new Error("Late invite failure"));
    });
  });
  });
});
