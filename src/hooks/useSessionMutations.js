// React
import { useRef } from "react"

// Utils
import { deleteSet, logSet, updateSet } from "../lib/index.js"

/**
 * Serializes every active-session write so a slower stale response cannot
 * overwrite a newer edit. A failed write blocks Finish until it is retried.
 */
export const useSessionMutations = ({ setActiveSession, showError, translate, effortScale }) => {
  // Params / refs
  const sequenceRef = useRef(0)
  const pendingRef = useRef(Promise.resolve())
  const failedRef = useRef(new Set())

  // Actions
  const commit = (key, run, errorKey) => {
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

  const handleLogSet = (sessionId, exerciseId, setNumber, reps, weight, weightUnit, rir = null, scale) =>
    commit(
      `log:${sessionId}:${exerciseId}:${setNumber}`,
      () => logSet(sessionId, exerciseId, setNumber, reps, weight, weightUnit, rir, scale ?? effortScale ?? "rir"),
      "errors.logSet",
    )

  const handleUpdateSet = async (sessionId, setId, { reps, weight, weightUnit, rir, scale, effortScale }) => {
    // Reflect the edit immediately so fast follow-up actions and Finish
    // validation never read an older server value.
    const patch = {}
    if (reps !== undefined) patch.reps = reps ?? null
    if (weight !== undefined) patch.weight = weight ?? null
    if (weightUnit !== undefined) patch.weight_unit = weightUnit
    if (rir !== undefined) patch.rir = rir
    const nextScale = scale ?? effortScale
    if (nextScale !== undefined) patch.effort_scale = nextScale

    setActiveSession((prev) => prev?.id !== sessionId ? prev : {
      ...prev,
      sets: (prev.sets || []).map((s) => s.id === setId ? { ...s, ...patch } : s),
    })

    return commit(
      `update:${sessionId}:${setId}`,
      () => updateSet(sessionId, setId, { reps, weight, weightUnit, rir, effortScale: nextScale }),
      "errors.updateSet",
    )
  }

  const handleDeleteSet = (sessionId, setId) =>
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
