// React
import { useRef } from "react"

import type { SessionSetter, ShowError, Translate } from "./types"

// Utils
import { deleteSet, logSet, updateSet } from "../lib/index"

import type { EffortScale, EffortScaleMode, Session, WeightUnit } from "../types/workout"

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
  setActiveSession,
  showError,
  translate,
  effortScale,
}: SessionMutationsArgs) => {
  // Params / refs
  const sequenceRef = useRef(0)
  const pendingRef = useRef<Promise<unknown>>(Promise.resolve())
  const failedRef = useRef(new Set<string>())

  // Actions
  const commit = (key: string, run: () => Promise<Session | null>, errorKey: string): Promise<Session | null> => {
    const seq = ++sequenceRef.current
    const task = pendingRef.current
      .catch(() => undefined)
      .then(run)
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
  ) =>
    commit(
      `log:${sessionId}:${exerciseId}:${setNumber}`,
      () => logSet(
        sessionId, exerciseId, setNumber, reps, weight, weightUnit, rir,
        // "off" means the user rates nothing; the set keeps the default scale.
        scale === "off" ? undefined : scale ?? effortScale ?? "rir",
      ),
      "errors.logSet",
    )

  const handleUpdateSet = async (
    sessionId: string,
    setId: string,
    { reps, weight, weightUnit, rir, scale, effortScale }: SetPatch,
  ) => {
    // Reflect the edit immediately so fast follow-up actions and Finish
    // validation never read an older server value.
    const patch: Partial<{
    effort_scale: EffortScale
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
    if (nextScale !== undefined && nextScale !== "off") patch.effort_scale = nextScale

    setActiveSession((prev) => prev?.id !== sessionId ? prev : {
      ...prev,
      sets: (prev.sets || []).map((s) => s.id === setId ? { ...s, ...patch } : s),
    })

    return commit(
      `update:${sessionId}:${setId}`,
      () => updateSet(sessionId, setId, {
        reps, weight, weightUnit, rir,
        effortScale: nextScale === "off" ? undefined : nextScale,
      }),
      "errors.updateSet",
    )
  }

  const handleDeleteSet = (sessionId: string, setId: string) =>
    commit(
      `delete:${sessionId}:${setId}`,
      () => deleteSet(sessionId, setId),
      "errors.deleteSet",
    )

  return {
    handleLogSet,
    handleUpdateSet,
    handleDeleteSet,
    flushPendingMutations: () => pendingRef.current,
    hasFailedMutations: () => failedRef.current.size > 0,
    resetMutations: reset,
  }
}
