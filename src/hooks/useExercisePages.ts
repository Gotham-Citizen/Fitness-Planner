// React
import { useCallback, useEffect, useMemo, useRef, useState } from "react"

// Utils
import { fetchExercisePage } from "../lib/index"

import type { Exercise } from "../types/index"

const DEFAULT_PAGE_SIZE = 48

/** One settled page of the paginated movement endpoint. */
export type ExercisePageState = {
  key: string | null
  items: Exercise[]
  total: number
  hasMore: boolean
  error: Error | null
}

/** The filters a page request is keyed by. */
export type ExercisePagesArgs = {
  enabled?: boolean
  target?: string | null
  category?: string | null
  equipment?: string | null
  custom?: boolean
  difficulty?: number | null
  sort?: string
  lang?: string
  pageSize?: number
  initialLimit?: number
  storageKey?: string | null
  /** Already-loaded in-memory rows to render while the first page is in flight. */
  fallbackItems?: Exercise[] | null
}

// Last settled page per query. A list remounts whenever a movement detail opens
// over it, and a remount that starts empty hands the browser a spinner where the
// tapped card should be: the scroll offset and the card-to-detail morph both
// need the rows in the first frame. The fetch below still refreshes them.
const pageCache = new Map<string, ExercisePageState>()
const CACHE_LIMIT = 8

const emptyPage = (key: string | null, error: Error | null = null): ExercisePageState => ({
  key,
  items: [],
  total: 0,
  hasMore: false,
  error,
})

/**
 * Infinite-scroll page loader for the flat movement lists. The full catalog
 * (useExerciseCatalog) stays the source for search and grouping; this hook
 * asks the paginated endpoint for just the rows a list shows.
 *
 * `sentinelRef` goes on an element after the grid; whenever it comes within
 * 200px of the scroller's bottom, the next page is appended.
 */
export const useExercisePages = ({
  enabled = true,
  target = null,
  category = null,
  equipment = null,
  custom = false,
  difficulty = null,
  sort = "default",
  lang = "en",
  pageSize = DEFAULT_PAGE_SIZE,
  initialLimit = 0,
  storageKey = null,
  fallbackItems = null,
}: ExercisePagesArgs = {}) => {
  const queryKey = useMemo(
    () => JSON.stringify({ target, category, equipment, custom: Boolean(custom), difficulty, sort, lang }),
    [target, category, equipment, custom, difficulty, sort, lang],
  )

  // State
  const [page, setPage] = useState(() => pageCache.get(queryKey) ?? emptyPage(null))
  const [loadingMore, setLoadingMore] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)

  // Refs
  const sentinelRef = useRef<HTMLDivElement | null>(null)
  const requestIdRef = useRef(0)
  const loadMoreRef = useRef<(() => void) | null>(null)
  // Synchronous guard: state updates are async, so two observer callbacks in
  // the same tick could otherwise both start a request for the same offset.
  const loadingMoreRef = useRef(false)

  const settled = page.key === queryKey
  const loading = enabled && !settled
  // Re-fetch at least as many rows as the remount is already showing, so a
  // round-trip from a scrolled list does not shrink it under the user.
  const firstLimit = Math.max(
    pageSize,
    Number(initialLimit) || 0,
    pageCache.get(queryKey)?.items.length ?? 0,
  )

  // Load the first (or restored) page whenever a filter changes.
  useEffect(() => {
    if (!enabled) return undefined
    const requestId = requestIdRef.current + 1
    requestIdRef.current = requestId
    fetchExercisePage({ target, category, equipment, custom, difficulty, sort, lang, limit: firstLimit, offset: 0 })
      .then((next) => {
        if (requestId !== requestIdRef.current) return
        setPage({
          key: queryKey,
          items: next.items,
          total: next.total,
          hasMore: next.hasMore,
          error: null,
        })
      })
      .catch((error) => {
        if (requestId !== requestIdRef.current) return
        setPage(emptyPage(queryKey, error))
      })
    return () => {
      // Ignore responses from a superseded page/filter.
      requestIdRef.current += 1
    }
    // queryKey captures every filter; reloadKey forces an initial retry.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, queryKey, firstLimit, reloadKey])

  // Keep the cache in step with what is on screen (initial page and load-more).
  useEffect(() => {
    if (!settled || page.key == null) return
    pageCache.delete(page.key)
    pageCache.set(page.key, page)
    while (pageCache.size > CACHE_LIMIT) {
      const oldest = pageCache.keys().next().value
      pageCache.delete(oldest as string)
    }
  }, [settled, page])

  // Remember how far All Exercises had loaded across detail round-trips.
  useEffect(() => {
    if (!enabled || !settled || !storageKey) return
    try {
      sessionStorage.setItem(storageKey, String(page.items.length))
    } catch {
      // ignore (storage unavailable)
    }
  }, [enabled, settled, storageKey, page.items.length])

  const loadMore = useCallback(() => {
    if (!enabled || !settled || loadingMoreRef.current || !page.hasMore) return
    const requestId = requestIdRef.current
    const offset = page.items.length
    loadingMoreRef.current = true
    setLoadingMore(true)
    setPage((prev) => ({ ...prev, error: null }))
    fetchExercisePage({ target, category, equipment, custom, difficulty, sort, lang, limit: pageSize, offset })
      .then((next) => {
        if (requestId !== requestIdRef.current) return
        setPage((prev) => {
          const seen = new Set(prev.items.map((ex) => ex.id))
          return {
            ...prev,
            items: prev.items.concat(next.items.filter((ex) => !seen.has(ex.id))),
            total: next.total,
            hasMore: next.hasMore,
            error: null,
          }
        })
      })
      .catch((error) => {
        if (requestId !== requestIdRef.current) return
        setPage((prev) => ({ ...prev, error }))
      })
      .finally(() => {
        loadingMoreRef.current = false
        setLoadingMore(false)
      })
  }, [enabled, settled, page.hasMore, page.items.length, target, category, equipment, custom, difficulty, sort, lang, pageSize])

  // Keep the observer callback current without re-observing on each state change.
  useEffect(() => {
    loadMoreRef.current = loadMore
  }, [loadMore])

  // Observe the sentinel: 200px of look-ahead inside the ".app-main" scroller.
  const hasMore = settled && page.hasMore
  useEffect(() => {
    const node = sentinelRef.current
    if (!enabled || !node || !hasMore) return undefined
    const root = node.closest(".app-main")
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) loadMoreRef.current?.()
      },
      { root, rootMargin: "0px 0px 200px 0px", threshold: 0 },
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [enabled, hasMore])

  const retry = useCallback(() => {
    if (!settled || page.items.length === 0) {
      // Drop the failed (settled) page so the initial-load spinner shows and
      // the error clears while the retry is in flight.
      setPage(emptyPage(null))
      setReloadKey((key: number) => key + 1)
    } else {
      loadMore()
    }
  }, [settled, page.items.length, loadMore])

  const fallback = fallbackItems?.slice(0, firstLimit) ?? []

  return {
    items: settled ? (page.error && fallback.length ? fallback : page.items) : fallback,
    total: settled ? page.total : 0,
    hasMore,
    loading,
    loadingMore,
    error: settled ? page.error : null,
    sentinelRef,
    retry,
  }
}
