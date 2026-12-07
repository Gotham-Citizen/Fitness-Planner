// Types
import type { MouseEventHandler, ReactNode } from "react"

/** One tap-to-select card in the signup wizard. */
export type OptionButtonProps = {
  /** React key for the generated card. */
  key: string | number
  selected: boolean
  onClick: MouseEventHandler<HTMLButtonElement>
  children: ReactNode
  className?: string
}

// Tap-to-select option card — mirrors the retake questionnaire's
// question-option (aria-pressed + is-selected highlight).
export const optionButton = ({
  key: optionKey,
  selected,
  onClick,
  children,
  className = "",
}: OptionButtonProps) => (
  <button
    key={optionKey}
    type="button"
    className={`auth-option${selected ? " is-selected" : ""} ${className}`}
    onClick={onClick}
    aria-pressed={selected}
  >
    {children}
  </button>
)

// Field label above a group of option cards (replaces label + select).
export const optionField = (labelText: ReactNode, children: ReactNode) => (
  <div className="auth-field">
    <span className="auth-field-label">{labelText}</span>
    {children}
  </div>
)
