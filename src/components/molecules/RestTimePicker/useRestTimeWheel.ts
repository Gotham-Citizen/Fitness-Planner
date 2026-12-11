// React
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"

import type { KeyboardEvent } from "react"

// Components
import { buildValues, clamp, DEFAULT_VISIBLE_ITEMS, EDGE_MARGIN, ITEM_HEIGHT, LIST_HEIGHT, nearestIndex, PICKER_CHROME, POPOVER_GAP, POPOVER_WIDTH, SHEET_CHROME } from "./restTimePickerModel"

/**
 * Wheel state for the rest-time picker: the selectable values, the highlighted
 * row, popover anchoring (popover mode) and the sheet's row count (sheet mode),
 * plus the scroll/keyboard behaviour that moves the wheel.
 */
/** What the rest-time wheel needs from the picker. */
export type UseRestTimeWheelArgs = {
  value: number
  min: number
  max: number
  step: number
  isSheet: boolean
  anchorEl?: HTMLElement | null
  onClose?: () => void
  onSelect?: (secs: number) => void
  /** An "off" row sits above the times; confirming it calls `onSelectOff`. */
  offRow?: boolean
  onSelectOff?: () => void
}

export const useRestTimeWheel = ({
  value,
  min,
  max,
  step,
  isSheet,
  anchorEl,
  onClose,
  onSelect,
  offRow = false,
  onSelectOff,
}: UseRestTimeWheelArgs) => {
  const values = useMemo(() => buildValues(min, max, step), [min, max, step])
  // The wheel rows: `null` is the "off" row, a number is a rest time.
  const rows = useMemo<(number | null)[]>(
    () => (offRow ? [null, ...values] : values),
    [offRow, values],
  )

  const [index, setIndex] = useState(() => {
    const chosen = nearestIndex(values, value)
    return offRow ? chosen + 1 : chosen
  })
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null)
  // Wheel row count in sheet mode. Must be odd so the centre row is always
  // selectable and the scroll-snap centre lands on an item boundary.
  const [sheetRows, setSheetRows] = useState(DEFAULT_VISIBLE_ITEMS)

  // Sheet mode never waits on popover measurement, so it is ready immediately.
  const ready = isSheet || pos !== null

  const popoverRef = useRef<HTMLDivElement | null>(null)
  const listRef = useRef<HTMLUListElement | null>(null)

  /* ---- derive wheel row count from the sheet height (sheet mode only) ---- */
  useLayoutEffect(() => {
    if (!isSheet) return undefined
    if (typeof window === "undefined") return undefined

    const compute = () => {
      const sheetHeight = window.innerHeight * 0.5
      const usable = Math.max(ITEM_HEIGHT * 3, sheetHeight - SHEET_CHROME)
      const raw = Math.floor(usable / ITEM_HEIGHT)
      // Keep it odd: centre row == selected row.
      let rows = raw % 2 === 1 ? raw : raw - 1
      rows = clamp(rows, 3, 15)
      setSheetRows(rows)
    }

    compute()
    window.addEventListener("resize", compute)
    return () => window.removeEventListener("resize", compute)
  }, [isSheet])

  /* ---- position under the anchor, flipping above when there is no room ----
     Skipped entirely in sheet mode. */
  useLayoutEffect(() => {
    if (isSheet) return undefined
    if (!anchorEl || typeof anchorEl.getBoundingClientRect !== "function") return undefined

    const measure = () => {
      const rect = anchorEl.getBoundingClientRect()
      const height = LIST_HEIGHT + PICKER_CHROME
      const left = clamp(
        rect.left,
        EDGE_MARGIN,
        Math.max(EDGE_MARGIN, window.innerWidth - POPOVER_WIDTH - EDGE_MARGIN),
      )
      let top = rect.bottom + POPOVER_GAP
      if (top + height > window.innerHeight - EDGE_MARGIN) {
        const above = rect.top - height - POPOVER_GAP
        top = above >= EDGE_MARGIN ? above : Math.max(EDGE_MARGIN, window.innerHeight - height - EDGE_MARGIN)
      }
      setPos({ left, top })
    }

    const onWindowScroll = (event: Event) => {
      if (popoverRef.current?.contains(event.target as Node | null)) return
      measure()
    }

    measure()
    window.addEventListener("resize", measure)
    window.addEventListener("scroll", onWindowScroll, true)
    return () => {
      window.removeEventListener("resize", measure)
      window.removeEventListener("scroll", onWindowScroll, true)
    }
  }, [anchorEl, isSheet])

  /* ---- park the list on the initial value (runs once the list exists,
     and again whenever the row count changes so the wheel stays aligned). ---- */
  useLayoutEffect(() => {
    const el = listRef.current
    if (!el) return
    el.scrollTop = index * ITEM_HEIGHT
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, sheetRows])

  /* ---- take focus once the list exists ---- */
  useEffect(() => {
    if (ready) listRef.current?.focus({ preventScroll: true })
  }, [ready])

  /* ---- dismiss on outside click (popover mode only — the sheet has a
     backdrop that handles its own click). ---- */
  useEffect(() => {
    if (isSheet) return undefined
    const onPointerDown = (event: Event) => {
      const target = event.target as Node | null
      if (popoverRef.current?.contains(target as Node | null)) return
      if (anchorEl?.contains?.(target as Node | null)) return
      onClose?.()
    }
    document.addEventListener("mousedown", onPointerDown, true)
    document.addEventListener("touchstart", onPointerDown, true)
    return () => {
      document.removeEventListener("mousedown", onPointerDown, true)
      document.removeEventListener("touchstart", onPointerDown, true)
    }
  }, [anchorEl, onClose, isSheet])

  const commit = useCallback(
    (next: number | null) => {
      if (next === null) onSelectOff?.()
      else onSelect?.(next)
      onClose?.()
    },
    [onSelect, onSelectOff, onClose],
  )

  const scrollToIndex = useCallback((next: number) => {
    const el = listRef.current
    if (!el) return
    el.scrollTo({ top: next * ITEM_HEIGHT, behavior: "smooth" })
  }, [])

  const handleScroll = useCallback(() => {
    const el = listRef.current
    if (!el) return
    setIndex(clamp(Math.round(el.scrollTop / ITEM_HEIGHT), 0, rows.length - 1))
  }, [rows.length])

  const handleKeyDown = useCallback(
    (event: KeyboardEvent<HTMLDivElement>) => {
      switch (event.key) {
        case "ArrowDown": {
          event.preventDefault()
          const next = clamp(index + 1, 0, rows.length - 1)
          setIndex(next)
          scrollToIndex(next)
          break
        }
        case "ArrowUp": {
          event.preventDefault()
          const next = clamp(index - 1, 0, rows.length - 1)
          setIndex(next)
          scrollToIndex(next)
          break
        }
        case "Enter":
        case " ": {
          event.preventDefault()
          commit(rows[index])
          break
        }
        case "Escape": {
          event.preventDefault()
          event.stopPropagation()
          onClose?.()
          break
        }
        case "Tab": {
          onClose?.()
          break
        }
        default:
          break
      }
    },
    [index, rows, commit, onClose, scrollToIndex],
  )

  return {
    values,
    rows,
    index,
    setIndex,
    pos,
    sheetRows,
    ready,
    popoverRef,
    listRef,
    commit,
    scrollToIndex,
    handleScroll,
    handleKeyDown,
  }
}
