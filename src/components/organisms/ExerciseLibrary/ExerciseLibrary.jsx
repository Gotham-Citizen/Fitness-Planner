import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"
import { createPortal } from "react-dom"

import { useTranslation } from "react-i18next"

import { usePanelDrawer } from "../../../hooks/index.js"

import { TabSlide } from "../../atoms/index.js"
import { ExerciseBrowser } from "../../molecules/index.js"

import { alphaCompare, localizedCategory, localizedTarget, mediaUrl } from "../../../lib/muscles.js"
import { formatLastTrained } from "../../../lib/recovery.js"
import { normalizeLang } from "../../../utils/locale.js"

import "./ExerciseLibrary.css"

const TABS = [
  { id: "parts", key: "library.tabParts" },
  { id: "equipment", key: "library.tabEquipment" },
  { id: "recent", key: "library.tabRecent" },
]
const TAB_KEY = "exercise-library-tab"

const FORGOTTEN_DAYS = 14
const FORGOTTEN_MS = FORGOTTEN_DAYS * 24 * 60 * 60 * 1000
const BUBBLE_VISIBLE_MS = 4000

const getForgottenCandidates = (parts, lastTrainedByPart, nowMs) =>
  (parts || [])
    .filter((part) => {
      const lastTrained = lastTrainedByPart.get(part.name)
      return !lastTrained || nowMs - new Date(lastTrained).getTime() > FORGOTTEN_MS
    })
    .map((part) => part.name)

const randomPick = (list) => (list.length ? list[Math.floor(Math.random() * list.length)] : null)

const loadTab = () => {
  try {
    const v = localStorage.getItem(TAB_KEY)
    return TABS.some((t) => t.id === v) ? v : "parts"
  } catch {
    return "parts"
  }
}

const thumbFor = (hierarchy, category, target) => {
  const part = (hierarchy || []).find((p) => p.name === category)
  const t = part?.targets.find((x) => x.name === target)
  return t?.exercises?.[0]?.image || null
}

