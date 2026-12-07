import type { ReactNode } from "react"

import "./SegmentedToggle.css"

/**
 * Segmented option toggle. `options` are either plain values (label defaults
 * to the value, uppercased when `uppercase`) or `{ value, label }` objects.
 *
 * Base styles live in SegmentedToggle.css; consumers may override them via
 * `className` / `buttonClassName`.
 */
/** One option: a bare value, or a value carrying its own label. */
export type SegmentedOption<T extends string | number> = T | { value: T; label: ReactNode }

export type SegmentedToggleProps<T extends string | number> = {
  options?: readonly SegmentedOption<T>[]
  /** Currently selected value; compared by identity to each option. */
  value: T
  disabled?: boolean
  disableSelected?: boolean
  onPick?: (value: T) => void
  ariaLabel?: string
  uppercase?: boolean
  className?: string
  buttonClassName?: string
}

export const SegmentedToggle = <T extends string | number,>({
  options,
  value,
  disabled = false,
  disableSelected = true,
  onPick,
  ariaLabel,
  uppercase = false,
  className = "",          // e.g. "unit-toggle"
  buttonClassName = "",    // e.g. "unit-toggle-button"
}: SegmentedToggleProps<T>) => {
  return (
    <div
      className={["segmented-toggle", className].filter(Boolean).join(" ")}
      role="group"
      aria-label={ariaLabel}
    >
      {(options || []).map((opt) => {
        const v = typeof opt === "object" ? opt.value : opt
        const label =
          typeof opt === "object"
            ? opt.label
            : uppercase
              ? String(opt).toUpperCase()
              : opt
        const selected = value === v
        return (
          <button
            key={v}
            type="button"
            className={[
              "segmented-toggle-button",
              buttonClassName,
              selected ? "is-selected" : "",
            ].filter(Boolean).join(" ")}
            onClick={() => onPick?.(v)}
            disabled={disabled || (disableSelected && selected)}
            aria-pressed={selected}
          >
            {label}
          </button>
        )
      })}
    </div>
  )
}