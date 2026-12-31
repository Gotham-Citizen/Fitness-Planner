// React
import { useCallback, useMemo, useRef, useState } from "react"

// Components
import { clampIndex, MAX_EXERCISES } from "./sessionModel"
import type { RestTimerApi, UseWorkoutSessionArgs } from "./sessionTypes"
import { useSetDrafts } from "./useSetDrafts"

// Utils
import { normalizeEffortScale } from "../../../lib/index"

import type { Exercise, WorkoutSet } from "../../../types/index"

/** The movement a running rest timer belongs to, captured when it starts. */
type RestOwner = {
  id: string | number
  secs?: number | null
  enabled?: boolean | null
}

/**
 * Per-exercise progress for an active session, keyed by exercise id rather than
 * by index so hopping around the list cannot strand a half-logged set behind
 * you. Also owns the rest timer's owner and API registration, which outlives
 * the movement that started the countdown.
 */
export const useWorkoutSession = ({
  list,
  session,
  effortScale,
  defaultWeightUnit = "kg",
  onLogSet,
  onUpdateSet,
  onDeleteSet,
  invalidSetIds,
}: UseWorkoutSessionArgs) => {
  const userScale = normalizeEffortScale(effortScale)
  const timerApis = useRef<Record<string, RestTimerApi | undefined>>({})
  // The visible RestTimer can outlive the movement that started it: navigating
  // to another movement leaves the countdown running, so remember its owner.
  // State drives rendering; the ref mirror lets synchronous timer callbacks
  // read the owner immediately after it changes.
  const [restOwner, setRestOwner] = useState<RestOwner | null>(null)
  const restOwnerRef = useRef<RestOwner | null>(null)
  const invalidIds = useMemo(() => new Set(invalidSetIds || []), [invalidSetIds])

  const exercises = list.exercises || []
  const lastIndex = Math.max(0, exercises.length - 1)

  // Tracks per exercise whether the latest set is still open (being performed).
  // Finished state is purely local: reloads and pre-existing sets count as finished.
  const [openEx, setOpenEx] = useState<Record<string, boolean>>({})
  // Tracks per exercise whether a rest timer is currently running. While resting,
  // the Finish/Add button for that exercise is hidden.
  const [restingEx, setRestingEx] = useState<Record<string, boolean>>({})
  // Which set's RIR bottom-sheet is open (set id or null).
  const [rirSheetSetId, setRirSheetSetId] = useState<string | null>(null)
  const [currentIndex, setCurrentIndex] = useState(0)

  const {
    weightDrafts,
    repDrafts,
    repsFor,
    commitReps,
    flushRepDrafts,
    handleSetChange,
    draftWeight,
    commitWeight,
    handleToggleUnit,
  } = useSetDrafts({ session, onUpdateSet, userScale })

  // The session can run alongside a list that changes (an exercise removed
  // elsewhere, or an empty list), so the index is always clamped on read.
  const activeIndex = clampIndex(currentIndex, Math.min(lastIndex, MAX_EXERCISES - 1))
  const current = exercises[activeIndex]
  // Captured per render so the timer API is registered/unregistered under a
  // stable id, even when the owner changes while it is running.
  const timerOwnerId = restOwner?.id ?? current?.id

  const setsByExercise = useMemo(() => {
    const grouped: Record<string, WorkoutSet[]> = {}
    for (const s of session.sets || []) {
      if (!grouped[s.exercise_id]) grouped[s.exercise_id] = []
      grouped[s.exercise_id].push(s)
    }
    return grouped
  }, [session.sets])

  const setReady = useCallback((exerciseId: string | number) => {
    setOpenEx((prev) => {
      if (!prev[exerciseId]) return prev
      const next = { ...prev }
      delete next[exerciseId]
      return next
    })
    setRestingEx((prev) => {
      if (!prev[exerciseId]) return prev
      const next = { ...prev }
      delete next[exerciseId]
      return next
    })
  }, [])

  const setResting = useCallback((exerciseId: string | number) => {
    setRestingEx((prev) => (prev[exerciseId] ? prev : { ...prev, [exerciseId]: true }))
  }, [])

  // Navigation is independent of the rest timer: the countdown keeps running
  // and stays bound to the exercise that started it.
  const navigateTo = useCallback((index: number) => {
    setCurrentIndex(clampIndex(index, lastIndex))
  }, [lastIndex])

  // Only one RestTimer is mounted at a time, so its API may be registered
  // under the previous movement while a new timer is being started.
  const activeTimerApi = () => timerApis.current[restOwnerRef.current?.id ?? current?.id]
    ?? Object.values(timerApis.current)[0]

  const rememberRestOwner = (owner: RestOwner) => {
    restOwnerRef.current = owner
    setRestOwner(owner)
  }

  const clearRestOwner = () => {
    restOwnerRef.current = null
    setRestOwner(null)
  }

  const handleAddSet = useCallback(
    async (exerciseId: string) => {
      const existing = setsByExercise[exerciseId] || []
      // Open the new set before the write lands, so the button flips at once.
      setOpenEx((prev) => ({ ...prev, [exerciseId]: true }))
      const updated = await onLogSet(session.id, exerciseId, existing.length + 1, null, null, defaultWeightUnit, null, userScale)
      if (updated) return
      setOpenEx((prev) => {
        const next = { ...prev }
        delete next[exerciseId]
        return next
      })
    },
    [defaultWeightUnit, onLogSet, setsByExercise, session.id, userScale],
  )

  const handleDuplicateSet = useCallback(
    async (exerciseId: string) => {
      const existing = setsByExercise[exerciseId] || []
      const last = existing[existing.length - 1]
      if (!last) {
        await handleAddSet(exerciseId)
        return
      }
      const reps = repsFor(last)
      if (last.id in repDrafts) commitReps(last.id)
      setOpenEx((prev) => ({ ...prev, [exerciseId]: true }))
      const updated = await onLogSet(session.id, exerciseId, existing.length + 1, reps, last.weight ?? null, last.weight_unit || "kg", last.rir ?? null, userScale)
      if (updated) return
      setOpenEx((prev) => {
        const next = { ...prev }
        delete next[exerciseId]
        return next
      })
    },
    [commitReps, handleAddSet, onLogSet, repDrafts, repsFor, setsByExercise, session.id, userScale],
  )

  const handleFinishSet = (exerciseId: string | number) => {
    const ex = exercises.find((e: Exercise) => e.id === exerciseId)
    rememberRestOwner({ id: exerciseId, secs: ex?.restSecs, enabled: ex?.restEnabled })
    const started = activeTimerApi()?.start?.({ secs: ex?.restSecs, enabled: ex?.restEnabled }) === true
    // Timer off (or unavailable): next set is available immediately.
    if (!started) {
      clearRestOwner()
      setReady(exerciseId)
    } else setResting(exerciseId)
  }

  // Tapping Next with an unfinished set is treated as finishing that set:
  // the rest timer starts and keeps running on the next movement.
  const handleNext = () => {
    if (openEx[current.id] && !restingEx[current.id]) handleFinishSet(current.id)
    navigateTo(activeIndex + 1)
  }

  const handleDeleteSet = async (exerciseId: string | number, setId: string) => {
    const ownerId = restOwnerRef.current?.id ?? exerciseId
    const updated = await onDeleteSet(session.id, setId)
    if (!updated) return
    try {
      activeTimerApi()?.stop?.()
    } catch {
      // ignore
    }
    clearRestOwner()
    setReady(exerciseId)
    if (ownerId !== exerciseId) setReady(ownerId)
  }

  const rirSheetSet = rirSheetSetId == null
    ? null
    : session.sets.find((s) => s.id === rirSheetSetId) || null

  const handleRestFinish = () => {
    const ownerId = restOwnerRef.current?.id
    clearRestOwner()
    if (ownerId) setReady(ownerId)
  }

  const handleRestStart = () => {
    const ownerId = restOwnerRef.current?.id
    if (ownerId) setResting(ownerId)
  }

  const registerTimerApi = (api: RestTimerApi | null | undefined) => {
    if (api && timerOwnerId != null) timerApis.current[timerOwnerId] = api
    else delete timerApis.current[timerOwnerId]
  }

  return {
    userScale,
    restOwner,
    invalidIds,
    exercises,
    lastIndex,
    activeIndex,
    current,
    exSets: current ? setsByExercise[current.id] || [] : [],
    timerOwnerId,
    openEx,
    restingEx,
    weightDrafts,
    repDrafts,
    setRirSheetSetId,
    rirSheetSet,
    navigateTo,
    handleAddSet,
    handleDuplicateSet,
    handleFinishSet,
    handleNext,
    handleDeleteSet,
    handleSetChange,
    commitWeight,
    commitReps,
    draftWeight,
    flushRepDrafts,
    handleToggleUnit,
    handleRestFinish,
    handleRestStart,
    registerTimerApi,
  }
}
