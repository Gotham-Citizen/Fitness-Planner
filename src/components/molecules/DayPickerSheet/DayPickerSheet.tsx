// React
import { type KeyboardEvent as ReactKeyboardEvent, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom"

// Hooks
import { useDialogFocus, useEscapeToClose } from "../../../hooks/index"

// Utils
import { weekdayName } from "../../../lib/index"
import { applyCssStyle } from "../../../utils/index"
import { clamp } from "../../../utils/math"

// Styles
import "../../../styles/wheel-sheet.css"

/* Must stay in sync with --wheel-item-h in styles/wheel-sheet.css. */
const ITEM_HEIGHT = 44
const DEFAULT_ROWS = 5
const MIN_ROWS = 3
const MAX_ROWS = 15
/* Sheet chrome above and below the list: grabber, title, panel padding and
   the safe area. Mirrors the reserve in RestTimePicker. */
const SHEET_CHROME = 76
/* The day list repeats, so the wheel can loop forever in both directions.
   Rendering an odd number of copies lets it start on the middle copy and
   silently recentre when it drifts one copy away from it. */
const COPIES = 5
const MIDDLE_COPY = Math.floor(COPIES / 2)

const mod = (n: number, m: number) => ((n % m) + m) % m

/**
 * Weekday picker sheet for "Loop starts on". Mirrors the rest-time picker
 * sheet: the same full-width, half-height panel with grabber, and the same
 * native drag — a scroll-snap list with momentum and fading edges where the
 * centre row is highlighted. Dragging only moves the highlight; tapping a
 * row commits it and closes. Backdrop and Esc keep the current value.
 */
type DayPickerSheetProps = {
  /** Weekday numbers, 0 = Sunday, in display order. */
  days: number[]
  value: number
  onChange?: (day: number) => void
  onClose?: () => void
  label: string
  locale?: string
  /** Extra note shown after a weekday (e.g. the split scheduled on it). */
  noteForDay?: ((day: number) => string | null) | null
}

export const DayPickerSheet = ({
  days,
  value,
  onChange,
  onClose,
  label,
  locale = "en",
  noteForDay = null,
}: DayPickerSheetProps) => {
  const valueIndex = Math.max(0, days.indexOf(value))
  const [index, setIndex] = useState(valueIndex)
  const copyHeight = days.length * ITEM_HEIGHT
  // Every day appears COPIES times so scrolling never reaches an end; the
  // middle copy is the one with the real option ids / aria wiring.
  const wheelDays = useMemo(
    () => Array.from({ length: COPIES }, (_, copy) => (
      days.map((day) => ({ copy, day }))
    )).flat(),
    [days],
  )
  // Rows visible in the sheet. Derived from 50vh like RestTimePicker, kept
  // odd so the middle row is always the selected one. With the whole day
  // list visible (7 rows) option 0 is on screen from the start.
  const [rows, setRows] = useState(DEFAULT_ROWS)
  const listRef = useRef<HTMLUListElement | null>(null)
  const sheetRef = useRef<HTMLDivElement | null>(null)

  useEscapeToClose(onClose)
  useDialogFocus(sheetRef)

  // Lock the page behind the modal, like every other sheet.
  useEffect(() => {
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = "hidden"
    return () => {
      document.body.style.overflow = prevOverflow
    }
  }, [])

  // Fit the list to the sheet height (runs again on resize).
  useLayoutEffect(() => {
    const compute = () => {
      const usable = Math.max(ITEM_HEIGHT * MIN_ROWS, window.innerHeight * 0.5 - SHEET_CHROME)
      const raw = Math.floor(usable / ITEM_HEIGHT)
      // Keep it odd: the centre row == the selected row.
      const next = raw % 2 === 1 ? raw : raw - 1
      setRows(clamp(next, MIN_ROWS, MAX_ROWS))
    }

    compute()
    window.addEventListener("resize", compute)
    return () => window.removeEventListener("resize", compute)
  }, [])

  // Park the list on the middle copy's current day when the sheet opens.
  // The padding above the items cancels the centring offset, so the row
  // offset is just the copy start + index * item height.
  useLayoutEffect(() => {
    listRef.current!.scrollTop = MIDDLE_COPY * copyHeight + valueIndex * ITEM_HEIGHT
  }, [copyHeight, valueIndex])

  // Take focus once the list exists so the keyboard works immediately.
  useEffect(() => {
    listRef.current?.focus({ preventScroll: true })
  }, [])

  // Move one row in either direction; the wheel loops, so stepping past
  // Saturday lands on Sunday again.
  const moveBy = (delta: number) => {
    const el = listRef.current
    if (!el) return
    el.scrollTo({ top: el.scrollTop + delta * ITEM_HEIGHT, behavior: "smooth" })
  }

  const handleScroll = () => {
    const el = listRef.current
    if (!el) return
    // Keep the wheel away from the physical ends by jumping exactly one
    // copy. Copy boundaries line up with day boundaries, so the jump is
    // invisible and keeps the loop endless in both directions.
    const low = copyHeight
    const high = el.scrollHeight - el.clientHeight - copyHeight
    if (el.scrollTop < low) el.scrollTop += copyHeight
    else if (el.scrollTop > high) el.scrollTop -= copyHeight
    setIndex(mod(Math.round(el.scrollTop / ITEM_HEIGHT), days.length))
  }

  const commit = (day: number) => {
    if (day !== value) onChange?.(day)
    onClose?.()
  }

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    switch (event.key) {
      case "ArrowDown": {
        event.preventDefault()
        moveBy(1)
        break
      }
      case "ArrowUp": {
        event.preventDefault()
        moveBy(-1)
        break
      }
      case "Enter":
      case " ": {
        event.preventDefault()
        commit(days[index])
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
  }

  return createPortal(
    <div className="wheel-sheet-backdrop" role="presentation" onClick={onClose}>
      <div
        ref={sheetRef}
        className="wheel-sheet"
        role="dialog"
        aria-modal="true"
        aria-label={label}
        onClick={(event) => event.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        <h3 className="wheel-sheet-title">{label}</h3>
        <div className="wheel-sheet-body">
          <div className="wheel-sheet-band" aria-hidden="true" />
          <ul
            ref={(el) => {
              listRef.current = el
              applyCssStyle(el, { "--wheel-sheet-rows": String(rows) })
            }}
            className="wheel-sheet-list"
            role="listbox"
            tabIndex={0}
            aria-label={label}
            aria-activedescendant={`wheel-sheet-option-${index}`}
            onScroll={handleScroll}
          >
            {wheelDays.map(({ copy, day }) => {
              const i = days.indexOf(day)
              const isMiddle = copy === MIDDLE_COPY
              const note = noteForDay?.(day)
              return (
                <li
                  key={`${copy}-${day}`}
                  id={isMiddle ? `wheel-sheet-option-${i}` : undefined}
                  role="option"
                  // Only the middle copy carries the listbox selection;
                  // the other copies exist for the endless scroll only.
                  aria-selected={isMiddle ? i === index : undefined}
                  className={`wheel-sheet-item${i === index ? " is-active" : ""}`}
                  onClick={() => commit(day)}
                >
                  {weekdayName(day, locale)}
                  {note ? <span className="wheel-sheet-item-note"> · {note}</span> : null}
                </li>
              )
            })}
          </ul>
        </div>
      </div>
    </div>,
    document.body,
  )
}
