import { useCallback, useEffect, useRef, useState } from "react"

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

  // M13 — 不在渲染期间改 ref。每次渲染同步最新回调，供 popstate 闭包读取。
  useEffect(() => {
    onBrowserBackRef.current = onBrowserBack
  })

  const requestLeave = useCallback((action: () => void) => {
    if (active) setPending(() => action)
    else action()
  }, [active])

  const stay = useCallback(() => setPending(null), [])

  const leave = useCallback(() => {
    const action = pending
    setPending(null)
    action?.()
  }, [pending])

  useEffect(() => {
    if (!active) return
    const onBeforeUnload = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = "" }
    window.addEventListener("beforeunload", onBeforeUnload)
    return () => window.removeEventListener("beforeunload", onBeforeUnload)
  }, [active])

  useEffect(() => {
    if (!active) return
    // Push a single sentinel while the guard is active. Re-pushing on Back
    // replaces the forward entry, so history depth never actually grows —
    // counting pushes here made cleanup jump past the app entry.
    const pushSentinel = () => window.history.pushState({ leaveGuard: true }, "")
    pushSentinel()

    const onPopState = () => {
      // Keep the user in the app and open the confirmation prompt.
      pushSentinel()
      setPending(() => () => onBrowserBackRef.current?.())
    }
    window.addEventListener("popstate", onPopState)

    return () => {
      window.removeEventListener("popstate", onPopState)
      // Remove only the sentinel we own; if some other navigation replaced it,
      // leave the stack untouched rather than risking an exit from the site.
      if (window.history.state?.leaveGuard) window.history.go(-1)
    }
  }, [active])

  return { requestLeave, leavePromptOpen: Boolean(pending), stay, leave }
}