// React
import { useId } from "react"

// Components
import { TextInput } from "../../atoms/index.js"

// Styles
import "./FloatingField.css"

/**
 * Text field with a floating label and a standing hint (molecule).
 *
 * The label rests inside the box while the field is empty and unfocused; it
 * rises onto the box's top border once the field is focused or holds a value,
 * and stays there. A fieldset legend opens a gap in the border exactly as wide
 * as the label, so the line never runs through the text. The floated state
 * paints the border and the label in the theme accent. The hint under the
 * field never disappears, so the requirement is readable before and during
 * entry.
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
}) => {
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
        {/* The visible label sits on this border; the legend is its invisible
            twin, so the gap in the line matches the text exactly. */}
        <fieldset className="floating-field__outline" aria-hidden="true">
          <legend className="floating-field__legend">{label}</legend>
        </fieldset>
      </div>
      {hint ? (
        <p className="floating-field__hint" id={helpId}>
          {hint}
        </p>
      ) : null}
    </div>
  )
}
