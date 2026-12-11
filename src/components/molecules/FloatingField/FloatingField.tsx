// React
import { useId } from "react"

import type { InputHTMLAttributes, ReactNode } from "react"

// Components
import { TextInput } from "../../atoms/index.js"

// Styles
import "./FloatingField.css"

export type FloatingFieldProps = {
  /** The label: it rests inside the box, then rides the top border. */
  label: ReactNode
  /** Standing requirement/hint under the field; it never disappears. */
  hint?: ReactNode
  id?: string
  className?: string
  /** Styles the input itself (e.g. the auth form's `.auth-input`). */
  inputClassName?: string
  hintId?: string
} & Omit<InputHTMLAttributes<HTMLInputElement>, "className" | "id" | "placeholder">

/**
 * Text field with a floating label and a standing hint (molecule).
 *
 * The label rests inside the box while the field is empty and unfocused; it
 * rises onto the box's top border once the field is focused or holds a value,
 * and stays there. The border is built around a gap the width of the floated
 * label, so the line stops before the text instead of running through it, and
 * the label carries no background of its own. The floated state paints the
 * border and the label in the theme accent. The hint under the field never
 * disappears, so the requirement is readable before and during entry.
 *
 * Props mirror TextInput (`value`, `onChange`, `type`, …). `label` and `hint`
 * are the two strings the pattern needs; `inputClassName` styles the input
 * itself (e.g. the auth form's `.auth-input`).
 */
export const FloatingField = ({
  label,
  hint,
  id,
  className = "",
  inputClassName = "",
  hintId,
  ...rest
}: FloatingFieldProps) => {
  const autoId = useId()
  const fieldId = id ?? `floating-field-${autoId}`
  const helpId = hint ? hintId ?? `${fieldId}-hint` : undefined
  // Keep any caller-supplied description (e.g. the form's error line).
  const describedBy = [rest["aria-describedby"], helpId].filter(Boolean).join(" ") || undefined
  const cls = ["floating-field", className].filter(Boolean).join(" ")
  const inputCls = ["floating-field__input", inputClassName].filter(Boolean).join(" ")

  return (
    <div className={cls}>
      {/* The label is positioned against the input's own box, not the whole
          field, so it centres in the input and not over the hint line. */}
      <div className="floating-field__box">
        <TextInput
          {...rest}
          id={fieldId}
          className={inputCls}
          aria-describedby={describedBy}
          /* A single space: never visible, only lets CSS read "empty". */
          placeholder=" "
        />
        <label className="floating-field__label" htmlFor={fieldId}>
          {label}
        </label>
        {/* The frame draws the border and holds a real gap open where the
            floated label sits, so no line runs behind the text. */}
        <div className="floating-field__frame" aria-hidden="true">
          <span className="floating-field__frame-body" />
          <span className="floating-field__frame-start" />
          {/* An invisible copy of the floated label: its width is the gap. */}
          <span className="floating-field__frame-gap">{label}</span>
          <span className="floating-field__frame-end" />
        </div>
      </div>
      {hint ? (
        <p className="floating-field__hint" id={helpId}>
          {hint}
        </p>
      ) : null}
    </div>
  )
}
