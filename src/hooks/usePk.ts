// React
import { useCallback, useEffect, useRef, useState } from "react"

import type { ShowError, Translate } from "./types"
// Hooks
import { useRealtimeRoom } from "./useRealtimeRoom"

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
} from "../lib/index"

import type { PkClosedReason, PkMatch } from "../types/index"

/** A per-user realtime event: PK invitation, cancel, decline or friend request. */
export type PkRealtimeEvent = {
  type: string
  matchId?: string
  by?: string | null
  byName?: string | null
}

const asMatches = (value: { matches?: PkMatch[] } | null | undefined): PkMatch[] =>
  (Array.isArray(value?.matches) ? value.matches : [])

const usePkRequest = (showError: ShowError | undefined, translate: Translate | undefined) => {
  const [busy, setBusy] = useState(false)

  const run = useCallback(async <T,>(action: () => Promise<T>, fallbackKey: string, conflictKey?: string): Promise<T> => {
    setBusy(true)
    try {
      return await action()
    } catch (err) {
      if (err?.status !== 401) {
        const key = err?.code === "PK_CONFLICT" && conflictKey ? conflictKey : fallbackKey
        showError?.(translate?.(key) || err?.message || translate?.(fallbackKey) || "PK request failed")
      }
      throw err
    } finally {
      setBusy(false)
    }
  }, [showError, translate])

  return { busy, run }
}

/** Lightweight match list used on the Friends screen. */
export type PkListArgs = {
  authenticated: boolean
  showError?: ShowError
  translate?: Translate
  userId?: string | null
  activeMatchId?: string | null
  onUserEvent?: (event: PkRealtimeEvent) => void
}

export const usePkList = ({
  authenticated,
  showError,
  translate,
  userId,
  activeMatchId,
  onUserEvent,
}: PkListArgs): {
  matches: PkMatch[]
  loading: boolean
  busy: boolean
  refresh: () => Promise<PkMatch[]>
  start: (friendId: string) => Promise<PkMatch | null>
  cancel: (matchId: string) => Promise<void>
  remove: (matchId: string) => Promise<void>
  respond: (matchId: string, accept: boolean) => Promise<PkMatch | null>
} => {
  const [matches, setMatches] = useState<PkMatch[]>([])
  const [loading, setLoading] = useState(false)
  const { busy, run } = usePkRequest(showError, translate)
  // Friends with a start request in flight: a second tap while the first is
  // pending is ignored, so it cannot create a second open PK.
  const startingRef = useRef(new Set<string>())

  useEffect(() => {
    startingRef.current.clear()
  }, [authenticated])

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
  const onRealtime = useCallback((event: PkRealtimeEvent) => {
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

  const start = useCallback(async (friendId: string) => {
    // One open PK per friend: a second tap explains why nothing new is sent.
    const existing = matches.find(
      (item) =>
        ["inviting", "planning", "waiting", "active"].includes(item.status ?? "") &&
        String(item.opponent?.id ?? "") === String(friendId),
    )
    if (existing) {
      showError?.(translate?.("pk.requestExists") || "You already sent a PK request to this friend.")
      return null
    }
    if (startingRef.current.has(String(friendId))) return null
    startingRef.current.add(String(friendId))
    try {
      const data = await run(() => createPkMatch(friendId), "pk.startError", "pk.requestExists")
      await refresh()
      return data?.match || null
    } finally {
      startingRef.current.delete(String(friendId))
    }
  }, [matches, refresh, run, showError, translate])

  // Both actions return the changed match, so the row is patched from that
  // reply. A second GET would repeat every match query and made the tap feel
  // stuck.
  const patchMatch = useCallback((matchId: string, next: PkMatch | null) => {
    setMatches((prev) => next
      ? prev.map((item) => (item.id === next.id ? { ...item, ...next } : item))
      : prev.filter((item) => item.id !== matchId))
  }, [])

  const cancel = useCallback(async (matchId: string) => {
    const data = await run(() => cancelPkMatch(matchId), "pk.cancelError")
    patchMatch(matchId, data?.match || null)
  }, [patchMatch, run])

  // Removing a finished match from history drops it from both lists.
  const remove = useCallback(async (matchId: string) => {
    await run(() => deletePkMatch(matchId), "pk.deleteError")
    await refresh()
  }, [run, refresh])

  // Accept or decline an invitation straight from the Friends list.
  const respond = useCallback(async (matchId: string, accept: boolean) => {
    const data = await run(() => respondPkMatch(matchId, accept), "pk.requestError")
    const next = data?.match || null
    patchMatch(matchId, next)
    return next
  }, [patchMatch, run])

  return { matches, loading, busy, refresh, start, cancel, remove, respond }
}

/** One match with websocket notifications and polling until it finishes. */
export type PkMatchArgs = {
  matchId?: string | null
  selfId?: string | null
  enabled?: boolean
  showError?: ShowError
  translate?: Translate
}

export const usePkMatch = ({
  matchId,
  selfId = null,
  enabled = true,
  showError,
  translate,
}: PkMatchArgs) => {
  const [match, setMatch] = useState<PkMatch | null>(null)
  // Set when the invitation is withdrawn or declined. The row is deleted on the
  // server, so this is the only way the open invite screen can explain it.
  const [closedReason, setClosedReason] = useState<PkClosedReason | null>(null)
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

  const onRealtime = useCallback((event: PkRealtimeEvent) => {
    if (!event) return
    // This client already applied its own write from the reply, so the echoed
    // broadcast must not trigger a second GET.
    if (event.by && event.by === selfId) return
    if (event.type === "pk-cancelled" || event.type === "pk-declined") {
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

  const respond = useCallback(async (accept: boolean) => {
    if (!matchId) return null
    const data = await run(() => respondPkMatch(matchId, accept), "pk.requestError")
    if (!data?.match) {
      setMatch(null)
      return null
    }
    setMatch(data.match)
    return data.match
  }, [matchId, run])

  // Both proposal calls answer with the full match, so applying it is enough;
  // the extra refetch doubled the wait before the row changed.
  const applyMatch = useCallback((data: { match?: PkMatch } | null | undefined) => {
    if (data?.match) setMatch(data.match)
    return data?.match || null
  }, [])

  const propose = useCallback(async (exerciseId: string) => {
    if (!matchId) return null
    const data = await run(() => proposePkExercise(matchId, exerciseId), "pk.proposeError", "pk.proposeExists")
    return applyMatch(data)
  }, [applyMatch, matchId, run])

  const respondProposal = useCallback(async (proposalId: string, approve: boolean) => {
    if (!matchId) return null
    const data = await run(() => respondPkExercise(matchId, proposalId, approve), "pk.proposeError")
    return applyMatch(data)
  }, [applyMatch, matchId, run])

  const ready = useCallback(() => {
    if (!matchId) return Promise.resolve(null)
    return run(() => readyPkMatch(matchId), "pk.readyError")
  }, [matchId, run])

  const cancel = useCallback(async () => {
    if (!matchId) return null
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
