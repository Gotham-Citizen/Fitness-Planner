// React
import { type KeyboardEvent as ReactKeyboardEvent, useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";

// Styles
import "./RoutineSelect.css"

// Constants
const ICONS = {
  routine: (
    <>
      <path d="M4 9v6" />
      <path d="M7 7v10" />
      <path d="M17 7v10" />
      <path d="M20 9v6" />
      <path d="M7 12h10" />
    </>
  ),
  rest: <path d="M20 14.6A8 8 0 1 1 9.4 4a6.4 6.4 0 0 0 10.6 10.6Z" />,
  check: <path d="m5 12 4 4L19 6" />,
  chevron: <path d="m6 9 6 6 6-6" />,
}

type IconProps = { name: keyof typeof ICONS; className?: string }

const Icon = ({ name, className = "" }: IconProps) => (
  <svg
    className={className}
    viewBox="0 0 24 24"
    aria-hidden="true"
    focusable="false"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.8}
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    {ICONS[name]}
  </svg>
)

/**
 * Routine picker styled like the header's profile dropdown: the trigger and
 * every option use an icon + label row. `options` is an array of
 * `{ value, label, icon }` where icon is "routine" or "rest".
 */
/** One row of the picker: the stored value, its label, and which icon. */
type RoutineOption = { value: string; label: string; icon?: string }

type RoutineSelectProps = {
  value: string
  options: RoutineOption[]
  onSelect?: (value: string) => void
  ariaLabel?: string
  disabled?: boolean
  className?: string
  showIcons?: boolean
}

