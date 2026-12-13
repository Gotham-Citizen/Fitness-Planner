// React
import { useCallback, useEffect, useMemo, useRef, useState } from "react"

import type { ShowError, Translate } from "./types"
// Hooks
import { useRealtimeRoom } from "./useRealtimeRoom"

// Utils
import {
  clampThrowCount,
  fetchThrowInbox,
  markThrowPlayed,
  MAX_THROW_COUNT,
  sendThrow,
} from "../lib/index"

// Type declarations
/** The realtime event that announces an incoming throw. */
type ThrowEvent = {
  type?: string
  throw?: { id?: string; toUserId?: string | null }
}

/** A throw row as the inbox endpoint returns it. */
type ApiThrow = {
  id?: string
  fromUserId?: string | null
  type?: string
  count?: number
  fromName?: string
  toName?: string
  createdAt?: string | null
}

/** A throw ready to animate: normalized and aimed at this user. */
export type ThrowItem = {
  id: string
  fromUserId: string | null
  type: string
  count: number
  fromName: string
  targetName: string
  createdAt: string | null
}

// Constants
const POLL_MS = 4000

const asThrows = (value: unknown): ApiThrow[] =>
  (Array.isArray((value as { throws?: unknown })?.throws) ? (value as { throws: ApiThrow[] }).throws : [])

const senderKey = (item: ApiThrow | ThrowItem) => item.fromUserId || item.fromName || "?"

/**
 * The rows one show plays. A sender can throw more than MAX_THROW_COUNT items
 * while the receiver is away, so a batch takes only the rows that fit; the
 * other rows stay unplayed and show in the next round.
 */
const playableItems = (items: ThrowItem[]): ThrowItem[] => {
  const list: ThrowItem[] = []
  let room = MAX_THROW_COUNT
  for (const item of items) {
    if (item.count > room) continue
    room -= item.count
    list.push(item)
  }
  return list
}

const firstBatch = (items: ThrowItem[]): ThrowItem[] => {
  if (items.length === 0) return []
  const key = senderKey(items[0])
  return playableItems(items.filter((item) => senderKey(item) === key))
}

const firstBatchIds = (items: ThrowItem[]): string[] => firstBatch(items).map((item) => item.id)

const toThrow = (item: ApiThrow, targetName?: string | null): ThrowItem => ({
  id: item?.id as string,
  fromUserId: item?.fromUserId || null,
  type: item?.type as string,
  // Historic records may hold more than one item; the receiver overlay still
  // supports them even though the client now only ever sends one.
  count: Math.min(20, Math.max(1, Math.floor(Number(item?.count) || 1))),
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
/** Everything the throw overlay reads from the app shell. */
export type ThrowInboxArgs = {
  authenticated: boolean
  userId?: string | null
  userName?: string | null
  showError?: ShowError
  translate?: Translate
}

export const useThrowInbox = ({
  authenticated,
  userId,
  userName,
  showError,
  translate,
}: ThrowInboxArgs) => {
  // State
  const [incoming, setIncoming] = useState<ThrowItem[]>([])
  const [activeIds, setActiveIds] = useState<string[]>([])
  const authRef = useRef({ authenticated, userId })
  const incomingRef = useRef<ThrowItem[]>([])
  const seenIdsRef = useRef(new Set<string>())
  const activeIdsRef = useRef<string[]>([])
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

  const applyIncoming = useCallback((next: ThrowItem[]) => {
    incomingRef.current = next
    setIncoming(next)
  }, [])

  const lockFirstBatch = useCallback((items: ThrowItem[]) => {
    const ids = firstBatchIds(items)
    activeIdsRef.current = ids
    setActiveIds(ids)
  }, [])

  const appendIncoming = useCallback((items: unknown) => {
    const valid = asThrows(items)
    const fresh = valid.filter(
      (item): item is ApiThrow & { id: string } => item.id != null && !seenIdsRef.current.has(item.id),
    )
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

  useRealtimeRoom<ThrowEvent>(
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
    const groups = new Map<string, { key: string; fromName: string; items: ThrowItem[] }>()
    incoming.forEach((item) => {
      const key = senderKey(item)
      if (!groups.has(key)) groups.set(key, { key, fromName: item.fromName || "?", items: [] })
      groups.get(key)!.items.push(item)
    })
    const first = groups.values().next().value
    if (!first) return null
    const items = playableItems(first.items)
    return { ...first, items, itemIds: items.map((item) => item.id) }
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
  const send = useCallback(async ({
    toUser,
    type,
    source = "friend",
    matchId = null,
    count = 1,
  }: { toUser: { id: string }; type: string; count?: number; source?: string; matchId?: string | null }) => sendThrow({
    toUserId: toUser?.id,
    type,
    count: clampThrowCount(count),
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
