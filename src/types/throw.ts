import type { ThrowType } from "../lib/throwItems"

export type { ThrowType } from "../lib/throwItems"

/** One throw request: who gets it, which item, and the elements it flies between. */
export type ThrowRequest = {
  toUser: { id: string } | null | undefined
  type: ThrowType
  /** How many items to send (1 to MAX_THROW_COUNT). Defaults to 1. */
  count?: number
  source?: string
  matchId?: string | null
  fromEl?: HTMLElement | null
  toEl?: HTMLElement | null
}
