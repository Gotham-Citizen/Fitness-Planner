import { type ReactNode, useRef } from "react";
import { createPortal } from "react-dom"

import { useTranslation } from "react-i18next"

// Hooks
import { useDialogFocus } from "../../../hooks/index"

import { formatRestSecs } from "./formatRest"
import { useRestTimeWheel } from "./useRestTimeWheel"

import { applyCssStyle } from "../../../utils/index"

import "../../../styles/wheel-sheet.css"
import "./RestTimePicker.css"

/**
 * Android-style wheel picker for rest time.
 *
 * presentation="popover" (default)
 *   Anchored bubble next to `anchorEl`. Requires a real DOM element for
 *   `anchorEl`, otherwise it renders nothing.
 *
 * presentation="sheet"
 *   Bottom sheet that spans the full viewport width and is half the viewport
 *   tall. `anchorEl` is ignored. The wheel row count is derived from the sheet
 *   height so the band stays centered as the screen changes.
 *
 * Scroll to highlight, tap the highlighted row or press Enter to confirm.
 * Backdrop / Esc / Tab cancels.
 */
type RestTimePickerProps = {
  value: number
  onSelect?: (secs: number) => void
  onClose?: () => void
  min?: number
  max?: number
  step?: number
  /** Element the popover hangs off; ignored in sheet mode. */
  anchorEl?: HTMLElement | null
  formatValue?: (secs: number) => ReactNode
  ariaLabel?: string
  presentation?: "popover" | "sheet"
  /** Sheet mode: label of the first wheel row that turns rest off. */
  offLabel?: string
  /** Sheet mode: adds the "off" row when set. */
  onSelectOff?: () => void
}

export const RestTimePicker = ({
  value,
  onSelect,
  onClose,
  min = 30,
  max = 180,
  step = 15,
  anchorEl = null,
  formatValue = formatRestSecs,
  ariaLabel,
  presentation = "popover",
  offLabel,
  onSelectOff,
}: RestTimePickerProps) => {
  const { t } = useTranslation()
  const isSheet = presentation === "sheet"
  const sheetRef = useRef<HTMLDivElement | null>(null)
  useDialogFocus(sheetRef, { enabled: isSheet })

  const {
    rows,
    index,
    setIndex,
    pos,
    sheetRows,
    popoverRef,
    listRef,
    commit,
    scrollToIndex,
    handleScroll,
    handleKeyDown,
  } = useRestTimeWheel({
    value,
    min,
    max,
    step,
    isSheet,
    anchorEl,
    onClose,
    onSelect,
    offRow: isSheet && onSelectOff != null,
    onSelectOff,
  })

  if (!isSheet && !pos) return null

  // CSS custom properties drive --rtd-list-h / --rtd-pad-h in sheet mode, and
  // the shared wheel-sheet list height uses --wheel-sheet-rows.
  const sheetVars = isSheet
    ? { "--rtd-rows": String(sheetRows), "--wheel-sheet-rows": String(sheetRows) }
    : undefined
  const positionStyle = isSheet || !pos
    ? sheetVars
    : { left: `${pos.left}px`, top: `${pos.top}px` }

  const picker = (
    <div
      ref={(el) => {
        if (isSheet) sheetRef.current = el
        else popoverRef.current = el
        applyCssStyle(el, positionStyle)
      }}
      className={`rest-time-picker${isSheet ? " rest-time-picker--sheet" : ""}`}
      onKeyDown={handleKeyDown}
      onClick={isSheet ? (e) => e.stopPropagation() : undefined}
      role={isSheet ? "dialog" : "presentation"}
      aria-modal={isSheet ? "true" : undefined}
      aria-label={isSheet ? ariaLabel : undefined}
    >
      {isSheet ? <h3 className="wheel-sheet-title">{t("editWorkout.restTimeTitle")}</h3> : null}
      <div className="wheel-sheet-body">
        <div className="rest-time-picker__band" aria-hidden="true" />
        <ul
          ref={listRef}
          className="rest-time-picker__list"
          role="listbox"
          tabIndex={0}
          aria-label={ariaLabel}
          aria-activedescendant={`rest-time-option-${index}`}
          onScroll={handleScroll}
        >
          {rows.map((row, i) => (
            <li
              key={row ?? "off"}
              id={`rest-time-option-${i}`}
              role="option"
              aria-selected={i === index}
              className={`rest-time-picker__item${i === index ? " is-active" : ""}`}
              onClick={() => {
                if (i === index) {
                  commit(row)
                } else {
                  setIndex(i)
                  scrollToIndex(i)
                }
              }}
            >
              {row === null ? offLabel ?? t("editWorkout.restOff") : formatValue(row)}
            </li>
          ))}
        </ul>
      </div>
    </div>
  )

  if (isSheet) {
    return createPortal(
      <div
        className="rest-time-sheet-backdrop"
        role="presentation"
        onClick={onClose}
      >
        {picker}
      </div>,
      document.body,
    )
  }

  return createPortal(picker, document.body)
}
