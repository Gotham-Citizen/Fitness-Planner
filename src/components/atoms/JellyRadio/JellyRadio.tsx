// Components
import { type JellyOption, SIZES } from "./jellyRadioModel";
import { useJellyChips } from "./useJellyChips"

// Utils
import { applyCssStyle } from "../../../utils/index"

// Styles
import "./JellyRadio.css"

/**
 * Jelly radio: chips whose chosen one swells (scale) while its neighbours step
 * back and get pushed aside, driven by springs so the shape overshoots and
 * settles ("jelly"). Same physics as the reference implementation, without an
 * animation dependency: each chip integrates a spring per axis and writes its
 * own transform, so no React render happens per frame.
 *
 * `items` are plain values or `{ value, label, icon, disabled }`. `label` is
 * display only; `onChange(value, index)` reports the untouched `value`, and
 * `index` is -1 when `allowDeselect` clears the selection.
 */
/** A chip group whose selection springs between options. */
export type JellyRadioProps = {
  items?: readonly JellyOption[] | null
  value?: unknown
  defaultValue?: unknown
  onChange?: (value: unknown, index: number) => void
  allowDeselect?: boolean
  chipColor?: string
  activeColor?: string
  textColor?: string
  activeTextColor?: string
  size?: keyof typeof SIZES
  gap?: number
  radius?: number
  swell?: number
  barge?: number
  shrink?: number
  jelly?: number
  bounce?: number
  stagger?: number
  stiffness?: number
  disabled?: boolean
  ariaLabel: string
  className?: string
}

export const JellyRadio = ({
  items,
  value,
  defaultValue = null,
  onChange,
  // Clicking the active chip clears the choice (a nullable filter).
  allowDeselect = false,
  chipColor = "var(--bg-hover)",
  activeColor = "var(--accent)",
  textColor = "var(--text)",
  activeTextColor = "var(--on-accent)",
  size = "md",
  gap = 8,
  radius = 18,
  swell = 0.2,
  barge = 6,
  shrink = 0.05,
  jelly = 1,
  bounce = 0.25,
  stagger = 22,
  stiffness = 580,
  disabled = false,
  /** Names the group for screen readers — always pass a translated string. */
  ariaLabel,
  className = "",
}: JellyRadioProps) => {
  const { list, at, groupRef, chipRefs, chipHeight, fontSize, padX, commit, handleKeyDown } = useJellyChips({
    items,
    value,
    defaultValue,
    onChange,
    disabled,
    allowDeselect,
    swell,
    barge,
    shrink,
    jelly,
    bounce,
    stagger,
    stiffness,
    size,
    gap,
  })

  if (list.length === 0) return null

  const firstEnabled = list.findIndex((item) => !item.disabled)
  const tabStop = at !== -1 ? at : firstEnabled

  return (
    <div
      ref={(el) => {
        groupRef.current = el
        applyCssStyle(el, {
          "--jr-chip": chipColor,
          "--jr-active": activeColor,
          "--jr-text": textColor,
          "--jr-active-text": activeTextColor,
          "--jr-gap": `${gap}px`,
          "--jr-radius": `${radius}px`,
          "--jr-h": `${chipHeight}px`,
          "--jr-font": `${fontSize}px`,
          "--jr-px": `${padX}px`,
        })
      }}
      role="radiogroup"
      aria-label={ariaLabel}
      data-disabled={disabled ? "" : undefined}
      className={`jelly-radio${className ? ` ${className}` : ""}`}
    >
      {list.map((item, i) => (
        <button
          key={i}
          ref={(el) => { chipRefs.current[i] = el }}
          type="button"
          role="radio"
          aria-checked={i === at}
          tabIndex={i === tabStop ? 0 : -1}
          disabled={disabled || item.disabled}
          className="jelly-radio__chip"
          data-on={i === at ? "true" : "false"}
          onClick={(event) => commit(i, event.detail === 0)}
          onKeyDown={(event) => handleKeyDown(event, i)}
        >
          <span className="jelly-radio__skin">
            {item.icon != null && <span className="jelly-radio__icon" aria-hidden="true">{item.icon}</span>}
            <span className="jelly-radio__label">{item.label}</span>
          </span>
        </button>
      ))}
    </div>
  )
}
