// React
import { useCallback, useEffect, useMemo, useRef, useState } from "react"

// Hooks
import { useRealtimeRoom } from "./useRealtimeRoom.js"

// Utils
import {
  fetchThrowInbox,
  markThrowPlayed,
  sendThrow,
} from "../lib/index.js"

// Constants
const POLL_MS = 4000

const asThrows = (value) => (Array.isArray(value?.throws) ? value.throws : [])

const senderKey = (item) => item.fromUserId || item.fromName || "?"

const firstBatchIds = (items) => {
  if (items.length === 0) return []
  const key = senderKey(items[0])
  return items.filter((item) => senderKey(item) === key).map((item) => item.id)
}

const toThrow = (item, targetName) => ({
  id: item?.id,
  fromUserId: item?.fromUserId || null,
  type: item?.type,
  // Historic records may hold more than one item; the receiver overlay still
  // supports them even though the client now only ever sends one.
  count: Math.min(10, Math.max(1, Math.floor(Number(item?.count) || 1))),
  fromName: item?.fromName || "?",
  targetName: targetName || item?.toName || "?",
  createdAt: item?.createdAt || null,
})

/**
 * Pending throw animations for the receiver. Throws are grouped by sender:
 * everything from one person plays before the sender card is shown, and the
 * next person starts only after the current batch is dismissed.
 *
 * REST polling is the durable fallback: a plain Node server has no Durable
 * Object binding, so WebSocket events alone cannot reach an open receiver tab.
 */
export const useThrowInbox = ({ authenticated, userId, userName, showError, translate }) => {
  // State
  const [incoming, setIncoming] = useState([])
  const [activeIds, setActiveIds] = useState([])
  const authRef = useRef({ authenticated, userId })
  const incomingRef = useRef([])
  const seenIdsRef = useRef(new Set())
  const activeIdsRef = useRef([])
  const targetNameRef = useRef(userName)
  const showErrorRef = useRef(showError)
  const translateRef = useRef(translate)

  // Hooks
  useEffect(() => {
    targetNameRef.current = userName
    showErrorRef.current = showError
    translateRef.current = translate
  }, [userName, showError, translate])

  useEffect(() => {
    authRef.current = { authenticated, userId }
  }, [authenticated, userId])

  const applyIncoming = useCallback((next) => {
    incomingRef.current = next
    setIncoming(next)
  }, [])

  const lockFirstBatch = useCallback((items) => {
    const ids = firstBatchIds(items)
    activeIdsRef.current = ids
    setActiveIds(ids)
  }, [])

  const appendIncoming = useCallback((items) => {
    const valid = asThrows(items)
    const fresh = valid.filter((item) => item?.id && !seenIdsRef.current.has(item.id))
    if (fresh.length === 0) return
    fresh.forEach((item) => seenIdsRef.current.add(item.id))
    const known = new Set(incomingRef.current.map((item) => item.id))
    const next = [
      ...incomingRef.current,
      ...fresh
        .filter((item) => !known.has(item.id))
        .map((item) => toThrow(item, targetNameRef.current)),
    ]
    if (next.length === incomingRef.current.length) return
    if (activeIdsRef.current.length === 0) lockFirstBatch(next)
    applyIncoming(next)
  }, [applyIncoming, lockFirstBatch])

  const refreshInbox = useCallback(async ({ silent = false } = {}) => {
    const snapshot = authRef.current
    if (!snapshot.authenticated || !snapshot.userId) return
    try {
      const data = await fetchThrowInbox()
      // Ignore a response that belongs to a session that was replaced while
      // the request was in flight.
      if (authRef.current.userId !== snapshot.userId || !authRef.current.authenticated) return
      appendIncoming(data)
    } catch (err) {
      if (!silent && err?.status !== 401) {
        showErrorRef.current?.(translateRef.current?.("throw.loadError") || "Failed to load throw effects")
      }
    }
  }, [appendIncoming])

  useRealtimeRoom(
    authenticated && userId ? `throw:${userId}` : null,
    (event) => {
      if (event?.type === "throw" && event.throw?.toUserId === userId) appendIncoming([event.throw])
    },
    authenticated && Boolean(userId),
  )

  useEffect(() => {
    seenIdsRef.current = new Set()
    incomingRef.current = []
    activeIdsRef.current = []
    void Promise.resolve().then(() => {
      setActiveIds([])
      setIncoming([])
    })
    if (!authenticated || !userId) return undefined
    void refreshInbox()
    const timer = setInterval(() => { void refreshInbox({ silent: true }) }, POLL_MS)
    return () => clearInterval(timer)
  }, [authenticated, userId, refreshInbox])

  // Values
  const candidateBatch = useMemo(() => {
    const groups = new Map()
    incoming.forEach((item) => {
      const key = senderKey(item)
      if (!groups.has(key)) groups.set(key, { key, fromName: item.fromName || "?", items: [] })
      groups.get(key).items.push(item)
    })
    const first = groups.values().next().value
    return first ? { ...first, itemIds: first.items.map((item) => item.id) } : null
  }, [incoming])

  // A late throw from the current sender queues up instead of restarting the
  // animation already on screen.
  const throwBatch = useMemo(() => {
    if (!candidateBatch) return null
    if (activeIds.length === 0) return candidateBatch
    const active = new Set(activeIds)
    const items = candidateBatch.items.filter((item) => active.has(item.id))
    if (items.length === 0) return null
    return { ...candidateBatch, items, itemIds: items.map((item) => item.id) }
  }, [candidateBatch, activeIds])

  // Actions
  const send = useCallback(async ({ toUser, type, source = "friend", matchId = null }) => sendThrow({
    toUserId: toUser?.id,
    type,
    count: 1,
    source,
    matchId,
  }), [])

  const dismiss = useCallback(() => {
    const ids = throwBatch?.itemIds || []
    if (ids.length === 0) return
    ids.forEach((id) => {
      seenIdsRef.current.add(id)
      markThrowPlayed(id).catch(() => {})
    })
    const next = incomingRef.current.filter((item) => !ids.includes(item.id))
    activeIdsRef.current = []
    if (next.length > 0) lockFirstBatch(next)
    else setActiveIds([])
    applyIncoming(next)
  }, [throwBatch, applyIncoming, lockFirstBatch])

  return { throwBatch, send, dismiss }
}
