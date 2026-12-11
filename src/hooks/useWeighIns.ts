// React
import { useEffect, useRef, useState } from "react"

import type { Setter, ShowError, Translate } from "./types"

// Utils
import { deleteWeighIn, fetchWeighIns, logWeighIn, setTargetWeight } from "../lib/index"

import type { User } from "../types/user"
import type { WeighIn } from "../types/workout"

/** Everything the weigh-in journal reads from the app shell. */
export type WeighInsArgs = {
  authenticated: boolean
  view: string
  setUser: Setter<User | null>
  showError: ShowError
  translate: Translate
}

/**
 * Journal weigh-in history. A one-time migration seeds a single entry for
 * users who logged bodyweight before weigh-in history existed; reads never
 * mutate data.
 */
export const useWeighIns = ({
  authenticated,
  view,
  setUser,
  showError,
  translate,
}: WeighInsArgs) => {
  // State
  const [weighIns, setWeighIns] = useState<WeighIn[] | null>(null)
  const [savingWeighIn, setSavingWeighIn] = useState(false)
  const bwBackfillFor = useRef<Record<string, boolean>>({})

  // Actions
  const backfillWeighInHistory = async (authedUser: User) => {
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

  const sortWeighIns = (list: WeighIn[]) =>
    [...list].sort((a, b) => new Date(a.loggedAt).getTime() - new Date(b.loggedAt).getTime())

  const handleLogWeighIn = async ({
    weight,
    unit,
    loggedAt,
  }: NonNullable<Parameters<typeof logWeighIn>[0]>) => {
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

  const handleDeleteWeighIn = async (id: Parameters<typeof deleteWeighIn>[0]) => {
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

  const handleSetTargetWeight = async (targetWeight: Parameters<typeof setTargetWeight>[0]) => {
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
    setWeighIns,
    savingWeighIn,
    backfillWeighInHistory,
    handleLogWeighIn,
    handleDeleteWeighIn,
    handleSetTargetWeight,
  }
}
