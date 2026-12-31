import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { useSocialFlow } from "../useSocialFlow";

import type {  PkMatch } from "../../types/index";

const socialArgs = (overrides: Record<string, unknown> = {}) => {
  const friends = {
    invite: null as { status: string; user?: unknown } | null,
    searchResult: null as unknown,
    friends: { incoming: [] as string[] },
    addFriendByCode: vi.fn(async () => undefined),
    searchFriend: vi.fn(async () => undefined),
    clearInvite: vi.fn(),
    clearSearch: vi.fn(),
    acceptRequest: vi.fn(),
    cancelRequest: vi.fn(),
    remove: vi.fn(),
  };
  const shop = {
    canThrow: vi.fn(() => true),
    spend: vi.fn(),
    refresh: vi.fn(async () => undefined),
  };
  const sendThrow = vi.fn(async () => undefined);
  return {
    friends,
    shop,
    sendThrow,
    args: {
      user: { id: "u1" },
      friends: friends as never,
      pkMatches: [] as PkMatch[],
      addFriendByCode: friends.addFriendByCode,
      searchFriend: friends.searchFriend,
      clearInvite: friends.clearInvite,
      clearSearch: friends.clearSearch,
      acceptRequest: friends.acceptRequest,
      cancelRequest: friends.cancelRequest,
      removeFriend: friends.remove,
      setView: vi.fn(),
      setFriendInviteCode: vi.fn(),
      shop: shop as never,
      sendThrow: sendThrow as never,
      throwBatchRef: { current: { used: 0, awaiting: 0, animating: 0 } },
      setThrowBusy: vi.fn(),
      showToast: vi.fn(),
      showError: vi.fn(),
      translate: vi.fn((key: string) => key),
      ...overrides,
    },
  };
};

describe("useSocialFlow", () => {
it("handles friend add, search, profile and requests", async () => {
    const { args, friends } = socialArgs();
    const { result, rerender } = renderHook((props) => useSocialFlow(props as never), { initialProps: args });
    await act(async () => {
      await result.current.handleAddFriend("CODE1");
      await result.current.handleAddFriend({ friendCode: "CODE2" });
      await result.current.handleAddFriend(null);
    });
    expect(friends.addFriendByCode).toHaveBeenCalledWith("CODE1");
    expect(friends.addFriendByCode).toHaveBeenCalledWith("CODE2");
    expect(friends.addFriendByCode).toHaveBeenCalledTimes(2);
    expect(friends.clearInvite).toHaveBeenCalled();
    expect(friends.clearSearch).toHaveBeenCalled();
    expect(args.setFriendInviteCode).toHaveBeenCalledWith(null);
    expect(args.setView).toHaveBeenCalledWith("friends");

    act(() => result.current.clearFriendProfile());
    await act(async () => {
      await result.current.handleSearchFriend({ code: "X" });
    });
    expect(friends.searchFriend).toHaveBeenCalledWith({ code: "X" });
    act(() => {
      result.current.handleAcceptFriend("r1");
      result.current.handleCancelFriendRequest("r2");
      result.current.handleRemoveFriend("r3");
    });
    expect(friends.acceptRequest).toHaveBeenCalledWith("r1");
    expect(friends.cancelRequest).toHaveBeenCalledWith("r2");
    expect(friends.remove).toHaveBeenCalledWith("r3");
    expect(result.current.friendProfile).toBeNull();

    friends.invite = { status: "found", user: { id: "u9" } };
    rerender({ ...args, friends: { ...friends, invite: friends.invite } as never });
    expect(result.current.friendProfile).toEqual({ id: "u9" });
    friends.invite = { status: "found" };
    rerender({ ...args, friends: { ...friends, invite: friends.invite } as never });
    expect(result.current.friendProfile).toBeNull();
    rerender({ ...args, friends: { ...friends, invite: { status: "pending" } } as never });
    expect(result.current.friendProfile).toBeNull();
  });

it("shows the alert for incoming requests and PK invitations", () => {
    const incoming = socialArgs();
    incoming.friends.friends.incoming = ["r1"];
    const { result } = renderHook(() => useSocialFlow(incoming.args as never));
    expect(result.current.hasSocialAlert).toBe(true);
    const ownInvite = socialArgs({ pkMatches: [{ status: "inviting", creatorId: "u1" }] });
    const second = renderHook(() => useSocialFlow(ownInvite.args as never));
    expect(second.result.current.hasSocialAlert).toBe(false);
    const otherInvite = socialArgs({ pkMatches: [{ status: "inviting", creatorId: "u2" }] });
    const third = renderHook(() => useSocialFlow(otherInvite.args as never));
    expect(third.result.current.hasSocialAlert).toBe(true);
    const guest = socialArgs({ user: null });
    const fourth = renderHook(() => useSocialFlow(guest.args as never));
    expect(fourth.result.current.hasSocialAlert).toBe(false);
  });

it("throws items with stock checks, errors and batch limits", async () => {
    const { args, shop, sendThrow } = socialArgs();
    const { result } = renderHook((props) => useSocialFlow(props as never), { initialProps: args });
    await act(async () => {
      await result.current.handleThrowTo({ toUser: undefined, type: "egg" } as never);
    });
    expect(args.showError).toHaveBeenCalledWith("throw.noTarget");

    shop.canThrow.mockReturnValueOnce(false);
    await act(async () => {
      await result.current.handleThrowTo({ toUser: { id: "u2" }, type: "egg" });
    });
    expect(args.showToast).toHaveBeenCalledWith("shop.insufficient.egg");

    await act(async () => {
      await result.current.handleThrowTo({ toUser: { id: "u2" }, type: "egg", count: 999 });
    });
    expect(sendThrow).toHaveBeenCalledWith({ toUser: { id: "u2" }, type: "egg", count: 20, source: "friend", matchId: null });
    expect(shop.spend).toHaveBeenCalledWith("egg", 20);
    expect(args.setThrowBusy).toHaveBeenLastCalledWith(false);

    const target = document.createElement("div");
    document.body.appendChild(target);
    await act(async () => {
      await result.current.handleThrowTo({ toUser: { id: "u2" }, type: "egg", toEl: target });
    });
    expect(target.querySelectorAll(".throw-stick")).toHaveLength(1);
    target.remove();

    const locked = socialArgs();
    locked.args.throwBatchRef.current.used = 20;
    const lockedHook = renderHook(() => useSocialFlow(locked.args as never));
    await act(async () => {
      await lockedHook.result.current.handleThrowTo({ toUser: { id: "u2" }, type: "egg" });
    });
    expect(locked.sendThrow).not.toHaveBeenCalled();

    const insufficient = socialArgs();
    insufficient.sendThrow.mockRejectedValueOnce({ code: "INSUFFICIENT_ITEMS" });
    const insufficientHook = renderHook(() => useSocialFlow(insufficient.args as never));
    await act(async () => {
      await insufficientHook.result.current.handleThrowTo({ toUser: { id: "u2" }, type: "egg" });
    });
    expect(insufficient.args.showToast).toHaveBeenCalledWith("shop.insufficient.egg");
    expect(insufficient.shop.refresh).toHaveBeenCalled();

    const failed = socialArgs();
    failed.sendThrow.mockRejectedValueOnce({ code: "THROW_BLOCKED" });
    const failedHook = renderHook(() => useSocialFlow(failed.args as never));
    await act(async () => {
      await failedHook.result.current.handleThrowTo({ toUser: { id: "u2" }, type: "egg" });
    });
    expect(failed.args.showError).toHaveBeenCalled();
  });
  });
