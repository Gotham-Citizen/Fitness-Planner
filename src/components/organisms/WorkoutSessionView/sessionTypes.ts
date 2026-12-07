// Types
import type { ReactNode } from "react"

import type { SetPatch } from "../../../hooks/useSessionMutations"

import type { resolveAlertSound } from "../../../lib/timerAlert"

import type { Exercise } from "../../../types/exercise"
import type {
  EffortScaleMode,
  Session,
  SetLike,
  WeightUnit,
  WorkoutList,
  WorkoutSet,
} from "../../../types/workout"

/** The three set mutations the live-session subtree calls back into. */
export type SessionSetActions = {
  onLogSet: (
    sessionId: string,
    exerciseId: string,
    setNumber: number,
    reps: number | null,
    weight: number | null,
    weightUnit: WeightUnit,
    rir?: number | null,
    scale?: EffortScaleMode,
  ) => Promise<Session | null>
  onUpdateSet: (sessionId: string, setId: string, patch: SetPatch) => Promise<Session | null>
  onDeleteSet: (sessionId: string, setId: string) => Promise<Session | null>
}

/** What `useSetDrafts` needs: the session, the set-update call and the scale. */
export type UseSetDraftsArgs = {
  session: Session
  onUpdateSet: SessionSetActions["onUpdateSet"]
  userScale: EffortScaleMode
}

/** What `useWorkoutSession` needs on top of the mutations. */
export type UseWorkoutSessionArgs = SessionSetActions & {
  list: WorkoutList
  session: Session
  effortScale: EffortScaleMode
  defaultWeightUnit?: WeightUnit
  invalidSetIds?: Array<string | number> | null
}

/** A mounted rest timer's imperative surface, as the hook registers it. */
export type RestTimerApi = {
  start?: (options?: { secs?: number | null; enabled?: boolean | null }) => boolean
  stop?: () => void
}

/** Typed drafts for one field per set id. */
export type DraftMap = Record<string, string>

/** A catalogue movement inside a running session, with its per-list settings. */
export type SessionExercise = Exercise & {
  restSecs?: number | null
  restEnabled?: boolean | null
  rirEnabled?: boolean | null
}

/** What the live session screen receives from the summary/finish flow. */
export type SessionViewProps = SessionSetActions & {
  banner?: ReactNode
  pageTitle?: string
  list: WorkoutList
  session: Session
  effortScale: EffortScaleMode
  timerSound: ReturnType<typeof resolveAlertSound>
  timerVibrate: number | boolean
  timerFlash: number | boolean
  defaultWeightUnit?: WeightUnit
  invalidSetIds?: Array<string | number> | null
  onFinish: (sessionId: string, setsOverride?: SetLike[] | null) => Promise<void>
  onBack: () => void
}

/** The set table plus rest timer for one movement. Pure presentation. */
export type SessionExerciseSetsProps = {
  exercise: SessionExercise
  timerExerciseId?: Exercise["id"] | null
  timerSecs?: number | null
  timerEnabled?: boolean | null
  sets: WorkoutSet[]
  userScale: EffortScaleMode
  timerSound: ReturnType<typeof resolveAlertSound>
  timerVibrate: number | boolean
  timerFlash: number | boolean
  invalidIds: Set<string | number>
  weightDrafts: DraftMap
  repDrafts: DraftMap
  resting: boolean
  open: boolean
  onAddSet: () => void
  onDuplicateSet: () => void
  onFinishSet: () => void
  onDeleteSet: (exerciseId: string | number, setId: string) => Promise<void>
  onSetChange: (setId: string, field: "reps" | "weight" | "rir", value: string | number | null, scale?: EffortScaleMode | null) => void
  onToggleUnit: (set: WorkoutSet) => void
  onCommitWeight: (setId: string) => void
  onWeightDraft: (setId: string, value: string) => void
  onCommitReps: (setId: string) => void
  onOpenRir: (setId: string) => void
  onRestFinish: () => void
  onRestStart: () => void
  onRestApi: (api: RestTimerApi | null | undefined) => void
}
