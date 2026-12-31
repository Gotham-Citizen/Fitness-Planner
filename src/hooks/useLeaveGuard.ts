import { useCallback, useEffect, useRef, useState } from "react"

const GUARD_STATE_KEY = "__fitplanLeaveGuard"

/**
 * Guards in-app navigation while a flow is active.
 *
 * Browser Back is caught with a history sentinel. On Back we open the leave
 * prompt without pushing another entry, so the Forward entry stays available;
 * staying on the page moves forward again to the sentinel. Cleanup clears the
 * sentinel marker with replaceState instead of `history.go(-1)`, because the
 * latter made vinext restore a stale page snapshot (planner with the pick
 * banner) when the guard turned off. `beforeunload` also blocks a page unload.
 */
export const useLeaveGuard = (
  active: boolean,
  onBrowserBack?: () => void,
): {
  requestLeave: (action: () => void) => void
  leavePromptOpen: boolean
  stay: () => void
  leave: () => void
} => {
  const [pending, setPending] = useState<(() => void) | null>(null)
  const onBrowserBackRef = useRef(onBrowserBack)
  const returnToSentinelRef = useRef(false)
  const restoringRef = useRef(false)

  useEffect(() => {
    onBrowserBackRef.current = onBrowserBack
  })

  const requestLeave = useCallback((action: () => void) => {
    if (active) setPending(() => action)
    else action()
  }, [active])

  const stay = useCallback(() => {
    setPending(null)
    if (returnToSentinelRef.current) {
      returnToSentinelRef.current = false
      restoringRef.current = true
      window.history.forward()
    }
  }, [])

  const leave = useCallback(() => {
    returnToSentinelRef.current = false
    const action = pending
    setPending(null)
    action?.()
  }, [pending])

  useEffect(() => {
    if (!active) return undefined
    const state = window.history.state
    const sentinel = state && typeof state === "object"
      ? { ...state, [GUARD_STATE_KEY]: true }
      : { [GUARD_STATE_KEY]: true }
    window.history.pushState(sentinel, "")

    const onPopState = () => {
      if (restoringRef.current) {
        restoringRef.current = false
        return
      }
      // Forward back onto the sentinel dismisses the prompt and stays put.
      if (window.history.state?.[GUARD_STATE_KEY]) {
        returnToSentinelRef.current = false
        setPending(null)
        return
      }
      // Moved off the sentinel (Back): open the leave prompt and keep the
      // forward entry intact.
      returnToSentinelRef.current = true
      setPending(() => () => onBrowserBackRef.current?.())
    }
    window.addEventListener("popstate", onPopState)

    const onBeforeUnload = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = "" }
    window.addEventListener("beforeunload", onBeforeUnload)

    return () => {
      window.removeEventListener("popstate", onPopState)
      window.removeEventListener("beforeunload", onBeforeUnload)
      const current = window.history.state
      if (current && typeof current === "object" && current[GUARD_STATE_KEY]) {
        const clean = { ...current }
        delete clean[GUARD_STATE_KEY]
        window.history.replaceState(clean, "")
      }
    }
  }, [active])

  return { requestLeave, leavePromptOpen: Boolean(pending), stay, leave }
}
