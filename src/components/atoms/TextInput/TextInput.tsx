// React
import type { InputHTMLAttributes, Ref, TextareaHTMLAttributes } from "react"

// Styles
import "./TextInput.css"

type TextInputFieldProps<T extends HTMLElement> = {
  className?: string
  inputRef?: Ref<T> | null
  ref?: Ref<T> | null
}

/** Field props, narrowed to the element `multiline` selects. */
export type TextInputProps =
  | ({ multiline?: false } & TextInputFieldProps<HTMLInputElement> & InputHTMLAttributes<HTMLInputElement>)
  | ({ multiline: true } & TextInputFieldProps<HTMLTextAreaElement> & TextareaHTMLAttributes<HTMLTextAreaElement>)

/** The wrapper's own props split off, leaving the attributes for the element. */
type FieldParts =
  | {
      multiline: false
      className: string
      inputRef: Ref<HTMLInputElement> | null
      ref: Ref<HTMLInputElement> | null
      rest: InputHTMLAttributes<HTMLInputElement>
    }
  | {
      multiline: true
      className: string
      inputRef: Ref<HTMLTextAreaElement> | null
      ref: Ref<HTMLTextAreaElement> | null
      rest: TextareaHTMLAttributes<HTMLTextAreaElement>
    }

const splitFieldProps = (props: TextInputProps): FieldParts => {
  if (props.multiline) {
    const { multiline, className = "", inputRef = null, ref = null, ...rest } = props
    return { multiline, className, inputRef, ref, rest }
  }
  const { multiline = false, className = "", inputRef = null, ref = null, ...rest } = props
  return { multiline, className, inputRef, ref, rest }
}

/**
 * Shared text field primitive (atom). Class-preserving wrapper over the
 * global `.text-input` style. `select` elements keep native markup.
 * Forwards `ref` (React 19 prop) or legacy `inputRef` to the underlying node
 * so parents (e.g. PlannerPage) can restore focus across view switches.
 */
export const TextInput = (props: TextInputProps) => {
  const field = splitFieldProps(props)
  const cls = ["text-input", field.className].filter(Boolean).join(" ")
  if (field.multiline) {
    return <textarea ref={field.ref ?? field.inputRef} className={cls} {...field.rest} />
  }
  return <input ref={field.ref ?? field.inputRef} className={cls} {...field.rest} />
}