export const RoutineSelect = ({
  value,
  options,
  onSelect,
  ariaLabel,
  disabled = false,
  className = "",
  showIcons = true,
}: RoutineSelectProps) => {
  const baseId = useId()
  const listId = `${baseId}-list`
  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(0)
  const [placement, setPlacement] = useState<"top" | "bottom">("bottom")
  const rootRef = useRef<HTMLDivElement | null>(null)
  const triggerRef = useRef<HTMLButtonElement | null>(null)
  const listRef = useRef<HTMLDivElement | null>(null)
  const optionRefs = useRef<Array<HTMLDivElement | null>>([])

  const selectedIndex = Math.max(0, options.findIndex((option) => option.value === value))
  const selected = options[selectedIndex]

  const closeMenu = useCallback((restoreFocus = true) => {
    setOpen(false)
    if (restoreFocus) triggerRef.current?.focus({ preventScroll: true })
  }, [])

  const openMenu = useCallback(() => {
    setActiveIndex(selectedIndex)
    setPlacement("bottom")
    setOpen(true)
  }, [selectedIndex])

  const choose = useCallback((option: RoutineOption) => {
    closeMenu(true)
    if (option.value !== value) onSelect?.(option.value)
  }, [closeMenu, onSelect, value])

  // Click-outside is an external DOM concern, so it belongs in an effect.
  useEffect(() => {
    if (!open) return undefined
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) closeMenu(false)
    }
    document.addEventListener("pointerdown", onPointerDown)
    return () => document.removeEventListener("pointerdown", onPointerDown)
  }, [open, closeMenu])

  // Move focus into the listbox so the arrow/Enter keys work immediately.
  useEffect(() => {
    if (!open) return
    listRef.current?.focus({ preventScroll: true })
  }, [open])

  // Flip the menu above the trigger when the nearest scrollport has no room
  // below (the page scrolls inside .app-main, not the window).
  useLayoutEffect(() => {
    if (!open) return
    const trigger = triggerRef.current!
    const list = listRef.current!
    const rect = trigger.getBoundingClientRect()
    let portTop = 0
    let portBottom = window.innerHeight
    let node = trigger.parentElement
    while (node && node !== document.body) {
      const style = window.getComputedStyle(node)
      if (/(auto|scroll)/.test(style.overflowY)) {
        const portRect = node.getBoundingClientRect()
        portTop = portRect.top
        portBottom = portRect.bottom
        break
      }
      node = node.parentElement
    }
    const spaceBelow = portBottom - rect.bottom
    const spaceAbove = rect.top - portTop
    const needed = list.offsetHeight + 8
    const placeTop = spaceBelow < needed && spaceAbove > spaceBelow
    setPlacement(placeTop ? "top" : "bottom")
    // Keep the menu inside the scrollport even when both sides are tight.
    const room = (placeTop ? spaceAbove : spaceBelow) - 8
    list.style.maxHeight = `${Math.max(120, Math.min(320, window.innerHeight * 0.5, room))}px`
  }, [open, options.length])

  // Keep the active option inside the menu's own scrollport.
  useEffect(() => {
    if (!open) return
    const list = listRef.current
    const option = optionRefs.current[activeIndex]
    if (!list || !option) return
    const top = option.offsetTop
    const bottom = top + option.offsetHeight
    if (top < list.scrollTop) list.scrollTop = top
    else if (bottom > list.scrollTop + list.clientHeight) list.scrollTop = bottom - list.clientHeight
  }, [open, activeIndex])

  const handleTriggerKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault()
      if (open) {
        setActiveIndex((index) => (
          Math.min(options.length - 1, Math.max(0, index + (event.key === "ArrowDown" ? 1 : -1)))
        ))
      } else {
        openMenu()
      }
      return
    }
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault()
      if (open) closeMenu()
      else openMenu()
      return
    }
    if (event.key === "Escape" && open) {
      event.preventDefault()
      event.stopPropagation()
      closeMenu()
    }
  }

  const handleListKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const lastIndex = Math.max(0, options.length - 1)
    if (event.key === "ArrowDown") {
      event.preventDefault()
      setActiveIndex((index) => Math.min(lastIndex, index + 1))
      return
    }
    if (event.key === "ArrowUp") {
      event.preventDefault()
      setActiveIndex((index) => Math.max(0, index - 1))
      return
    }
    if (event.key === "Home") {
      event.preventDefault()
      setActiveIndex(0)
      return
    }
    if (event.key === "End") {
      event.preventDefault()
      setActiveIndex(lastIndex)
      return
    }
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault()
      const option = options[activeIndex]
      if (option) choose(option)
      return
    }
    if (event.key === "Escape") {
      event.preventDefault()
      event.stopPropagation()
      closeMenu()
      return
    }
    if (event.key === "Tab") {
      closeMenu(false)
    }
  }

  const triggerText = selected?.label ?? ""
  const triggerLabel = ariaLabel ? `${ariaLabel}: ${triggerText}` : triggerText
  const rootClass = ["routine-select", open ? "is-open" : "", className].filter(Boolean).join(" ")

  return (
    <div className={rootClass} ref={rootRef}>
      <button
        type="button"
        ref={triggerRef}
        className="routine-select-trigger"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-label={triggerLabel}
        title={triggerText || undefined}
        onClick={() => (open ? closeMenu() : openMenu())}
        onKeyDown={handleTriggerKeyDown}
      >
        {showIcons ? (
          <Icon name={selected?.icon === "rest" ? "rest" : "routine"} className="routine-select-icon" />
        ) : null}
        <span className="routine-select-value">{triggerText}</span>
        <Icon name="chevron" className="routine-select-chevron" />
      </button>

      {open ? (
        <div
          ref={listRef}
          id={listId}
          role="listbox"
          aria-label={ariaLabel}
          aria-activedescendant={`${listId}-opt-${activeIndex}`}
          tabIndex={-1}
          className={`routine-select-menu${placement === "top" ? " is-top" : ""}`}
          onKeyDown={handleListKeyDown}
        >
          {options.map((option, index) => {
            const isSelected = option.value === value
            const itemClass = [
              "routine-select-item",
              index === activeIndex ? "is-active" : "",
              isSelected ? "is-selected" : "",
            ].filter(Boolean).join(" ")
            return (
              <div
                key={option.value}
                id={`${listId}-opt-${index}`}
                ref={(node) => { optionRefs.current[index] = node }}
                role="option"
                aria-selected={isSelected}
                className={itemClass}
                title={option.label}
                onPointerDown={(event) => event.preventDefault()}
                onPointerEnter={() => setActiveIndex(index)}
                onClick={() => choose(option)}
              >
                {showIcons ? (
                  <Icon name={option.icon === "rest" ? "rest" : "routine"} className="routine-select-item-icon" />
                ) : null}
                <span className="routine-select-item-label">{option.label}</span>
                {showIcons && isSelected ? <Icon name="check" className="routine-select-check" /> : null}
              </div>
            )
          })}
        </div>
      ) : null}
    </div>
  )
}
