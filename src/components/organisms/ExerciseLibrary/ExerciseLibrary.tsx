// React
import { useEffect, useMemo, useRef } from "react"
import { createPortal } from "react-dom"

// Libraries
import { useTranslation } from "react-i18next"

// Hooks
import { useDialogFocus, usePanelDrawer } from "../../../hooks/index"

import { ExerciseLibraryPanels } from "./ExerciseLibraryPanels"
import { TABS } from "./libraryModel"
import { buildPartCards, lastTrainedByPart, sortLibraryExercises } from "./libraryParts"
import type { ExerciseLibraryProps, LibraryTab } from "./libraryTypes"
import { useForgottenBubble } from "./useForgottenBubble"
import { useLibraryTabs } from "./useLibraryTabs"
// Components
import { TabSlide } from "../../atoms"

import { applyCssStyle, normalizeLang } from "../../../utils/index"

// Utils
// Styles
import "./ExerciseLibrary.css"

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
}: ExerciseLibraryProps) => {
  const { t, i18n } = useTranslation()
  const lang = normalizeLang(i18n.language)
  const bubblesEnabled = Boolean(showMuscleBubbles)
  const requestedRef = useRef(false)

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

  const { tab, tabsContainerRef, tabRefs, indicatorRef, activeTabIndex, selectTab } = useLibraryTabs()

  const sortedExercises = useMemo(
    () => sortLibraryExercises(exercises || [], { sortByAlpha, sortByDifficulty, lang }),
    [exercises, sortByDifficulty, sortByAlpha, lang],
  )

  const partCards = useMemo(() => buildPartCards(hierarchy), [hierarchy])

  const partLastTrained = useMemo(() => lastTrainedByPart(recentTouched), [recentTouched])

  const {
    bubblesVisible,
    bubblePos,
    bubbleText,
    forgottenPartName,
    bubbleCardRef,
    partGridRef,
    panelRef,
    resetBubble,
    hideBubbles,
  } = useForgottenBubble({
    bubblesEnabled,
    partCards,
    partLastTrained,
    tab,
    libraryOpen,
    drawerOpen,
  })
  useDialogFocus(panelRef, { enabled: isSmall && drawerOpen })

  // Part card: hand the scope to the main page and close the drawer;
  // clicking the active part again clears the selection.
  const handleSelectCategory = (name: string) => {
    const isActiveSelection = name === selectedCategory && !selectedTarget
    onSelectCategory?.(isActiveSelection ? null : name)
    close()
  }

  const handleSelectTarget = (category: string, target: string) => {
    onSelectTarget?.(category, target)
    close()
  }

  // Equipment card: hand the scope to the main page and close the drawer
  // on every viewport.
  const handleSelectEquipment = (equipment?: string | null) => {
    onSelectEquipment?.(equipment)
    close()
  }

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

  const handleSelectTab = (id: LibraryTab) => {
    selectTab(id)
    if (id === "parts") resetBubble()
    else hideBubbles()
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
                  role="group"
                  aria-label={t("library.browseBy")}
                >
                  <span ref={indicatorRef} className="panel-tabs-indicator" aria-hidden="true" />
                  {TABS.map((tb, i) => (
                    <button
                      key={tb.id}
                      ref={(el) => { tabRefs.current[i] = el }}
                      type="button"
                      aria-pressed={tab === tb.id}
                      className={`panel-tab ${tab === tb.id ? "is-selected" : ""}`}
                      onClick={() => handleSelectTab(tb.id)}
                    >
                      {t(tb.key)}
                    </button>
                  ))}
                </div>

                <TabSlide activeKey={tab} activeIndex={activeTabIndex} className="panel-tab-slide">
                  <ExerciseLibraryPanels
                    tab={tab}
                    hierarchy={hierarchy}
                    lang={lang}
                    sortedExercises={sortedExercises}
                    onSelectEquipment={handleSelectEquipment}
                    recentTouched={recentTouched}
                    recentUnexplored={recentUnexplored}
                    recentLoading={recentLoading}
                    onSelectTarget={handleSelectTarget}
                    partCards={partCards}
                    selectedCategory={selectedCategory}
                    onSelectCategory={handleSelectCategory}
                    forgottenPartName={forgottenPartName}
                    bubbleCardRef={bubbleCardRef}
                    partGridRef={partGridRef}
                  />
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
              ref={(el) => applyCssStyle(el, bubblePos)}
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
