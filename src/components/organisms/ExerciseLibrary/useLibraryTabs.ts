// React
import { useCallback, useLayoutEffect, useRef, useState } from "react"

// Utils
import { loadTab, saveTab, TABS } from "./libraryModel"
import type { LibraryTab } from "./libraryTypes"

/**
 * Library tab state: the persisted open tab plus the refs and measured
 * geometry of the sliding indicator under the active tab. `selectTab` only
 * stores the choice — the shell adds the side effects a tab change implies
 * (bubble reset, recent fetch).
 */
export const useLibraryTabs = () => {
  const [tab, setTab] = useState(loadTab)
  const tabsContainerRef = useRef<HTMLDivElement | null>(null)
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([])
  const indicatorRef = useRef<HTMLSpanElement | null>(null)

  const activeTabIndex = Math.max(0, TABS.findIndex((tb) => tb.id === tab))

  const measureIndicator = useCallback(() => {
    const container = tabsContainerRef.current
    const btn = tabRefs.current[activeTabIndex]
    if (!container || !btn || !indicatorRef.current) return
    const cRect = container.getBoundingClientRect()
    const bRect = btn.getBoundingClientRect()
    indicatorRef.current.style.left = `${bRect.left - cRect.left}px`
    indicatorRef.current.style.width = `${bRect.width}px`
  }, [activeTabIndex])

  useLayoutEffect(() => {
    measureIndicator()
    const onResize = () => measureIndicator()
    window.addEventListener("resize", onResize)
    return () => window.removeEventListener("resize", onResize)
  }, [activeTabIndex, tab, measureIndicator])

  const selectTab = useCallback((id: LibraryTab) => {
    setTab(id)
    saveTab(id)
  }, [])

  return { tab, tabsContainerRef, tabRefs, indicatorRef, activeTabIndex, selectTab }
}
