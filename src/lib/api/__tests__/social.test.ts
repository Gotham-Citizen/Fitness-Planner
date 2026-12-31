import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { setCsrfToken } from "../client";
import { acceptFriendRequest, addFriend, cancelPkMatch, createPkMatch, deletePkMatch, fetchFriends, fetchPkMatch, fetchPkMatches, fetchPoints, fetchThrowInbox, finishPkMatch, getRealtimeTicket, lookupFriend, markThrowPlayed, proposePkExercise, readyPkMatch, redeemShopItem, removeFriend, removeFriendRequest, respondPkExercise, respondPkMatch, sendThrow } from "../social";

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  setCsrfToken(null);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const lastCall = () => fetchMock.mock.calls[fetchMock.mock.calls.length - 1];

describe("api social", () => {
it("calls friend endpoints", async () => {
    fetchMock.mockImplementation(async () => jsonResponse({}));
    await fetchFriends();
    await lookupFriend("fp-abc");
    await lookupFriend({ email: "a@b.com" });
    await lookupFriend({ code: "fp-xyz" });
    await lookupFriend(null);
    await addFriend({ email: "a@b.com" });
    await addFriend();
    await acceptFriendRequest("r1");
    await removeFriendRequest("r1");
    await removeFriend("f1");
    expect(fetchMock).toHaveBeenCalledTimes(10);
    expect(String(fetchMock.mock.calls[1][0])).toContain("code=fp-abc");
    expect(String(fetchMock.mock.calls[2][0])).toContain("email=a%40b.com");
    expect(String(fetchMock.mock.calls[4][0])).toContain("code=");
  });

it("calls PK, throw and points endpoints", async () => {
    fetchMock.mockImplementation(async () => jsonResponse({}));
    await fetchPkMatches();
    await fetchPkMatch("m1");
    await createPkMatch("f1");
    await respondPkMatch("m1", true);
    await cancelPkMatch("m1");
    await proposePkExercise("m1", 1);
    await respondPkExercise("m1", "p1", true);
    await readyPkMatch("m1");
    await deletePkMatch("m1");
    await finishPkMatch("m1", "s1");
    await sendThrow({ toUserId: "u1", type: "egg", count: 2 });
    await fetchThrowInbox();
    await markThrowPlayed("t1");
    await fetchPoints();
    await redeemShopItem("egg");
    await getRealtimeTicket("room 1");
    expect(fetchMock).toHaveBeenCalledTimes(16);
    expect(String(lastCall()[0])).toBe("/api/realtime/ticket?room=room%201");
  });
  });
