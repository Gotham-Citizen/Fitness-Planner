// Wire types for the REST API.
//
// These mirror the mappers in server/db.js (`toUser`, `toExerciseSummary`,
// `toExercise`, `toListExercise`, `getWorkoutList`, `toSessionDetail`,
// `toSet`, `toWeighIn`, `toThrow`, `listFriendships`, `getPointsState`) as they
// exist today. Until server/db.ts is typed (Phase 7 of the migration) this file
// is the single written record of the payload shape, so keep it in step with
// the SQL in server/sql/schema.sql when a column is added.
//
// Field casing is deliberately NOT normalised: the catalog rows carry the raw
// snake_case column names (`gif_url`, `muscle_group`, `secondary_muscles`)
// while session/list payloads are camelCase. Pretending otherwise here would
// hide real bugs from callers.

import type {
  EffortScale,
  Gender,
  MemeMode,
  SetRuleInput,
  ThemeId,
  WeightUnit,
} from "../../shared/types.js"

/** UI languages the app ships translations for. */
export type Language = "en" | "zh" | "es"

// --- Auth / account -------------------------------------------------------

/** Rotation entry in a user's weekly schedule. */
export type ScheduleEntry = { type: "rest" } | { type: "workout"; listId: string }

/** Plan/schedule blob stored on the account (validated by normalizeSchedule). */
export interface Schedule {
  weekStartsOn: number
  mode: "fixed" | "rotation"
  fixed?: Record<string, string>
  rotation?: ScheduleEntry[]
  rotationStartedAt?: string
}

/** Registration questionnaire answers — free-form JSON, validated per key. */
export type QuestionnaireAnswers = Record<string, unknown>

/** The account object every authenticated response carries. */
export interface User {
  id: string
  email: string
  name: string | null
  createdAt: string
  gender: Gender | null
  bodyweight: number | null
  bodyweightUnit: WeightUnit
  unit: WeightUnit
  targetWeight: number | null
  effortScale: EffortScale
  language: Language
  questionnaire: QuestionnaireAnswers | null
  questionnaireUpdatedAt: string | null
  schedule: Schedule | null
  timerSound: string
  /** Stored as SQLite integers, exposed as 0/1 flags. */
  timerPlaySound: 0 | 1
  timerVibrate: 0 | 1
  timerFlash: 0 | 1
  showMuscleBubbles: 0 | 1
  memeMode: MemeMode
  theme: ThemeId
  friendCode: string | null
}

/** Fields PUT /auth/profile accepts; every one is optional. */
export interface UpdateProfileInput {
  email?: string
  gender?: Gender | null
  name?: string | null
  bodyweight?: number | null
  bodyweightUnit?: WeightUnit
  unit?: WeightUnit
  effortScale?: EffortScale
  timerSound?: string
  timerPlaySound?: 0 | 1
  timerVibrate?: 0 | 1
  timerFlash?: 0 | 1
  showMuscleBubbles?: 0 | 1
  memeMode?: MemeMode
  theme?: ThemeId
  language?: Language
  schedule?: Schedule | null
}

/** Minimal identity the API proves before a full profile is loaded. */
export interface AuthUser {
  id: string
  name?: string | null
  email?: string
  friendCode?: string | null
  gender?: Gender | null
}

// --- Exercises ------------------------------------------------------------

/** Localized instruction bodies keyed by language (`en`/`zh`/`es`). */
export type Instructions = Record<string, string[]>

/** Compact catalog row: the library list never loads instruction bodies. */
export interface ExerciseSummary {
  id: string
  name: string
  nameZh: string | null
  nameEs: string | null
  namePinyin: string | null
  nameInitials: string | null
  category: string
  target: string
  equipment: string
  muscle_group: string | null
  secondary_muscles: string[]
  image: string | null
  gif_url: string | null
  difficulty: number
  user_id: string | null
}

/** Full catalog row, fetched when a movement detail opens. */
export interface Exercise extends ExerciseSummary {
  instructions: Instructions
  instruction_steps: Instructions
}

/** One page of the paginated catalog. */
export interface ExercisePage {
  items: ExerciseSummary[]
  total: number
  hasMore: boolean
}

/** Filters accepted by GET /api/exercises. */
export interface ExercisePageParams {
  target?: string
  category?: string
  equipment?: string
  difficulty?: string | number
  sort?: string
  lang?: string
  custom?: boolean
  limit?: number
  offset?: number
}

/** Body of POST /api/exercises. */
export interface CreateExerciseInput {
  name: string
  category: string
  target: string
  equipment: string
  gifUrl?: string | null
  instructionSteps?: Instructions
  instructions?: Instructions
  instructionsLang?: Language
}

/** Fields PUT /api/exercises/:id accepts. */
export type UpdateExerciseInput = Partial<CreateExerciseInput> & Record<string, unknown>

