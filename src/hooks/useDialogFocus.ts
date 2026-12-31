import { useEffect } from "react"

// Everything a dialog may hand focus to, in DOM order.
const FOCUSABLE = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  '[tabindex]:not([tabindex="-1"])',
].join(", ")

/**
 * Every element that is not on the path from `node` up to <body>.
 *
 * Inerting these (rather than the whole of `#root`) keeps the dialog usable
 * whether it is portalled to <body> — LeavePrompt — or still
 * nested in the page it was opened from, as RenameDialog and SavePanel are.
 */
const backgroundSiblings = (node: HTMLElement): HTMLElement[] => {
  const siblings: HTMLElement[] = []
  let current = node
  while (current && current.parentElement && current !== document.body) {
    for (const sibling of current.parentElement.children) {
      // A backdrop marked aria-hidden is part of the dialog layer; keep it
      // clickable so pointer dismissal still works.
      if (sibling !== current && sibling.getAttribute("aria-hidden") !== "true") {
        siblings.push(sibling as HTMLElement)
      }
    }
    current = current.parentElement
  }
  return siblings
}

/**
 * The modal focus contract shared by all dialogs: the background is made
 * inert, focus moves inside the dialog, Tab cycles within it, and focus
 * returns to the opener on close.
 *
 * Escape is deliberately not handled here — overlays close through
 * `useEscapeToClose`, whose dismiss stack guarantees only the topmost layer
 * responds to a single press.
 *
 * @param dialogRef  the dialog element to trap focus in
 * @param options.enabled  whether the trap is active
 * @param options.initialFocusRef  an element to focus before the first focusable one
 */
export const useDialogFocus = (
  dialogRef: { current: HTMLElement | null },
  {
    enabled = true,
    initialFocusRef = null,
  }: {
    enabled?: boolean
    initialFocusRef?: { current: HTMLElement | null } | null
  } = {},
) => {
  useEffect(() => {
    const dialog = dialogRef.current
    if (!enabled || !dialog) return undefined

    const previouslyFocused = document.activeElement
    const background = backgroundSiblings(dialog)
    const previousInert = background.map((element) => element.inert)
    background.forEach((element) => {
      element.inert = true
    })

    // Re-read on every Tab: rows can be added or removed while the dialog is open.
    const focusable = () =>
      [...dialog.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((element) => !element.hasAttribute("inert"))

    const first = initialFocusRef?.current ?? focusable()[0] ?? dialog
    if (first === dialog && !dialog.hasAttribute("tabindex")) {
      dialog.setAttribute("tabindex", "-1")
    }
    first.focus?.()

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Tab") return
      const items = focusable()
      if (!items.length) {
        event.preventDefault()
        dialog.focus?.()
        return
      }
      const firstItem = items[0]
      const lastItem = items[items.length - 1]
      if (event.shiftKey && (document.activeElement === firstItem || document.activeElement === dialog)) {
        event.preventDefault()
        lastItem.focus()
      } else if (!event.shiftKey && document.activeElement === lastItem) {
        event.preventDefault()
        firstItem.focus()
      }
    }

    dialog.addEventListener("keydown", handleKeyDown)

    return () => {
      dialog.removeEventListener("keydown", handleKeyDown)
      background.forEach((element, index) => {
        element.inert = previousInert[index]
      })
      if (previouslyFocused instanceof HTMLElement && document.contains(previouslyFocused)) {
        previouslyFocused.focus?.()
      }
    }
  }, [dialogRef, enabled, initialFocusRef])
}
