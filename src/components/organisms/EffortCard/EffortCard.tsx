import { useMemo, useState } from "react"

import { useTranslation } from "react-i18next"

// Hooks
import { useCountUp, useInView } from "../../../hooks/index"

import { LineChart } from "../../atoms"
import { ChartPanel, RangeTabs } from "../../molecules"

import { effortHistogram, effortSummary, effortWeeks, HARD_RIR, HARD_RPE, hasEffort, normalizeEffortScale, rirToRpe } from "../../../lib/index"
import { applyCssStyle, localeFromI18n } from "../../../utils/index"

import type { EffortScaleMode, SessionLike } from "../../../types/index"

import "./EffortCard.css"

const RANGES = [
  { id: 30, key: "bw.range1M" },
  { id: 90, key: "bw.range3M" },
  { id: 365, key: "bw.range1Y" },
  { id: 0, key: "bw.rangeAll" },
]

const fmtEffort = (v: number) => {
  return (Math.round(v * 10) / 10).toFixed(1)
}

export type EffortCardProps = {
  sessions?: readonly SessionLike[] | null
  effortScale?: EffortScaleMode | null
}

export const EffortCard = ({ sessions, effortScale }: EffortCardProps) => {
  const { t, i18n } = useTranslation()
  const locale = localeFromI18n(i18n)
  const [range, setRange] = useState(90)
  const scale = normalizeEffortScale(effortScale)
  const isRpe = scale === "rpe"
  const unit = isRpe ? "RPE" : "RIR"
  const anyEffort = useMemo(() => hasEffort(sessions), [sessions])
  const summary = useMemo(() => effortSummary(sessions, range), [sessions, range])
  const weeks = useMemo(() => effortWeeks(sessions, range), [sessions, range])
  const histogram = useMemo(() => effortHistogram(sessions, range), [sessions, range])
  // Weeks with no ratings have no point to plot; the chart needs a number.
  const points = useMemo(
    () => weeks
      .map((w) => ({
        t: w.t,
        y: isRpe ? rirToRpe(w.rir) : w.rir,
        note: `${w.sets} sets`,
      }))
      .filter((p): p is { t: number; y: number; note: string } => p.y != null),
    [weeks, isRpe],
  )
  const maxBin = useMemo(() => Math.max(1, ...histogram.map((b) => b.n)), [histogram])
  const avgDisplay = useMemo(
    () => (summary.avg == null ? null : (isRpe ? rirToRpe(summary.avg) : summary.avg)),
    [summary.avg, isRpe],
  )

  // Data awakening: the run starts when the card is scrolled into view.
  const [cardRef, awake] = useInView()
  const avgCount = useCountUp(avgDisplay ?? 0, { duration: 900, delay: 160, start: awake })
  const hardCount = useCountUp(summary.hardPct == null ? 0 : summary.hardPct * 100, {
    duration: 900,
    delay: 240,
    start: awake,
  })

  const hardLabel = isRpe ? fmtEffort(HARD_RPE) : fmtEffort(HARD_RIR)

  return (
    <section
      ref={cardRef}
      className={`balance-card metric-card${awake ? " is-awake" : ""}`}
      aria-label={t("effort.title")}
    >
      <div className="metric-card-head">
        <div>
          <h3>{t("effort.title")} <span className="metric-delta" ref={(el) => applyCssStyle(el, { textTransform: "none", letterSpacing: 0 })}>{t("effort.subtitle")}</span></h3>
        </div>
      </div>

      {!anyEffort ? (
        <p className="balance-hint">{t("effort.noData")}</p>
      ) : (
        <>
          <RangeTabs
            options={RANGES}
            value={range}
            onChange={setRange}
            ariaLabel={t("effort.range")}
            renderLabel={(r) => t(r.key)}
          />
          {summary.rated === 0 ? (
            <p className="balance-hint">{t("effort.noRated")}</p>
          ) : (
            <>
              <div className="metric-stats">
                <div>
                  <div className="metric-stat-v">{avgDisplay == null ? "–" : `${fmtEffort(avgCount)} ${unit}`}</div>
                  <div className="metric-stat-label">{t("effort.avg")}</div>
                </div>
                <div ref={(el) => applyCssStyle(el, { textAlign: "end" })}>
                  <div className="metric-stat-v" ref={(el) => applyCssStyle(el, { color: "var(--yellow, var(--accent))" })}>{summary.hardPct == null ? "–" : `${Math.round(hardCount)}%`}</div>
                  <div className="metric-stat-label">{t("effort.hardOf", { v: hardLabel, u: unit })}</div>
                </div>
              </div>
              <div className="metric-coverage">{t("effort.coverage", { rated: summary.rated, done: summary.done })}</div>
              <h4 className="metric-sec">{t("effort.weekByWeek")}</h4>
              {points.length > 1 ? (
                <ChartPanel ariaLabel={t("effort.chartAria", { u: unit, n: points.length })}>
                  <LineChart points={points} h={140} unit={unit} color="var(--yellow, var(--accent))" invert={!isRpe} locale={locale} animate={awake} />
                </ChartPanel>
              ) : (
                <p className="balance-hint">{t("effort.needWeeks")}</p>
              )}
              <h4 className="metric-sec">{t("effort.whereLand")}</h4>
              {histogram.map((b, barIndex) => {
                const label = isRpe
                  ? (b.tail ? `${unit} 6-` : `${unit} ${10 - b.rir}`)
                  : (b.tail ? `${unit} ${b.rir}+` : `${unit} ${b.rir}`)
                return (
                  <div
                    key={b.tail ? "tail" : b.rir}
                    className="mrow"
                    ref={(el) => applyCssStyle(el, { "--bar-index": barIndex })}
                  >
                    <span className="nm">{label}</span>
                    <span className="bar">
                      <i
                        ref={(el) => applyCssStyle(el, {
                          width: `${Math.round((b.n / maxBin) * 100)}%`,
                          background: b.rir <= HARD_RIR ? "var(--yellow, var(--accent))" : "var(--text-muted)",
                        })}
                      />
                    </span>
                    <span className="v">{b.n ? `${b.n} · ${Math.round(b.pct * 100)}%` : "–"}</span>
                  </div>
                )
              })}
              <div className="metric-coverage">
                {t("effort.footnote")}
              </div>
            </>
          )}
        </>
      )}
    </section>
  )
}
