// React
import { useCallback, useState } from "react"

// Components
import { parseRepsInput } from "./sessionModel"
import type { DraftMap, UseSetDraftsArgs } from "./sessionTypes"
import { parseWeightInput } from "./weightInput"

import type { EffortScaleMode, WorkoutSet } from "../../../types/workout"

/**
 * Per-set text drafts and the commits behind them.
 *
 * Drafts exist so intermediate typing like "2." or a fast multi-digit reps
 * entry stays visible: the server is only updated on blur / Enter, and a
 * normalized draft is kept until the session unmounts so weight, RIR, duplicate
 * and Finish never fall back to a stale server value while a save is in flight.
 */
export const useSetDrafts = ({ session, onUpdateSet, userScale }: UseSetDraftsArgs) => {
  // Local weight drafts so intermediate typing like "2." stays visible.
  const [weightDrafts, setWeightDrafts] = useState<DraftMap>({})
  // Local reps drafts for the same reason: fast multi-digit typing must not be
  // reset by an in-flight update.
  const [repDrafts, setRepDrafts] = useState<DraftMap>({})

  // Pending reps take precedence over the saved value so other edits never
  // overwrite a number that has been typed but not yet blurred.
  const repsFor = useCallback(
    (set: WorkoutSet) => (set.id in repDrafts ? parseRepsInput(repDrafts[set.id]) : set.reps ?? null),
    [repDrafts],
  )

  const commitReps = useCallback(
    (setId: string) => {
      if (!(setId in repDrafts)) return null
      const reps = parseRepsInput(repDrafts[setId])
      // Keep the normalized draft until this session unmounts.
      setRepDrafts((prev) => ({ ...prev, [setId]: reps === null ? "" : String(reps) }))
      const set = (session.sets || []).find((s) => s.id === setId)
      if (!set) return reps
      onUpdateSet(session.id, setId, {
        reps,
        weight: set.weight,
        weightUnit: set.weight_unit,
        rir: set.rir ?? null,
      })
      return reps
    },
    [onUpdateSet, repDrafts, session.id, session.sets],
  )

  const flushRepDrafts = () => {
    const repsById: Record<string, number | null> = {}
    for (const setId of Object.keys(repDrafts)) repsById[setId] = commitReps(setId)
    return (session.sets || []).map((s) => ({
      ...s,
      reps: Object.prototype.hasOwnProperty.call(repsById, s.id) ? repsById[s.id] : s.reps ?? null,
    }))
  }

  const draftWeight = (setId: string, value: string) => setWeightDrafts((prev) => ({ ...prev, [setId]: value }))

  const handleSetChange = (
    setId: string,
    field: "reps" | "weight" | "rir",
    value: string | number | null,
    scale: EffortScaleMode | null = null,
  ) => {
    const set = session.sets.find((s) => s.id === setId)
    if (!set) return
    if (field === "reps") {
      setRepDrafts((prev) => ({ ...prev, [setId]: String(value ?? "") }))
      return
    } else if (field === "weight") {
      const parsed = parseWeightInput(value)
      if (!parsed.ok) {
        // Invalid on commit: drop the draft so the input reverts to the saved value.
        setWeightDrafts((prev) => {
          if (!(setId in prev)) return prev
          const next = { ...prev }
          delete next[setId]
          return next
        })
        return
      }
      const nextUnit = parsed.weightUnit || set.weight_unit
      if (parsed.weight === set.weight && nextUnit === set.weight_unit) {
        setWeightDrafts((prev) => {
          if (!(setId in prev)) return prev
          const next = { ...prev }
          delete next[setId]
          return next
        })
        return
      }
      onUpdateSet(session.id, setId, {
        reps: repsFor(set),
        weight: parsed.weight,
        weightUnit: nextUnit,
        rir: set.rir ?? null,
      })
      setWeightDrafts((prev) => {
        if (!(setId in prev)) return prev
        const next = { ...prev }
        delete next[setId]
        return next
      })
    } else if (field === "rir") {
      onUpdateSet(session.id, setId, {
        reps: repsFor(set),
        weight: set.weight,
        weightUnit: set.weight_unit,
        rir: value === null || value === "" ? null : Number(value),
        effortScale: scale ?? userScale,
      })
    }
  }

  const commitWeight = (setId: string) => {
    const draft = weightDrafts[setId]
    if (draft === undefined) return
    handleSetChange(setId, "weight", draft)
  }

  const handleToggleUnit = (set: WorkoutSet) => {
    const newUnit = set.weight_unit === "kg" ? "lbs" : "kg"
    const reps = repsFor(set)
    if (set.id in repDrafts) commitReps(set.id)
    onUpdateSet(session.id, set.id, { reps, weight: set.weight, weightUnit: newUnit, rir: set.rir ?? null })
  }

  return {
    weightDrafts,
    repDrafts,
    repsFor,
    commitReps,
    flushRepDrafts,
    handleSetChange,
    draftWeight,
    commitWeight,
    handleToggleUnit,
  }
}
