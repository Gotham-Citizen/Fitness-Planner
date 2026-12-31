// React
import { type KeyboardEvent as ReactKeyboardEvent, type ReactNode, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom"

// Hooks
import { useDialogFocus, useEscapeToClose } from "../../../hooks/index"

// Utils
import { applyCssStyle } from "../../../utils/index"

// Styles
import "../../../styles/wheel-sheet.css"

/* Must stay in sync with --wheel-item-h in styles/wheel-sheet.css. */
const ITEM_HEIGHT = 44
/* Rows visible in the sheet. Fixed so the short lists (1–6 days) still read
   as a wheel instead of a static list. Kept odd so the centre row is the
   selected one. */
const ROWS = 5

/**
 * Scroll wheel sheet for a short list of numbers, such as "days per week".
 * Same panel, grabber, centre band and native scroll-snap as the day picker
 * sheet: scrolling moves the highlight, tapping a row commits it and closes.
 * Backdrop and Esc keep the current value.
 */
type NumberWheelSheetProps = {
  label: string
  values: number[]
  value: number
  formatValue?: (value: number) => ReactNode
  onChange?: (value: number) => void
  onClose?: () => void
}

export const NumberWheelSheet = ({
  label,
  values,
  value,
  formatValue = (next) => String(next),
  onChange,
  onClose,
}: NumberWheelSheetProps) => {
  const baseId = useId()
  const valueIndex = Math.max(0, values.indexOf(value))
  const [index, setIndex] = useState(valueIndex)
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

  // Park the wheel on the current value when the sheet opens. The list's
  // vertical padding cancels the centring offset, so the offset is just the
  // row index times the row height.
  useLayoutEffect(() => {
    listRef.current!.scrollTop = valueIndex * ITEM_HEIGHT
  }, [valueIndex])

  // Take focus once the list exists so the keyboard works immediately.
  useEffect(() => {
    listRef.current?.focus({ preventScroll: true })
  }, [])

  const scrollToIndex = (next: number) => {
    const el = listRef.current
    if (!el) return
    el.scrollTo({ top: next * ITEM_HEIGHT, behavior: "smooth" })
  }

  const handleScroll = () => {
    const el = listRef.current
    if (!el) return
    setIndex(Math.min(values.length - 1, Math.max(0, Math.round(el.scrollTop / ITEM_HEIGHT))))
  }

  // Always report the tapped row: the wheel may open on a placeholder value
  // when nothing is chosen yet, so "unchanged" can still be a first answer.
  const commit = (next: number) => {
    onChange?.(next)
    onClose?.()
  }

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    switch (event.key) {
      case "ArrowDown": {
        event.preventDefault()
        const next = Math.min(values.length - 1, index + 1)
        setIndex(next)
        scrollToIndex(next)
        break
      }
      case "ArrowUp": {
        event.preventDefault()
        const next = Math.max(0, index - 1)
        setIndex(next)
        scrollToIndex(next)
        break
      }
      case "Enter":
      case " ": {
        event.preventDefault()
        commit(values[index])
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
              applyCssStyle(el, { "--wheel-sheet-rows": String(ROWS) })
            }}
            className="wheel-sheet-list"
            role="listbox"
            tabIndex={0}
            aria-label={label}
            aria-activedescendant={`${baseId}-option-${index}`}
            onScroll={handleScroll}
          >
            {values.map((option, i) => (
              <li
                key={option}
                id={`${baseId}-option-${i}`}
                role="option"
                aria-selected={i === index}
                className={`wheel-sheet-item${i === index ? " is-active" : ""}`}
                onClick={() => commit(option)}
              >
                {formatValue(option)}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>,
    document.body,
  )
}
