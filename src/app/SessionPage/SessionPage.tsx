import type { ReactNode } from "react"

import type { SetPatch } from "../../hooks/useSessionMutations"

import { WorkoutSessionView } from "../../components/organisms/index"
import { PlannerTemplate } from "../../components/templates/index"

import type { classifySets } from "../../lib/setValidation"
import type { resolveAlertSound } from "../../lib/timerAlert"

import type { EffortScaleMode, Session, SetLike, WeightUnit, WorkoutList } from "../../types/workout"

/** What the shell hands the live session page. */
export type SessionPageProps = {
  banner: ReactNode
  pageTitle: string
  list: WorkoutList | null
  session: Session | null
  effortScale: EffortScaleMode
  timerSound: ReturnType<typeof resolveAlertSound>
  timerVibrate: number | boolean
  timerFlash: number | boolean
  defaultWeightUnit: WeightUnit
  invalidSetIds: ReturnType<typeof classifySets>["invalidIds"]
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
  onFinish: (sessionId: string, setsOverride?: SetLike[] | null) => Promise<void>
  onBack: () => void
}

export const SessionPage = ({
  banner,
  pageTitle,
  list,
  session,
  effortScale,
  timerSound,
  timerVibrate,
  timerFlash,
  defaultWeightUnit,
  invalidSetIds,
  onLogSet,
  onUpdateSet,
  onDeleteSet,
  onFinish,
  onBack,
}: SessionPageProps) => {
  // The router only renders this view with a live session (see viewKeyFor).
  if (!list || !session) return null

  return (
  <PlannerTemplate
    banner={banner}
    pageTitle={pageTitle}
    main={
      <WorkoutSessionView
        list={list}
        session={session}
        effortScale={effortScale}
        timerSound={timerSound}
        timerVibrate={timerVibrate}
        timerFlash={timerFlash}
        defaultWeightUnit={defaultWeightUnit}
        invalidSetIds={invalidSetIds}
        onLogSet={onLogSet}
        onUpdateSet={onUpdateSet}
        onDeleteSet={onDeleteSet}
        onFinish={onFinish}
        onBack={onBack}
      />
    }
  />
  )
}