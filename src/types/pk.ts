/**
 * PK match records as `getPkMatch` returns them. Both the list and the detail
 * screens read the same full shape.
 */
import type { Session, WorkoutList } from "./workout"

export type PkStatus =
  | "inviting"
  | "planning"
  | "waiting"
  | "active"
  | "finished"
  | "declined"
  | "cancelled"

/** The friend on the other side of the match (or a pending invitation). */
export interface PkOpponent {
  gender: "male" | "female" | null
  email: string
  id: string
  name: string
}

/** The signed-in user's own side of the match. */
export interface PkSelf {
  status: string
  finishedAt: string | null
  readyAt: string | null
  sessionId: string | null
}

export interface PkExercise {
  id: string
  exerciseId: string
  name: string
  category?: string
  equipment?: string
  proposedBy: string
}

export interface PkProposal {
  id: string
  exerciseId: string
  name: string
  status: string
  proposedBy: string
  [key: string]: unknown
}

/** Why an open invitation disappeared: withdrawn, declined, or ended by the server. */
export interface PkClosedReason {
  type: "cancelled" | "declined" | "ended"
  name?: string
}

/** One scored movement inside a lifter's side of a finished match. */
export type PkScoreExercise = {
  exerciseId: string
  name: string | null
  /** Rank table the benchmark was taken from. */
  tableKey: string
  benchmarkKg: number
  /** Best Epley estimate in the session, capped at the elite threshold. */
  estimated1RmKg: number
  volumeKg: number
  points: number
}

/** One lifter's side of the score, as the server's `scorePkMatch` returns it. */
export type PkScoreSide = {
  total: number
  durationMs: number
  totalVolumeKg: number
  timeFactor: number
  exercises: PkScoreExercise[]
}

/** The parsed result blob of a finished match. */
export type PkResult = {
  winnerId?: string | null
  /** Points per player id. */
  scores?: Record<string, number> | null
  /** Which tie-break decided the winner. */
  tieBreak?: "draw" | "score" | "duration" | "volume"
  /** Per-player detail (duration, volume, per-movement rows), keyed by id. */
  breakdown?: Record<string, PkScoreSide> | null
  /** Why a match ended without a result, e.g. "start-timeout". */
  reason?: string | null
}

/** What the ready endpoint returns: the match plus the session it opened. */
export type PkReadyPayload = {
  match: PkMatch
  session?: Session
  list?: WorkoutList
}

export interface PkMatch {
  id: string
  creatorId: string
  status: PkStatus
  createdAt: string
  startedAt: string | null
  finishedAt: string | null
  winnerId: string | null
  opponent: PkOpponent
  self: PkSelf
  exercises: PkExercise[]
  proposals: PkProposal[]
  /** Parsed `pk_matches.result`; the scores/winner appear once it finishes. */
  result: PkResult | null
}
