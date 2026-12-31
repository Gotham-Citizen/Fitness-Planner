// React
import { useRef } from "react"

import type { SessionSetter, ShowError, Translate } from "./types"

// Utils
import { deleteSet, logSet, updateSet } from "../lib/index"

import type { EffortScale, EffortScaleMode, Session, WeightUnit, WorkoutSet } from "../types/index"

/** The editable fields of one logged set. */
export type SetPatch = {
  reps?: number | null
  weight?: number | null
  weightUnit?: WeightUnit
  rir?: number | null
  scale?: EffortScaleMode
  effortScale?: EffortScaleMode
}

/** Everything the set-write queue needs from the app shell. */
export type SessionMutationsArgs = {
  activeSession?: Session | null
  setActiveSession: SessionSetter
  showError: ShowError
  translate: Translate
  effortScale?: EffortScaleMode | null
}

/**
 * Serializes every active-session write so a slower stale response cannot
 * overwrite a newer edit. A failed write blocks Finish until it is retried.
 */
export const useSessionMutations = ({
  activeSession,
  setActiveSession,
  showError,
  translate,
  effortScale,
}: SessionMutationsArgs) => {
  // Params / refs
  const sequenceRef = useRef(0)
  const pendingRef = useRef<Promise<unknown>>(Promise.resolve())
  const failedRef = useRef(new Set<string>())
  // Per-set edit tracking: the latest token, how many edits are in flight and
  // the confirmed values captured before the first in-flight edit. A failed
  // save rolls back only to that baseline, and only when no newer edit for the
  // same set is still pending, so concurrent taps cannot stale-overwrite.
  const updateCounterRef = useRef(0)
  const updateStateRef = useRef<{
    latest: Record<string, number>
    pending: Record<string, number>
    baseline: Record<string, Record<string, unknown>>
  }>({ latest: {}, pending: {}, baseline: {} })
  // Actions
  const commit = (key: string, run: () => Promise<Session | null>, errorKey: string): Promise<Session | null> => {
    const seq = ++sequenceRef.current
    // pendingRef always holds a caught promise, so it never rejects.
    const task = pendingRef.current.then(run)
    pendingRef.current = task.catch(() => undefined)

    return task.then(
      (updated) => {
        if (!updated) throw new Error("Session mutation returned no session")
        failedRef.current.delete(key)
        if (seq === sequenceRef.current) setActiveSession(updated)
        return updated
      },
      (err) => {
        failedRef.current.add(key)
        console.error(err)
        showError(translate(errorKey))
        return null
      },
    )
  }

  const reset = () => {
    sequenceRef.current += 1
    pendingRef.current = Promise.resolve()
    failedRef.current.clear()
    updateStateRef.current = { latest: {}, pending: {}, baseline: {} }
  }

  const handleLogSet = (
    sessionId: string,
    exerciseId: string,
    setNumber: number,
    reps: number | null,
    weight: number | null,
    weightUnit: WeightUnit,
    rir: number | null = null,
    scale?: EffortScaleMode,
  ) => {
    // "off" means the user rates nothing; the set keeps the default scale.
    const nextScale = scale === "off" ? undefined : scale ?? effortScale ?? "rir"
    const storedScale: EffortScale = nextScale && nextScale !== "off" ? nextScale : "rir"
    // Show the new row at once: the insert is a round trip, and waiting for it
    // made Add set feel stuck. The server reply swaps this row for the real one.
    const tempId = `pending-${Math.random().toString(36).slice(2)}`
    setActiveSession((prev) => prev?.id !== sessionId ? prev : {
      ...prev,
      sets: [
        ...(prev.sets || []),
        {
          id: tempId,
          session_id: sessionId,
          exercise_id: exerciseId,
          set_number: setNumber,
          reps,
          weight,
          weight_unit: weightUnit,
          rir,
          effort_scale: storedScale,
          effortScale: storedScale,
        },
      ],
    })
    const task = commit(
      `log:${sessionId}:${exerciseId}:${setNumber}`,
      () => logSet(
        sessionId, exerciseId, setNumber, reps, weight, weightUnit, rir,
        nextScale === "off" ? undefined : nextScale,
      ),
      "errors.logSet",
    )
    // A failed insert must not leave a row the server does not have.
    void task.then((updated) => {
      if (updated) return
      setActiveSession((prev) => prev ? {
        ...prev,
        sets: (prev.sets || []).filter((s) => s.id !== tempId),
      } : prev)
    }).catch(() => {})
    return task
  }

  const handleUpdateSet = async (
    sessionId: string,
    setId: string,
    { reps, weight, weightUnit, rir, scale, effortScale }: SetPatch,
  ) => {
    // Reflect the edit immediately so fast follow-up actions and Finish
    // validation never read an older server value.
    const patch: Partial<{
      effort_scale: EffortScale
      effortScale: EffortScale
      reps: number | null
      rir: number | null
      weight: number | null
      weight_unit: WeightUnit
    }> = {}
    if (reps !== undefined) patch.reps = reps ?? null
    if (weight !== undefined) patch.weight = weight ?? null
    if (weightUnit !== undefined) patch.weight_unit = weightUnit
    if (rir !== undefined) patch.rir = rir
    const nextScale = scale ?? effortScale
    // "off" is not a stored scale: the set just keeps whatever it had.
    if (nextScale !== undefined && nextScale !== "off") {
      patch.effort_scale = nextScale
      patch.effortScale = nextScale
    }

    const key = `${sessionId}:${setId}`
    const state = updateStateRef.current
    const token = ++updateCounterRef.current
    state.latest[key] = token
    state.pending[key] = (state.pending[key] || 0) + 1

    // Apply optimistically; capture the pre-edit values only on the first
    // in-flight edit so the rollback target is the last confirmed state.
    setActiveSession((prev) => {
      if (prev?.id !== sessionId) return prev
      const target = (prev.sets || []).find((s) => s.id === setId) as unknown as Record<string, unknown> | undefined
      if (target && !state.baseline[key]) {
        const base: Record<string, unknown> = {}
        for (const field of Object.keys(patch)) base[field] = target[field]
        state.baseline[key] = base
      }
      return {
        ...prev,
        sets: (prev.sets || []).map((s) => s.id === setId ? { ...s, ...patch } : s),
      }
    })

    const task = commit(
      `update:${sessionId}:${setId}`,
      () => updateSet(sessionId, setId, {
        reps, weight, weightUnit, rir,
        effortScale: nextScale === "off" ? undefined : nextScale,
      }),
      "errors.updateSet",
    )

    void task.then((updated) => {
      const current = updateStateRef.current
      current.pending[key] = Math.max(0, (current.pending[key] || 1) - 1)
      if (updated) {
        if (current.pending[key] > 0 && current.baseline[key]) {
          // A newer edit is still pending: advance the rollback baseline to
          // the server value this save confirmed.
          const saved = updated.sets?.find((s) => s.id === setId) as unknown as Record<string, unknown> | undefined
          if (saved) {
            for (const field of Object.keys(current.baseline[key])) {
              current.baseline[key][field] = saved[field]
            }
          }
        } else {
          delete current.baseline[key]
        }
        return
      }
      // Failed: roll back only when this was the latest edit for the set and
      // nothing newer is in flight.
      if (current.latest[key] !== token) return
      const base = current.baseline[key]
      if (!base || current.pending[key] > 0) return
      delete current.baseline[key]
      setActiveSession((prev) => prev?.id !== sessionId ? prev : {
        ...prev,
        sets: (prev.sets || []).map((s) => s.id === setId ? { ...s, ...base } : s),
      })
    })

    return task
  }

  const handleDeleteSet = (sessionId: string, setId: string) => {
    // A row the server has not acknowledged yet has no real id to delete.
    if (setId.startsWith("pending-")) return Promise.resolve(null)
    // Capture the row and its place synchronously, before any state update, so
    // a failed delete can always put it back where it was.
    const currentSets = activeSession?.id === sessionId ? activeSession.sets || [] : []
    const index = currentSets.findIndex((s) => s.id === setId)
    const removed: WorkoutSet | null = index >= 0 ? currentSets[index] : null
    // Drop the row at once; a failed delete puts it back.
    setActiveSession((prev) => {
      if (prev?.id !== sessionId) return prev
      const sets = prev.sets || []
      if (!sets.some((s) => s.id === setId)) return prev
      return { ...prev, sets: sets.filter((s) => s.id !== setId) }
    })
    const task = commit(
      `delete:${sessionId}:${setId}`,
      () => deleteSet(sessionId, setId),
      "errors.deleteSet",
    )
    void task.then((updated) => {
      if (updated || !removed) return
      setActiveSession((prev) => {
        // A stale failure must not touch a different session.
        if (prev?.id !== sessionId) return prev
        const sets = [...(prev.sets || [])]
        if (sets.some((s) => s.id === removed.id)) return prev
        sets.splice(Math.min(Math.max(index, 0), sets.length), 0, removed)
        return { ...prev, sets }
      })
    }).catch(() => {
      // The failure is already shown by commit; a rejected restore must not escape as unhandled.
    })
    return task
  }

  return {
    handleLogSet,
    handleUpdateSet,
    handleDeleteSet,
    flushPendingMutations: () => pendingRef.current,
    hasFailedMutations: () => failedRef.current.size > 0,
    resetMutations: reset,
  }
}
