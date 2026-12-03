// React
import { useEffect, useRef, useState } from "react"

// Utils
import { deleteWeighIn, fetchWeighIns, logWeighIn, setTargetWeight } from "../lib/index.js"

/**
 * Journal weigh-in history. A one-time migration seeds a single entry for
 * users who logged bodyweight before weigh-in history existed; reads never
 * mutate data.
 */
export const useWeighIns = ({ authenticated, view, setUser, showError, translate }) => {
  // State
  const [weighIns, setWeighIns] = useState(null)
  const [savingWeighIn, setSavingWeighIn] = useState(false)
  const bwBackfillFor = useRef({})

  // Actions
  const backfillWeighInHistory = async (authedUser) => {
    const uid = authedUser?.id
    if (!uid || authedUser?.bodyweight == null || bwBackfillFor.current[uid]) return
    bwBackfillFor.current[uid] = true
    try {
      const existing = await fetchWeighIns()
      if (Array.isArray(existing) && existing.length > 0) return
      const { user: updated } = await logWeighIn({
        weight: authedUser.bodyweight,
        unit: authedUser.bodyweightUnit || "kg",
        loggedAt: new Date().toISOString(),
      })
      if (updated) setUser(updated)
    } catch (err) {
      console.error("Failed to backfill weigh-in history", err)
    }
  }

  useEffect(() => {
    if (view !== "journal" || !authenticated) return
    let cancelled = false
    fetchWeighIns()
      .then((list) => {
        if (!cancelled) setWeighIns(Array.isArray(list) ? list : [])
      })
      .catch((err) => {
        console.error("Failed to load weigh-ins", err)
      })
    return () => {
      cancelled = true
    }
  }, [view, authenticated])

  const sortWeighIns = (list) => [...(list || [])].sort((a, b) => new Date(a.loggedAt) - new Date(b.loggedAt))

  const handleLogWeighIn = async ({ weight, unit, loggedAt }) => {
    setSavingWeighIn(true)
    try {
      const { entry, user: updated } = await logWeighIn({ weight, unit, loggedAt })
      if (updated) setUser(updated)
      setWeighIns((prev) => sortWeighIns([...(prev || []), entry]))
      return entry
    } catch (err) {
      console.error(err)
      showError(err?.message || translate("errors.logWeighIn"))
      throw err
    } finally {
      setSavingWeighIn(false)
    }
  }

  const handleDeleteWeighIn = async (id) => {
    try {
      const { user: updated } = await deleteWeighIn(id)
      if (updated) setUser(updated)
      setWeighIns((prev) => (prev || []).filter((w) => w.id !== id))
    } catch (err) {
      console.error(err)
      showError(err?.message || translate("errors.deleteWeighIn"))
      throw err
    }
  }

  const handleSetTargetWeight = async (targetWeight) => {
    setSavingWeighIn(true)
    try {
      const { user: updated } = await setTargetWeight(targetWeight)
      if (updated) setUser(updated)
      return updated
    } catch (err) {
      console.error(err)
      showError(err?.message || translate("errors.saveGoal"))
      throw err
    } finally {
      setSavingWeighIn(false)
    }
  }

  return {
    weighIns,
    savingWeighIn,
    backfillWeighInHistory,
    handleLogWeighIn,
    handleDeleteWeighIn,
    handleSetTargetWeight,
  }
}
