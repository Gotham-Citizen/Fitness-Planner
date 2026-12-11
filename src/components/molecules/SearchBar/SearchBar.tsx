import { useEffect, useId, useRef, useState } from "react"

import type { ChangeEvent, CompositionEvent, Ref } from "react"

import { Button, TextInput } from "../../atoms/index"

import "./SearchBar.css"


/**
 * Planner search row (molecule): search input + clear button.
 * `onChange` / `onClear` follow the existing value-based protocol.
 *
 * IME-safe: while a composition session is active (e.g. pinyin input for
 * Chinese), keystrokes update only the local draft — propagating them would
 * re-render (and, on the first character, unmount/remount this input via the
 * home→planner / results-list switch), killing the composition and leaving
 * fragments like "j uanfu". The committed text is sent on compositionend.
 */
export type SearchBarProps = {
  value: string
  onChange?: (value: string) => void
  onClear?: () => void
  placeholder?: string
  ariaLabel?: string
  clearLabel?: string
  showClear?: boolean
  autoFocus?: boolean
  barClassName?: string
  inputRef?: Ref<HTMLInputElement> | null
  /** Message shown under the field; also puts the field in its error state. */
  error?: string
}

export const SearchBar = ({
  value,
  onChange,
  placeholder,
  ariaLabel,
  onClear,
  clearLabel,
  showClear = true,
  autoFocus = false,
  barClassName = "",
  inputRef = null,
  error = "",
}: SearchBarProps) => {
  const [draft, setDraft] = useState(value)
  const errorId = useId()
  const composingRef = useRef(false)
  const [shaking, setShaking] = useState(false)
  useEffect(() => {
    if (!error) {
      const t0 = setTimeout(() => setShaking(false), 0)
      return () => clearTimeout(t0)
    }
    const t1 = setTimeout(() => setShaking(true), 0)
    const t2 = setTimeout(() => setShaking(false), 420)
    return () => { clearTimeout(t1); clearTimeout(t2) }
  }, [error])

  // Follow external resets (clear button, view switches) when not composing.
  useEffect(() => {
    if (!composingRef.current) setDraft(value)
  }, [value])

  return (
    <div className={["planner-search", barClassName].filter(Boolean).join(" ")}>
      <TextInput
        type="text"
        className={`planner-search-input${error ? " is-error" : ""}${shaking ? " is-shaking" : ""}`}
        inputRef={inputRef}
        value={draft}
        onChange={(e: ChangeEvent<HTMLInputElement>) => {
          const v = e.target.value
          setDraft(v)
          // React dispatches this from the native `input` event, which carries
          // the composition flag; any other native event has none.
          const composing = e.nativeEvent instanceof InputEvent && e.nativeEvent.isComposing
          if (!composingRef.current && !composing) onChange?.(v)
        }}
        onCompositionStart={() => {
          composingRef.current = true
        }}
        onCompositionEnd={(e: CompositionEvent<HTMLInputElement>) => {
          composingRef.current = false
          const v = e.currentTarget.value
          setDraft(v)
          onChange?.(v)
        }}
        placeholder={placeholder}
        aria-label={ariaLabel}
        autoFocus={autoFocus}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
      />
      {showClear && (
        <Button variant="ghost" onClick={onClear}>
          {clearLabel}
        </Button>
      )}
      {error && <p id={errorId} className="planner-search-error" role="alert">{error}</p>}
    </div>
  )
}
