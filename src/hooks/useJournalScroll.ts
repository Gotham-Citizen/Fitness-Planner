// React
import { useLayoutEffect, useRef } from "react"

/**
 * Remembers the journal scroll position when leaving for a detail view and
 * restores it once sessions and weigh-ins are ready. Both the window and a
 * possibly independently scrolling #main-content are covered.
 */
export type JournalScrollArgs = {
  view: string
  journalLoading: boolean
  weighIns: unknown[] | null
}

export const useJournalScroll = ({ view, journalLoading, weighIns }: JournalScrollArgs) => {
  // Params / refs
  const journalScrollRef = useRef({ window: 0, main: 0 })
  const shouldRestoreJournalScrollRef = useRef(false)

  // Actions
  const saveJournalScroll = () => {
    if (typeof window === "undefined") return
    const main = document.getElementById("main-content")
    journalScrollRef.current = {
      window: window.scrollY || window.pageYOffset || 0,
      main: main?.scrollTop || 0,
    }
    shouldRestoreJournalScrollRef.current = true
  }

  useLayoutEffect(() => {
    if (view !== "journal") return
    if (!shouldRestoreJournalScrollRef.current) return
    if (journalLoading) return
    if (weighIns === null) return
    const { window: wy, main: my } = journalScrollRef.current
    shouldRestoreJournalScrollRef.current = false
    if (wy === 0 && my === 0) return
    let raf2: number | undefined
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        if (wy > 0) window.scrollTo(0, wy)
        const main = document.getElementById("main-content")
        if (main && my > 0) main.scrollTop = my
      })
    })
    return () => {
      cancelAnimationFrame(raf1)
      if (raf2 != null) cancelAnimationFrame(raf2)
    }
  }, [view, journalLoading, weighIns])

  return { saveJournalScroll }
}
