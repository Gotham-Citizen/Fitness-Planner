/**
 * A user's public profile, as the friend lookup and friendship endpoints
 * return it. The endpoints are additive, so unknown fields pass through.
 */
export type SocialProfile = {
  id: string
  name?: string | null
  email?: string | null
  gender?: "male" | "female" | null
  friendCode?: string | null
  code?: string
  status?: string
  [key: string]: unknown
}

/** How a friendship row relates to the current user. */
export type FriendDirection = "incoming" | "outgoing"

/** One friendship row: the pair id, its state, and the other user's profile. */
export type FriendshipEntry = {
  id: string
  /** "pending" until accepted. */
  status: string
  direction: FriendDirection
  createdAt?: string | null
  updatedAt?: string | null
  user: SocialProfile
}

/** Friends and pending requests, split by direction, as one snapshot. */
export type FriendsState = {
  friends: FriendshipEntry[]
  incoming: FriendshipEntry[]
  outgoing: FriendshipEntry[]
}

/** One row of the requests list. */
export type FriendRequestItem = FriendshipEntry

/** The lookup form's input: an email address or a friend code, never both. */
export type FriendContact = { email?: string; code?: string }

/** The destination of a thrown item, inside a match row. */
export type ThrowTargetUser = { id?: string | null; name?: string | null; email?: string | null }

/** One PK match as the friends and PK lists show it. */
export type FriendMatch = {
  id: string
  status?: string | null
  creatorId?: string | null
  opponent?: ThrowTargetUser | null
}
