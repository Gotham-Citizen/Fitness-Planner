// React
import { useCallback, useLayoutEffect, useRef } from "react"

// Libraries
import { useTranslation } from "react-i18next"

import { BODY_PART_CHIPS, GOAL_CHIPS, PROGRAM_TABS } from "./programsSearch"

// Utils
import { bodyPartName } from "../../../lib/presets/index"

// Programme tab strip with its sliding indicator, plus the goal/body-part chips.
/** One filter chip: a preset body part id, or a preset with its own label. */
type ProgramsChip = string | { id: string; label?: string | ((lang: string) => string) }

/** What the programme tab strip receives. */
export type ProgramsTabsProps = {
  activeTab: string
  onTabChange: (tab: string) => void
  goalChip?: string | null
  bodyPartChip?: string | null
  onPickGoal: (goal: string) => void
  onPickBodyPart: (part: string) => void
  lang: string
}

export const ProgramsTabs = ({
  activeTab,
  onTabChange,
  goalChip,
  bodyPartChip,
  onPickGoal,
  onPickBodyPart,
  lang,
}: ProgramsTabsProps) => {
  const { t } = useTranslation()
  const tabsRef = useRef<(HTMLButtonElement | null)[]>([])
  const trackRef = useRef<HTMLDivElement | null>(null)
  const indicatorRef = useRef<HTMLSpanElement | null>(null)

  const measureIndicator = useCallback(() => {
    const btn = tabsRef.current[PROGRAM_TABS.findIndex((tab: { id: string }) => tab.id === activeTab)]
    if (!btn || !indicatorRef.current) return
    // offsetLeft/offsetWidth share the indicator's own origin (the tab strip's
    // padding box). Rect deltas also included the strip's 1px border, which
    // nudged the pill off its tab. Round so the border lands on whole pixels.
    indicatorRef.current.style.left = `${Math.round(btn.offsetLeft)}px`
    indicatorRef.current.style.width = `${Math.round(btn.offsetWidth)}px`
  }, [activeTab])

  useLayoutEffect(() => {
    measureIndicator()
    const track = trackRef.current
    if (!track || typeof ResizeObserver === "undefined") return undefined
    // Switching tabs swaps the panel, which can add or remove the page's
    // vertical scrollbar and so resize the tab strip after this render. Watch
    // the strip and the tabs themselves so the pill always matches its tab.
    const observer = new ResizeObserver(() => measureIndicator())
    observer.observe(track)
    tabsRef.current.forEach((btn: HTMLButtonElement | null) => {
      if (btn) observer.observe(btn)
    })
    return () => observer.disconnect()
  }, [activeTab, measureIndicator])

  const chips: ProgramsChip[] = BODY_PART_CHIPS()

  return (
    <>
      {/* A single-select button group, not a tablist: the strip filters the
          list below it in place, so there is no tabpanel to point
          `aria-controls` at. */}
      <div className="programs-tabs" role="group" aria-label={t("presets.tabsAria")}>
        {/* The track scrolls with the strip; the indicator lives inside it
            so it travels with the tabs instead of pinning to the strip. */}
        <div className="programs-tabs-track" ref={trackRef}>
          <span ref={indicatorRef} className="programs-tabs-indicator" aria-hidden="true" />
          {PROGRAM_TABS.map((tb: { id: string; key: string }, i: number) => (
            <button
              key={tb.id}
              ref={(el: HTMLButtonElement | null) => { tabsRef.current[i] = el }}
              type="button"
              aria-pressed={activeTab === tb.id}
              className={`programs-tab ${activeTab === tb.id ? "is-selected" : ""}`}
              onClick={() => onTabChange(tb.id)}
            >
              <span className="programs-tab-label">{t(tb.key)}</span>
            </button>
          ))}
        </div>
      </div>

      {(activeTab === "goals" || activeTab === "bodyparts") && (
        <div className="programs-chips">
          {(activeTab === "goals" ? (GOAL_CHIPS as ProgramsChip[]) : chips).map((chip: ProgramsChip) => {
            const id = typeof chip === "string" ? chip : chip.id
            const label = typeof chip === "string"
              ? bodyPartName(chip, lang)
              : typeof chip.label === "function"
                ? chip.label(lang)
                : (chip.label ?? bodyPartName(chip.id, lang))
            if (!label) return null
            const selected = activeTab === "goals" ? goalChip === id : bodyPartChip === id
            const onClick = () => {
              if (activeTab === "goals") onPickGoal(id)
              else onPickBodyPart(id)
            }
            return (
              <button
                key={id}
                type="button"
                className="target-chip"
                aria-pressed={selected}
                onClick={onClick}
              >
                {label}
              </button>
            )
          })}
        </div>
      )}
    </>
  )
}
