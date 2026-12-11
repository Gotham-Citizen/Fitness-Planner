// React
import { useId } from "react"

// Hooks
import { useWheelDrag } from "./useWheelDrag"

// Utils
import { weekdayName } from "../../../lib/schedule"

// Styles
import "./DayWheel.css"

/**
 * Vertical weekday wheel for narrow viewports. Drag follows the pointer,
 * a release keeps the momentum, and the wheel always settles on the nearest
 * row. The centre row is the brightest; rows fade toward the top and bottom.
 */
type DayWheelProps = {
  /** Weekday numbers, 0 = Sunday, in display order. */
  days: number[]
  value: number
  onChange?: (day: number) => void
  label: string
  locale?: string
  noteForDay?: ((day: number) => string | null) | null
  disabled?: boolean
  className?: string
}

export const DayWheel = ({
  days,
  value,
  onChange,
  label,
  locale = "en",
  noteForDay = null,
  disabled = false,
  className = "",
}: DayWheelProps) => {
  const baseId = useId()
  const valueIndex = Math.max(0, days.indexOf(value))
  const {
    viewportRef,
    trackRef,
    activeIndex,
    dragging,
    onPointerDown,
    onPointerMove,
    onPointerUp,
    onPointerCancel,
    onLostPointerCapture,
    onKeyDown,
  } = useWheelDrag({
    count: days.length,
    valueIndex,
    onCommit: (index) => onChange?.(days[index]),
    disabled,
  })

  const rootClass = [
    "day-wheel",
    dragging ? "is-dragging" : "",
    disabled ? "is-disabled" : "",
    className,
  ].filter(Boolean).join(" ")

  return (
    <div
      ref={viewportRef}
      className={rootClass}
      role="listbox"
      aria-label={label}
      aria-activedescendant={`${baseId}-opt-${activeIndex}`}
      aria-disabled={disabled || undefined}
      tabIndex={disabled ? -1 : 0}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      onLostPointerCapture={onLostPointerCapture}
      onKeyDown={onKeyDown}
    >
      <div className="day-wheel-fade" role="presentation">
        <div ref={trackRef} className="day-wheel-track" role="presentation">
          {days.map((day, index) => {
            const note = noteForDay?.(day)
            return (
              <div
                key={day}
                id={`${baseId}-opt-${index}`}
                role="option"
                aria-selected={day === value}
                className={`day-wheel-item${index === activeIndex ? " is-active" : ""}`}
                data-distance={Math.min(3, Math.abs(index - activeIndex))}
              >
                <span className="day-wheel-label">{weekdayName(day, locale)}</span>
                {note ? <span className="day-wheel-note">{note}</span> : null}
              </div>
            )
          })}
        </div>
      </div>
      <div className="day-wheel-band" aria-hidden="true" />
    </div>
  )
}