/** Response of POST /api/media (custom GIF upload). */
export interface MediaUpload {
  id: string
  /** Absolute URL, present when PUBLIC_API_ORIGIN is configured. */
  url?: string
}

// --- Workout lists --------------------------------------------------------

/** A list row plus its prescription for one movement. */
export interface WorkoutListExercise {
  id: string
  name: string
  nameZh: string | null
  nameEs: string | null
  namePinyin: string | null
  nameInitials: string | null
  category: string
  target: string
  equipment: string
  image: string | null
  gif_url: string | null
  restSecs: number
  restEnabled: boolean
  rirEnabled: boolean
  prescribedSets: number | null
  prescribedReps: string | null
  secondary_muscles: string[]
  instructions: Instructions
  instruction_steps: Instructions
  difficulty: number
}

/** A saved workout list. */
export interface WorkoutList {
  id: string
  name: string
  userId: string
  createdAt: string
  exercises: WorkoutListExercise[]
}

/** Per-movement settings sent with a prescription. */
export interface ExercisePrescription {
  restSecs?: number
  prescribedSets?: number
  prescribedReps?: string
}

// --- Sessions -------------------------------------------------------------

/** A logged set. D1 rows are snake_case; toSet() adds the camelCase scale. */
export interface SessionSet extends SetRuleInput {
  id: string
  session_id?: string
  sessionId?: string
  exercise_id?: string
  exerciseId?: string
  set_number?: number
  setNumber?: number
  reps?: number | null
  weight?: number | null
  weight_unit?: WeightUnit
  weightUnit?: WeightUnit
  rir?: number | null
  effort_scale?: "rir" | "rpe"
  effortScale?: "rir" | "rpe"
}

/** A session with all of its sets. */
export interface WorkoutSession {
  id: string
  listId: string
  listName: string | null
  startedAt: string
  completedAt: string | null
  bodyweight: number | null
  bodyweightUnit: WeightUnit
  sets: SessionSet[]
}

/** Body of POST /api/sessions/:id/sets. */
export interface LogSetInput {
  exerciseId: string
  reps: number
  weight: number | null
  weightUnit: WeightUnit
  rir?: number | null
  effortScale?: EffortScale
}

// --- Bodyweight journal ---------------------------------------------------

/** One weigh-in. */
export interface WeighIn {
  id: string
  weight: number
  unit: WeightUnit
  loggedAt: string
}

// --- Friends --------------------------------------------------------------

/** The other side of a friendship row. */
export interface FriendUser {
  id: string
  name: string
  email: string
  gender: Gender | null
  friendCode: string | null
}

/** One friendship, from the caller's point of view. */
export interface Friendship {
  id: string
  status: "pending" | "accepted"
  direction: "incoming" | "outgoing"
  createdAt: string
  updatedAt: string
  user: FriendUser
}

/** GET /api/friends splits the rows the caller can see into three lists. */
export interface Friendships {
  friends: Friendship[]
  incoming: Friendship[]
  outgoing: Friendship[]
}

// --- PK matches, throws, points -------------------------------------------

/** An exercise one side proposed for a PK match. */
export interface PkProposal {
  id: string
  exerciseId: string
  name: string | null
  category: string | null
  equipment: string | null
  proposedBy: string
  status: string
  createdAt: string
  respondedAt: string | null
}

/** A participant's side of a PK match. */
export interface PkParticipant {
  userId: string
  status: string
  readyAt: string | null
  sessionId: string | null
  userName: string | null
  userEmail: string | null
  userGender: Gender | null
}

/** A head-to-head match. */
export interface PkMatch {
  id: string
  status: string
  createdAt: string
  startedAt: string | null
  finishedAt: string | null
  result: Record<string, unknown> | null
  participants: PkParticipant[]
  proposals: PkProposal[]
}

/** A thrown shop item sitting in the recipient's inbox. */
export interface Throw {
  id: string
  fromUserId: string
  toUserId: string
  fromName: string | null
  type: string
  count: number
  source: string | null
  matchId: string | null
  createdAt: string
  playedAt: string | null
}

/** Points balance plus today's earning flags. */
export interface PointsState {
  balance: number
  /** Inventory rows; shape owned by server/db.js listThrowItems(). */
  items: unknown[]
  costs: Record<string, number>
  today: { visitEarned: boolean; sessionEarned: boolean }
}

/** Body of POST /api/throws. */
export interface SendThrowInput {
  toUserId: string
  type: string
  count: number
  source?: string
  matchId?: string | null
}

/** Short-lived websocket ticket for a realtime room. */
export interface RealtimeTicket {
  ticket: string
  expiresAt?: string
  room?: string
}

// --- Errors ---------------------------------------------------------------

/** JSON body the API sends for a failed request. */
export interface ApiErrorBody {
  error?: string
  code?: string
  existing?: unknown
  incompleteCount?: number
  incompleteIds?: string[]
}
