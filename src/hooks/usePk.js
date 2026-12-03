// React
import { useCallback, useEffect, useState } from "react"

// Hooks
import { useRealtimeRoom } from "./useRealtimeRoom.js"

// Utils
import {
  cancelPkMatch,
  createPkMatch,
  deletePkMatch,
  fetchPkMatch,
  fetchPkMatches,
  proposePkExercise,
  readyPkMatch,
  respondPkExercise,
  respondPkMatch,
} from "../lib/index.js"

const asMatches = (value) => (Array.isArray(value?.matches) ? value.matches : [])

const usePkRequest = (showError, translate) => {
  const [busy, setBusy] = useState(false)

  const run = useCallback(async (action, fallbackKey) => {
    setBusy(true)
    try {
      return await action()
    } catch (err) {
      if (err?.status !== 401) {
        showError?.(err?.message || translate?.(fallbackKey) || "PK request failed")
      }
      throw err
    } finally {
      setBusy(false)
    }
  }, [showError, translate])

  return { busy, run }
}

/** Lightweight match list used on the Friends screen. */
export const usePkList = ({ authenticated, showError, translate, userId, activeMatchId, onUserEvent }) => {
  const [matches, setMatches] = useState([])
  const [loading, setLoading] = useState(false)
  const { busy, run } = usePkRequest(showError, translate)

  const refresh = useCallback(async () => {
    if (!authenticated) return []
    setLoading(true)
    try {
      const next = asMatches(await fetchPkMatches())
      setMatches(next)
      return next
    } catch (err) {
      if (err?.status !== 401) showError?.(translate?.("pk.loadError") || "Failed to load PK matches")
      return []
    } finally {
      setLoading(false)
    }
  }, [authenticated, showError, translate])

  useEffect(() => {
    void Promise.resolve().then(refresh)
  }, [refresh])

  // The per-user room carries every social change: PK invitations, cancels and
  // declines, plus friend requests handled by the caller. Each event triggers a
  // refetch, so the list (and header badge) never goes stale.
  const onRealtime = useCallback((event) => {
    if (!event) return
    if (event.type === "pk-declined" && event.matchId !== activeMatchId) {
      showError?.(translate?.("pk.opponentDeclined", { name: event.byName || "?" }) || "Your challenge was declined")
    }
    onUserEvent?.(event)
    refresh()
  }, [activeMatchId, onUserEvent, refresh, showError, translate])

  useRealtimeRoom(
    userId ? `pk-user:${userId}` : null,
    onRealtime,
    authenticated && Boolean(userId),
  )

  const start = useCallback(async (friendId) => {
    const data = await run(() => createPkMatch(friendId), "pk.startError")
    await refresh()
    return data?.match || null
  }, [run, refresh])

  const cancel = useCallback(async (matchId) => {
    await run(() => cancelPkMatch(matchId), "pk.cancelError")
    await refresh()
  }, [run, refresh])

  // Removing a finished match from history drops it from both lists.
  const remove = useCallback(async (matchId) => {
    await run(() => deletePkMatch(matchId), "pk.deleteError")
    await refresh()
  }, [run, refresh])

  // Accept or decline an invitation straight from the Friends list.
  const respond = useCallback(async (matchId, accept) => {
    const data = await run(() => respondPkMatch(matchId, accept), "pk.requestError")
    await refresh()
    return data?.match || null
  }, [run, refresh])

  return { matches, loading, busy, refresh, start, cancel, remove, respond }
}

/** One match with websocket notifications and polling until it finishes. */
export const usePkMatch = ({ matchId, selfId, enabled = true, showError, translate }) => {
  const [match, setMatch] = useState(null)
  // Set when the invitation is withdrawn or declined. The row is deleted on the
  // server, so this is the only way the open invite screen can explain it.
  const [closedReason, setClosedReason] = useState(null)
  const { busy, run } = usePkRequest(showError, translate)

  const refresh = useCallback(async () => {
    if (!enabled || !matchId) return null
    try {
      const data = await fetchPkMatch(matchId)
      setMatch(data?.match || null)
      return data?.match || null
    } catch (err) {
      if (err?.status === 404) {
        setMatch(null)
        setClosedReason((current) => current || { type: "ended" })
        return null
      }
      if (err?.status !== 401) showError?.(translate?.("pk.loadError") || "Failed to load PK match")
      return null
    }
  }, [enabled, matchId, showError, translate])

  useEffect(() => {
    void Promise.resolve().then(() => {
      setMatch(null)
      setClosedReason(null)
      return refresh()
    })
  }, [refresh])

  const onRealtime = useCallback((event) => {
    if (!event) return
    if (event.type === "pk-cancelled" || event.type === "pk-declined") {
      if (event.by && event.by === selfId) return
      setMatch(null)
      setClosedReason({
        type: event.type === "pk-cancelled" ? "cancelled" : "declined",
        name: event.byName || "",
      })
      return
    }
    refresh()
  }, [refresh, selfId])

  useRealtimeRoom(matchId ? `pk:${matchId}` : null, onRealtime, enabled && Boolean(matchId) && !closedReason)

  const status = match?.status
  useEffect(() => {
    if (!enabled || !matchId || !status || closedReason || ["finished", "declined", "cancelled"].includes(status)) return undefined
    const timer = setInterval(refresh, 4000)
    return () => clearInterval(timer)
  }, [closedReason, enabled, matchId, status, refresh])

  const respond = useCallback(async (accept) => {
    const data = await run(() => respondPkMatch(matchId, accept), "pk.requestError")
    if (!data?.match) {
      setMatch(null)
      return null
    }
    setMatch(data.match)
    return data.match
  }, [matchId, run])

  const propose = useCallback(async (exerciseId) => {
    await run(() => proposePkExercise(matchId, exerciseId), "pk.proposeError")
    return refresh()
  }, [matchId, refresh, run])

  const respondProposal = useCallback(async (proposalId, approve) => {
    await run(() => respondPkExercise(matchId, proposalId, approve), "pk.proposeError")
    return refresh()
  }, [matchId, refresh, run])

  const ready = useCallback(() =>
    run(() => readyPkMatch(matchId), "pk.readyError"), [matchId, run])

  const cancel = useCallback(async () => {
    await run(() => cancelPkMatch(matchId), "pk.cancelError")
    setMatch(null)
    return null
  }, [matchId, run])

  return {
    match,
    setMatch,
    closedReason,
    busy,
    refresh,
    respond,
    propose,
    respondProposal,
    ready,
    cancel,
  }
}
