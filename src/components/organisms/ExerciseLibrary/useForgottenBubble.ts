// React
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"

// Libraries
import { useTranslation } from "react-i18next"

// Utils
import { BUBBLE_VISIBLE_MS, getForgottenCandidates, randomPick } from "./libraryModel"
import type { LibraryTab, PartCard } from "./libraryTypes"

/** What the forgotten-part bubble needs to pick and place itself. */
export type UseForgottenBubbleArgs = {
  bubblesEnabled: boolean
  partCards: PartCard[]
  partLastTrained: Map<string, string>
  tab: LibraryTab
  libraryOpen: boolean
  drawerOpen: boolean
}

// The "you have not trained this" bubble pinned to a part card: picks one
// forgotten part per open, measures its card, and hides after a few seconds.
export const useForgottenBubble = ({
  bubblesEnabled,
  partCards,
  partLastTrained,
  tab,
  libraryOpen,
  drawerOpen,
}: UseForgottenBubbleArgs) => {
  const { t, i18n } = useTranslation()
  const bubbleCardRef = useRef<HTMLButtonElement | null>(null)
  const partGridRef = useRef<HTMLUListElement | null>(null)
  const panelRef = useRef<HTMLElement | null>(null)
  const [bubblesVisible, setBubblesVisible] = useState(true)
  const [bubbleStartMs, setBubbleStartMs] = useState(() => new Date().getTime())
  const [bubbleEpoch, setBubbleEpoch] = useState(0)
  // Where the "you have not trained this" bubble is pinned, in px from the card.
  const [bubblePos, setBubblePos] = useState<{ top: number; left: number; right: number } | null>(null)
  /** The part the bubble picked this round; null when there is nothing to show. */
  const [bubblePick, setBubblePick] = useState<string | null>(null)

  const resetBubble = useCallback(() => {
    if (!bubblesEnabled) {
      setBubblesVisible(false)
      setBubblePos(null)
      setBubblePick(null)
      return
    }
    const now = new Date().getTime()
    const candidates = getForgottenCandidates(partCards, partLastTrained, now)
    setBubblesVisible(true)
    setBubbleStartMs(now)
    setBubblePick(randomPick(candidates))
    setBubbleEpoch((n) => n + 1)
  }, [bubblesEnabled, partCards, partLastTrained])

  // Only one bubble per open: randomly picked from the forgotten candidates.
  const forgottenCandidates = useMemo(
    () => (bubblesEnabled ? getForgottenCandidates(partCards, partLastTrained, bubbleStartMs) : []),
    [bubblesEnabled, partCards, partLastTrained, bubbleStartMs],
  )

  const forgottenPartName = useMemo(() => {
    if (!bubblesEnabled) return null
    if (bubblePick && forgottenCandidates.includes(bubblePick)) return bubblePick
    return forgottenCandidates[0] ?? null
  }, [bubblesEnabled, bubblePick, forgottenCandidates])

  const bubbleText = useMemo(() => {
    if (!forgottenPartName) return ""
    const lastTrained = partLastTrained.get(forgottenPartName)
    return t(lastTrained ? "library.forgotStale" : "library.forgotNever")
  }, [forgottenPartName, partLastTrained, t])

  const measureBubble = useCallback(() => {
    const card = bubbleCardRef.current
    if (!card || typeof window === "undefined") return
    const rect = card.getBoundingClientRect()
    const next = {
      top: rect.top + 12,
      left: rect.left + rect.width * 0.3,
      right: window.innerWidth - rect.right,
    }
    setBubblePos((prev) => {
      if (prev && prev.top === next.top && prev.left === next.left && prev.right === next.right) return prev
      return next
    })
  }, [])

  useLayoutEffect(() => {
    if (!bubblesEnabled || !bubblesVisible || !forgottenPartName) return undefined
    measureBubble()
    const grid = partGridRef.current
    const panel = panelRef.current
    grid?.addEventListener("scroll", measureBubble, { passive: true })
    panel?.addEventListener("transitionend", measureBubble)
    window.addEventListener("resize", measureBubble)
    window.addEventListener("scroll", measureBubble, true)
    return () => {
      grid?.removeEventListener("scroll", measureBubble)
      panel?.removeEventListener("transitionend", measureBubble)
      window.removeEventListener("resize", measureBubble)
      window.removeEventListener("scroll", measureBubble, true)
    }
  }, [bubblesEnabled, bubblesVisible, forgottenPartName, measureBubble, libraryOpen, drawerOpen, tab, i18n.language])

  // Forgotten-part bubbles hide themselves shortly after the parts tab opens.
  useEffect(() => {
    if (!bubblesEnabled || tab !== "parts") return undefined
    const timer = setTimeout(() => setBubblesVisible(false), BUBBLE_VISIBLE_MS)
    return () => clearTimeout(timer)
  }, [bubblesEnabled, tab, bubbleEpoch])

  return {
    bubblesVisible,
    bubblePos,
    bubbleText,
    forgottenPartName,
    bubbleCardRef,
    partGridRef,
    panelRef,
    resetBubble,
    hideBubbles: () => setBubblesVisible(false),
  }
}
