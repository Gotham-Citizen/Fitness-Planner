// Libraries
import { useTranslation } from "react-i18next"
import type { RefObject } from "react"

import type { BalanceFormatters } from "./balanceFormat"
import type { BalanceMode } from "./balanceModel"

// Utils
import { localizedMuscleLabel } from "../../../lib/muscleMap"

/**
 * Ranked muscle rows for the visible side: empty-state copy for each mode, then
 * one tappable row per muscle that highlights it on the map.
 */
/** What one side's ranked muscle list needs. */
export type BalanceMuscleListProps = {
  mode: BalanceMode
  side: "front" | "back"
  visibleSlugs: string[]
  otherSideCount: number
  recoveryStall: { count: number; eta: string } | null
  selected: string | null
  onToggle: (slug: string) => void
  formatters: BalanceFormatters
  strengthTrained: Record<string, boolean | undefined>
  listRef: RefObject<HTMLUListElement | null>
}

export const BalanceMuscleList = ({
  mode,
  side,
  visibleSlugs,
  otherSideCount,
  recoveryStall,
  selected,
  onToggle,
  formatters,
  strengthTrained,
  listRef,
}: BalanceMuscleListProps) => {
  const { t } = useTranslation()
  const { barPercentFor, badgeFor, detailFor } = formatters
  const sideName = (s: string): string => s === "back" ? t("balance.back") : t("balance.front")

  return (
    <div className="balance-lists">
      <h3>{t("balance.listHeading", { mode: mode === "volume" ? t("balance.hardestFirst") : mode === "ready" ? t("balance.ready") : mode === "recovery" ? t("balance.recovering") : mode === "fatigue" ? t("balance.fatigued") : t("balance.strongestFirst"), side: sideName(side) })}</h3>
      {visibleSlugs.length === 0 ? (
        <div className="balance-empty">
          <p className="balance-hint">
            {mode === "ready"
              ? otherSideCount > 0
                ? t("balance.emptyReadyOther", { a: sideName(side), n: otherSideCount, b: sideName(side === "back" ? "front" : "back") })
                : t("balance.emptyReadyNone")
              : mode === "recovery"
                ? otherSideCount > 0
                  ? t("balance.emptyRecoveryOther", { a: sideName(side), n: otherSideCount, b: sideName(side === "back" ? "front" : "back") })
                  : recoveryStall
                    ? t("balance.emptyRecoveryStall", { n: recoveryStall.count, eta: recoveryStall.eta })
                    : t("balance.emptyRecoveryNone")
                : mode === "fatigue"
                  ? otherSideCount > 0
                    ? t("balance.emptyFatigueOther", { a: sideName(side), n: otherSideCount, b: sideName(side === "back" ? "front" : "back") })
                    : t("balance.emptyFatigueNone")
                  : t("balance.emptyDefault")}
          </p>
        </div>
      ) : (
        <ul className="recovery-list" ref={listRef}>
          {visibleSlugs.map((slug: string) => (
            <li
              key={slug}
              data-slug={slug}
              className={`recovery-row is-clickable is-${mode === "recovery" ? "recovering" : mode === "fatigue" ? "fatigued" : mode}${mode === "strength" && !strengthTrained[slug] ? " is-untrained" : ""} ${selected === slug ? "is-selected" : ""}`}
            >
              <button
                type="button"
                className="recovery-row-button"
                role="button"
                tabIndex={0}
                aria-pressed={selected === slug}
                aria-label={`${selected === slug ? t("balance.deselect") : t("balance.highlight")} ${localizedMuscleLabel(slug)} ${t("balance.onMap")}`}
                onClick={() => onToggle(slug)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault()
                    onToggle(slug)
                  }
                }}
              >
                <div className="recovery-row-head">
                  <div className="recovery-row-info">
                    <span className="recovery-label">{localizedMuscleLabel(slug)}</span>
                    <span className="recovery-sub">{detailFor(slug)}</span>
                  </div>
                  <span className="recovery-badge">{badgeFor(slug)}</span>
                </div>
                <div className="recovery-bar" role="progressbar" aria-valuenow={barPercentFor(slug)} aria-valuemin={0} aria-valuemax={100} aria-label={`${localizedMuscleLabel(slug)} ${barPercentFor(slug)}%`}>
                  <div className="recovery-bar-fill" style={{ width: `${barPercentFor(slug)}%` }} />
                </div>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
