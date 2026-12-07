import { request } from "./client"

import type { PkMatch, PkReadyPayload } from "../../types/pk"
import type { PointsState } from "../../types/points"
import type { FriendsState, SocialProfile } from "../../types/social"

/** An id as either spelling the app passes around (route params are strings). */
type Id = string | number

/** A throw event as the overlay sends it. */
export type ThrowPayload = {
  toUserId: string
  type: string
  count: number
  source?: string
  matchId?: string | null
}

/** The success envelope the write endpoints return when there is no payload. */
type Ok = { ok: boolean }

// --- Friends (email / QR-code invites) ---

export const fetchFriends = (): Promise<FriendsState> =>
  request<FriendsState>("/friends")

// Accepts either a friend code (string or { code }) or { email } for search.
export const lookupFriend = (value: string | { email?: string; code?: string } | null | undefined): Promise<{ user?: SocialProfile | null }> => {
  const query = typeof value === "string"
    ? `code=${encodeURIComponent(value)}`
    : value?.email
      ? `email=${encodeURIComponent(value.email)}`
      : `code=${encodeURIComponent(value?.code || "")}`
  return request<{ user?: SocialProfile | null }>(`/friends/lookup?${query}`)
}

export const addFriend = ({ email, code }: { email?: string; code?: string } = {}): Promise<FriendsState> =>
  request<FriendsState>("/friends/requests", { method: "POST", body: { email, code } })

export const acceptFriendRequest = (id: Id): Promise<FriendsState> =>
  request<FriendsState>(`/friends/requests/${encodeURIComponent(id)}/accept`, { method: "POST" })

export const removeFriendRequest = (id: Id): Promise<FriendsState> =>
  request<FriendsState>(`/friends/requests/${encodeURIComponent(id)}`, { method: "DELETE" })

export const removeFriend = (id: Id): Promise<FriendsState> =>
  request<FriendsState>(`/friends/${encodeURIComponent(id)}`, { method: "DELETE" })

// --- PK challenges, throw effects and realtime tickets ---

export const fetchPkMatches = (): Promise<{ matches: PkMatch[] }> =>
  request<{ matches: PkMatch[] }>("/pk/matches")

export const fetchPkMatch = (matchId: Id): Promise<{ match: PkMatch }> =>
  request<{ match: PkMatch }>(`/pk/matches/${encodeURIComponent(matchId)}`)

export const createPkMatch = (friendId: Id): Promise<{ match: PkMatch }> =>
  request<{ match: PkMatch }>("/pk/matches", { method: "POST", body: { friendId } })

export const respondPkMatch = (matchId: Id, accept: boolean): Promise<{ match: PkMatch | null }> =>
  request<{ match: PkMatch | null }>(`/pk/matches/${encodeURIComponent(matchId)}/respond`, { method: "POST", body: { accept } })

export const cancelPkMatch = (matchId: Id): Promise<{ match: PkMatch | null }> =>
  request<{ match: PkMatch | null }>(`/pk/matches/${encodeURIComponent(matchId)}/cancel`, { method: "POST" })

export const proposePkExercise = (matchId: Id, exerciseId: Id): Promise<{ match: PkMatch }> =>
  request<{ match: PkMatch }>(`/pk/matches/${encodeURIComponent(matchId)}/exercises`, { method: "POST", body: { exerciseId } })

export const respondPkExercise = (matchId: Id, proposalId: Id, approve: boolean): Promise<{ match: PkMatch }> =>
  request<{ match: PkMatch }>(`/pk/matches/${encodeURIComponent(matchId)}/exercises/${encodeURIComponent(proposalId)}/respond`, { method: "POST", body: { approve } })

export const readyPkMatch = (matchId: Id): Promise<PkReadyPayload> =>
  request<PkReadyPayload>(`/pk/matches/${encodeURIComponent(matchId)}/ready`, { method: "POST" })

export const deletePkMatch = (matchId: Id): Promise<Ok> =>
  request<Ok>(`/pk/matches/${encodeURIComponent(matchId)}`, { method: "DELETE" })

export const finishPkMatch = (matchId: Id, sessionId: string): Promise<{ match: PkMatch }> =>
  request<{ match: PkMatch }>(`/pk/matches/${encodeURIComponent(matchId)}/finish`, { method: "POST", body: { sessionId } })

export const sendThrow = ({ toUserId, type, count, source, matchId }: ThrowPayload): Promise<{ throw: unknown }> =>
  request<{ throw: unknown }>("/throws", {
    method: "POST",
    body: { toUserId, type, count, source, matchId },
  })

export const fetchThrowInbox = (): Promise<{ throws: unknown[] }> =>
  request<{ throws: unknown[] }>("/throws/inbox")

export const markThrowPlayed = (throwId: Id): Promise<Ok> =>
  request<Ok>(`/throws/${encodeURIComponent(throwId)}/played`, { method: "POST" })

export const fetchPoints = (): Promise<PointsState> =>
  request<PointsState>("/points")

export const redeemShopItem = (type: string): Promise<PointsState> =>
  request<PointsState>("/points/redeem", { method: "POST", body: { type } })

export const getRealtimeTicket = (room: string): Promise<{ ticket: string }> =>
  request<{ ticket: string }>(`/realtime/ticket?room=${encodeURIComponent(room)}`)
