// React
import type { CSSProperties, ReactNode } from "react"

import { applyCssStyle } from "../../../utils/index"

// Components
import { BottomSheet, useBottomSheetClose } from ".."

export type PickerOption<Value extends string | number> = {
  value: Value
  label: string
  /** Extra class for this row (e.g. theme swatches). */
  className?: string
  /** Inline style for this row (used by the theme picker swatches). */
  style?: CSSProperties
  /** `data-theme` attribute, used by theme preview rows. */
  dataTheme?: string
}

export type OptionPickerSheetProps<Value extends string | number = string> = {
  title: ReactNode
  subtitle?: ReactNode
  options?: PickerOption<Value>[]
  value?: Value | null
  onPick?: (value: Value) => void
  onClose?: () => void
}

const OptionPickerContent = <Value extends string | number>({
  title,
  subtitle,
  options,
  value,
  onPick,
}: OptionPickerSheetProps<Value>) => {
  const close = useBottomSheetClose()!

  const pick = (next: Value) => {
    if (next !== value) onPick?.(next)
    close?.()
  }

  return (
    <>
      <h3 className="rir-sheet-title">{title}</h3>
      {subtitle ? <div className="rir-sheet-subtitle">{subtitle}</div> : null}
      <div className="list menu-list effpick">
        {(options || []).map((opt) => {
          const active = value === opt.value
          return (
            <button
              key={opt.value}
              type="button"
              className={`item menu-item${active ? " is-active" : ""}${opt.className ? ` ${opt.className}` : ""}`}
              ref={(el) => applyCssStyle(el, opt.style)}
              data-theme={opt.dataTheme}
              aria-pressed={active}
              aria-label={opt.label}
              onClick={() => pick(opt.value)}
            >
              <span className="grow"><span className="tt">{opt.label}</span></span>
              <span className="menu-on" aria-hidden={!active}>
                <svg className="icn" data-icon="check" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                  <path d="m4.8 12.6 4.8 4.8L19.2 6.8"></path>
                </svg>
              </span>
            </button>
          )
        })}
        <div ref={(el) => applyCssStyle(el, { height: "var(--space-1)" })}></div>
      </div>
    </>
  )
}

export const OptionPickerSheet = <Value extends string | number = string>({
  title,
  subtitle,
  options,
  value,
  onPick,
  onClose,
}: OptionPickerSheetProps<Value>) => (
  <BottomSheet label={title as string} onClose={onClose}>
    <OptionPickerContent
      title={title}
      subtitle={subtitle}
      options={options}
      value={value}
      onPick={onPick}
      onClose={onClose}
    />
  </BottomSheet>
)
