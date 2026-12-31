import { useMemo } from "react"

import { useTranslation } from "react-i18next"

import { Button, SaveButton } from "../../atoms"

import { streakFactFor } from "../../../lib/index"
import { applyCssStyle } from "../../../utils/index"

import "./StreakView.css"

const MILESTONES = [2, 4, 6, 10, 12, 16, 26, 52]

const nextMilestone = (weeks: number) => MILESTONES.find((m) => m > weeks) ?? weeks + 10

const FlameIcon = () => (
  <svg width="48" height="48" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M12 2c.8 3.4 5.2 5.6 5.2 10.2a5.2 5.2 0 0 1-10.4 0c0-2.1 1-3.4 2.1-4.4.1 2 1 3 2.1 3.2C10.6 8.4 10.6 5 12 2z" />
  </svg>
)

const CheckIcon = () => (
  <svg
    width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"
  >
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </svg>
)

/**
 * Full streak screen: consecutive weeks, total workout days, the single
 * unlocked fact, and the exit control. `mode="finish"` (straight after a
 * workout) keeps the summary-style bottom Done; `mode="view"` (opened from the
 * journal) swaps it for a back button in the upper left, like the history
 * workout summary.
 */
export type StreakViewProps = {
  weeks?: number
  totalDays?: number
  milestone?: number
  mode?: "finish" | "view"
  onDone?: () => void
}

export const StreakView = ({
  weeks = 0,
  totalDays = 0,
  milestone = nextMilestone(weeks),
  mode = "finish",
  onDone,
}: StreakViewProps) => {
  const { t } = useTranslation()

  // Params — show the four most recent completed weeks plus the current one.
  const VISIBLE_CHECKINS = 4
  const weekCount = Number.isFinite(weeks) ? weeks : 0
  const startWeek = Math.max(0, weekCount - VISIBLE_CHECKINS) + 1
  const recent = Array.from(
    { length: Math.min(VISIBLE_CHECKINS, weekCount) },
    (_, i) => startWeek + i,
  )
  const earlier = Math.max(0, weekCount - recent.length)
  const progress = Math.min(100, (weekCount / milestone) * 100)

  // Hooks — labels and the fact are translated at render time.
  const spanLabel = useMemo(() => {
    if (weeks === 1) return t("journal.streakSpanWeek")
    if (weeks === 4) return t("journal.streakSpanMonth")
    if (weeks === 8) return t("journal.streakSpanTwoMonths")
    return t("journal.streakSpanWeeks", { count: weeks })
  }, [t, weeks])

  const fact = useMemo(() => {
    // streakFactFor validates the returnObjects array at runtime.
    return streakFactFor(totalDays, t("journal.streakFacts", { returnObjects: true }))
  }, [t, totalDays])

  return (
    <section className="streak-page" aria-label={t("journal.streakPageTitle")}>
      {mode === "view" && (
        <div className="streak-topbar">
          <Button className="streak-back" onClick={onDone}>
            {t("common.back")}
          </Button>
        </div>
      )}
      <div className="streak-wrap">
        <section className="streak-hero" aria-labelledby="streak-title">
          <p className="streak-label">{t("journal.streakPageTitle")}</p>
          <div className="streak-flame">
            <FlameIcon />
          </div>
          <p className="streak-num" id="streak-title">{weeks}</p>
          <p className="streak-unit">{t("journal.streakUnitWeeks")}</p>
          <p className="streak-sub">{t("journal.streakSpan", { span: spanLabel })}</p>
        </section>

        <section className="streak-panel">
          <div className="streak-card">
            <div className="streak-cardhead">
              <h2>{t("journal.streakCheckins")}</h2>
              {earlier > 0 && <span>{t("journal.streakEarlierWeeks", { count: earlier })}</span>}
            </div>

            <ol className="streak-weeks">
              {recent.map((n) => (
                <li key={n}>
                  <span className="streak-dot"><CheckIcon /></span>
                  <span className="streak-wk">{t("journal.streakWeekLabel", { count: n })}</span>
                </li>
              ))}
              <li aria-current="step">
                <span className="streak-dot streak-dot--open" />
                <span className="streak-wk streak-wk--now">{t("journal.streakThisWeek")}</span>
              </li>
            </ol>

            <div className="streak-ms">
              <span className="streak-ms-title">{t("journal.streakNextMilestone", { count: milestone })}</span>
              <span>{t("journal.streakOf", { done: weeks, target: milestone })}</span>
            </div>
            <div
              className="streak-bar"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={milestone}
              aria-valuenow={weeks}
              aria-label={t("journal.streakProgressAria")}
            >
              <div className="streak-bar-fill" ref={(el) => applyCssStyle(el, { width: `${progress}%` })} />
            </div>
          </div>

          <div className="streak-card streak-total">
            <b>{totalDays}</b>
            <span>{t("journal.streakTotalDaysLabel")}</span>
          </div>
        </section>

        <footer className="streak-foot">
          {fact ? (
            <>
              <p className="streak-dyk">{t("journal.streakDidYouKnow")}</p>
              <p className="streak-fact">{fact}</p>
            </>
          ) : null}
          {mode !== "view" && (
            <SaveButton type="button" className="streak-done" onDone={onDone}>
              {t("summary.done")}
            </SaveButton>
          )}
        </footer>
      </div>
    </section>
  )
}