export const ExerciseLibrary = ({
  hierarchy,
  exercises,
  selectedCategory,
  selectedTarget,
  onSelectCategory,
  onSelectTarget,
  onSelectEquipment,
  recentTouched,
  recentUnexplored,
  recentLoading,
  onRequestRecent,
  sortByAlpha,
  sortByDifficulty,
  showMuscleBubbles = 1,
}) => {
  const { t, i18n } = useTranslation()
  const lang = normalizeLang(i18n.language)
  const bubblesEnabled = Boolean(showMuscleBubbles)
  const [tab, setTab] = useState(loadTab)
  const tabsContainerRef = useRef(null)
  const tabRefs = useRef([])
  const indicatorRef = useRef(null)
  const panelRef = useRef(null)
  const requestedRef = useRef(false)
  const bubbleCardRef = useRef(null)
  const partGridRef = useRef(null)
  const [bubblesVisible, setBubblesVisible] = useState(true)
  const [bubbleStartMs, setBubbleStartMs] = useState(() => new Date().getTime())
  const [bubbleEpoch, setBubbleEpoch] = useState(0)
  const [bubblePos, setBubblePos] = useState(null)
  const [bubblePick, setBubblePick] = useState(null)

  // Library visibility: folded (closed) by default on all viewports,
  // just like on mobile — the FAB opens it on demand.
  const {
    panelOpen: libraryOpen,
    drawerOpen,
    isSmall,
    open,
    close,
    onTouchStart,
    onTouchEnd,
  } = usePanelDrawer()

  const sortedExercises = useMemo(() => {
    if (!sortByDifficulty && !sortByAlpha) return exercises
    const sorted = [...exercises]
    if (sortByDifficulty) {
      sorted.sort((a, b) => {
        const diffA = a.difficulty ?? 1
        const diffB = b.difficulty ?? 1
        if (diffA !== diffB) return diffA - diffB
        return alphaCompare(a, b, lang)
      })
    } else {
      sorted.sort((a, b) => alphaCompare(a, b, lang))
    }
    return sorted
  }, [exercises, sortByDifficulty, sortByAlpha, lang])

  // Part cards follow the anatomy order from buildHierarchy (neck, shoulders,
  // chest, back, arms, waist, legs, cardio) rather than exercise count.
  const partCards = useMemo(() => (hierarchy || []).map((part) => ({
    name: part.name,
    label: localizedCategory(part.name),
    count: part.count,
    image: part.targets?.[0]?.exercises?.[0]?.image || null,
  })), [hierarchy])

  // Most recent training date per body part, from the recent rows.
  const partLastTrained = useMemo(() => {
    const byPart = new Map()
    for (const row of recentTouched || []) {
      if (!row?.lastTrainedAt) continue
      const prev = byPart.get(row.category)
      if (!prev || row.lastTrainedAt > prev) byPart.set(row.category, row.lastTrainedAt)
    }
    return byPart
  }, [recentTouched])

  const resetBubble = () => {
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
  }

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

  // Part card: hand the scope to the main page and close the drawer;
  // clicking the active part again clears the selection.
  const handleSelectCategory = (name) => {
    const isActiveSelection = name === selectedCategory && !selectedTarget
    onSelectCategory?.(isActiveSelection ? null : name)
    close()
  }

  const handleSelectTarget = (category, target) => {
    onSelectTarget?.(category, target)
    close()
  }

  // Equipment card: hand the scope to the main page and close the drawer
  // on every viewport.
  const handleSelectEquipment = (equipment) => {
    onSelectEquipment?.(equipment)
    close()
  }

  // Forgotten-part bubbles hide themselves shortly after the parts tab opens.
  useEffect(() => {
    if (!bubblesEnabled || tab !== "parts") return undefined
    const timer = setTimeout(() => setBubblesVisible(false), BUBBLE_VISIBLE_MS)
    return () => clearTimeout(timer)
  }, [bubblesEnabled, tab, bubbleEpoch])

  const requestRecent = () => {
    if (requestedRef.current) return
    requestedRef.current = true
    onRequestRecent?.()
  }

  const openLibrary = () => {
    requestRecent()
    resetBubble()
    open()
  }

  // Kick off the sessions fetch on mount so the part bubble has training dates.
  useEffect(() => {
    requestRecent()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const selectTab = (id) => {
    setTab(id)
    if (id === "parts") resetBubble()
    else setBubblesVisible(false)
    try {
      localStorage.setItem(TAB_KEY, id)
    } catch {
      // ignore
    }
    requestRecent()
  }

  const subtitle =
    tab === "equipment"
      ? t("library.subEquipment")
      : tab === "recent"
        ? t("library.subRecent")
        : t("library.subParts")

  const drawerClass = [
    "exercise-panel",
    isSmall ? "is-drawer" : "",
    (isSmall && drawerOpen) || (!isSmall && libraryOpen) ? "is-drawer-open" : "",
  ].filter(Boolean).join(" ")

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

  const renderTabPanel = (currentTab) => {
    if (currentTab === "equipment") {
      return (
        <div role="tabpanel" aria-label={t("library.panelEquipment")} className="equipment-tabpanel">
          <ExerciseBrowser exercises={sortedExercises} onSelectEquipment={handleSelectEquipment} />
        </div>
      )
    }

    if (currentTab === "recent") {
      return (
        <div role="tabpanel" aria-label={t("library.panelRecent")} className="recent-tabpanel">
          <div className="recent-wrap">
            {recentLoading ? (
              <section className="loading">
                <span className="spinner" aria-hidden="true"></span> {t("library.loading")}
              </section>
            ) : recentTouched.length === 0 && recentUnexplored.length === 0 ? (
              <div className="workouts-empty">
                <p>{t("library.noMuscles")}</p>
              </div>
            ) : (
              <div className="recent-list">
                <ul className="muscle-tree">
                  {recentTouched.map((r) => {
                    const trainedFirst = r.lastTrainedAt && (!r.lastViewedAt || r.lastTrainedAt >= r.lastViewedAt)
                    return (
                      <li key={`${r.category}|||${r.target}`}>
                        <button
                          type="button"
                          className="muscle-target-row"
                          onClick={() => handleSelectTarget(r.category, r.target)}
                        >
                          <span className="muscle-thumb">
                            {mediaUrl(thumbFor(hierarchy, r.category, r.target)) ? (
                              <img src={mediaUrl(thumbFor(hierarchy, r.category, r.target))} alt="" loading="lazy" />
                            ) : (
                              <span aria-hidden="true">💪</span>
                            )}
                          </span>
                          <span className="muscle-label">
                            {localizedTarget(r.target)}
                            <span className="recent-sub">
                              {trainedFirst
                                ? t("library.trainedAgo", { ago: formatLastTrained(r.lastTrainedAt, lang) })
                                : t("library.viewedAgo", { ago: formatLastTrained(r.lastViewedAt, lang) })}
                            </span>
                          </span>
                          <span className={`recent-tag is-${trainedFirst ? "trained" : "viewed"}`}>
                            {trainedFirst ? t("library.trained") : t("library.viewed")}
                          </span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
                {recentUnexplored.length > 0 && (
                  <>
                    <h3 className="recent-section-title">{t("library.notExplored")}</h3>
                    <ul className="muscle-tree">
                      {recentUnexplored.map((r) => (
                        <li key={`${r.category}|||${r.target}`}>
                          <button
                            type="button"
                            className="muscle-target-row"
                            onClick={() => handleSelectTarget(r.category, r.target)}
                          >
                            <span className="muscle-label">{localizedTarget(r.target)}</span>
                            <span className="muscle-count">{localizedCategory(r.category)}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      )
    }

    return (
      <div role="tabpanel" aria-label={t("library.panelParts")} className="parts-tabpanel">
        <ul className="part-grid" ref={partGridRef}>
          {partCards.map((part) => (
            <li key={part.name}>
              <button
                type="button"
                ref={part.name === forgottenPartName ? bubbleCardRef : null}
                className={`part-card ${part.name === selectedCategory ? "is-active" : ""}`}
                onClick={() => handleSelectCategory(part.name)}
                aria-label={t("library.partPickAria", { name: part.label, n: part.count })}
              >
                <span className="part-card-thumb">
                  {part.image ? (
                    <img src={mediaUrl(part.image)} alt="" loading="lazy" />
                  ) : (
                    <span aria-hidden="true">💪</span>
                  )}
                </span>
                <span className="part-card-name">{part.label}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    )
  }

  return (
    <>
      {!libraryOpen && (
        <button
          type="button"
          className="panel-fab"
          onClick={openLibrary}
          aria-expanded={libraryOpen}
          aria-controls="exercise-library-drawer"
          aria-label={t("library.openMenu")}
          title={t("library.title")}
        >
          <span aria-hidden="true" className="panel-fab-icon">☰</span>
          <span className="panel-fab-label">{t("library.fabLabel")}</span>
        </button>
      )}
      {typeof document !== "undefined"
        ? createPortal(
            <>
              {libraryOpen && (
                <div
                  className="panel-backdrop"
                  onClick={close}
                  aria-hidden="true"
                />
              )}
              <aside
                id="exercise-library-drawer"
                className={drawerClass}
                aria-label={t("library.title")}
                aria-hidden={isSmall && !drawerOpen ? true : undefined}
                ref={panelRef}
                role={isSmall ? "dialog" : undefined}
                aria-modal={isSmall && drawerOpen ? true : undefined}
                onTouchStart={isSmall && drawerOpen ? onTouchStart : undefined}
                onTouchEnd={isSmall && drawerOpen ? onTouchEnd : undefined}
              >
        <div className="panel-title-row">
          <h2 className="panel-title">{t("library.title")}</h2>
          <button
            type="button"
            className="panel-drawer-close"
            onClick={close}
            aria-label={t("library.closeMenu")}
          >
            ✕
          </button>
        </div>
        <p className="panel-subtitle">{subtitle}</p>

        <div
          ref={tabsContainerRef}
          className="panel-tabs"
          role="tablist"
          aria-label={t("library.browseBy")}
        >
          <span ref={indicatorRef} className="panel-tabs-indicator" aria-hidden="true" />
          {TABS.map((tb, i) => (
            <button
              key={tb.id}
              ref={(el) => { tabRefs.current[i] = el }}
              type="button"
              role="tab"
              aria-selected={tab === tb.id}
              className={`panel-tab ${tab === tb.id ? "is-selected" : ""}`}
              onClick={() => selectTab(tb.id)}
            >
              {t(tb.key)}
            </button>
          ))}
        </div>

        <TabSlide activeKey={tab} activeIndex={activeTabIndex} className="panel-tab-slide">
          {renderTabPanel(tab)}
        </TabSlide>
      </aside>
            </>,
            document.body,
          )
        : null}
      {bubblesEnabled && bubblesVisible && forgottenPartName && bubblePos && typeof document !== "undefined"
        ? createPortal(
            <span
              className="part-card-bubble part-card-bubble--portal"
              style={bubblePos}
              aria-hidden="true"
            >
              {bubbleText}
            </span>,
            document.body,
          )
        : null}
    </>
  )
}
