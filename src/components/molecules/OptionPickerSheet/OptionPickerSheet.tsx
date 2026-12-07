// React
import type { CSSProperties, ReactNode } from "react"

// Components
import { BottomSheet } from "../BottomSheet/BottomSheet"
import { useBottomSheetClose } from "../BottomSheet/BottomSheetCloseContext"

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
  onClose,
}: OptionPickerSheetProps<Value>) => {
  const animatedClose = useBottomSheetClose()
  const close = animatedClose || onClose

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
            <div
              key={opt.value}
              className={`item menu-item${active ? " is-active" : ""}${opt.className ? ` ${opt.className}` : ""}`}
              style={opt.style}
              data-theme={opt.dataTheme}
              role="button"
              tabIndex={0}
              aria-pressed={active}
              aria-label={opt.label}
              onClick={() => pick(opt.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault()
                  pick(opt.value)
                }
              }}
            >
              <div className="grow"><div className="tt">{opt.label}</div></div>
              <span className="menu-on" aria-hidden={!active}>
                <svg className="icn" data-icon="check" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                  <path d="m4.8 12.6 4.8 4.8L19.2 6.8"></path>
                </svg>
              </span>
            </div>
          )
        })}
        <div style={{ height: "4px" }}></div>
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
