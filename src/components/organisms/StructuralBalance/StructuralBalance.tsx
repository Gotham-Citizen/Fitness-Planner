import { useMemo, useState } from "react"

import { useTranslation } from "react-i18next"

import { StaggeredEntry } from "../../atoms"
import { RangeTabs } from "../../molecules"

import { BALANCE_STATUSES, type BalanceRole, type BalanceRow, type BalanceTemplate, computeBalance, DEFAULT_TEMPLATE_ID, EVALUATION_MODES, exerciseName as localizedExName, TEMPLATE_LIST } from "../../../lib/index"
import { normalizeLang } from "../../../utils/index"

import type { Exercise, Session } from "../../../types/index"

// Styles
import "./StructuralBalance.css"

const exerciseName = (
  exercises: Exercise[] | null | undefined,
  id: Exercise["id"],
  lang: string,
): string => {
  const ex = (exercises || []).find((e: Exercise) => e.id === id)
  return ex ? localizedExName(ex, lang) : String(id)
}

/** What the structural-balance card receives. */
export type StructuralBalanceProps = {
  sessions: Session[]
  exercises: Exercise[]
  bodyweightKg: number
  gender?: string | null
}

export const StructuralBalance = ({
  sessions,
  exercises,
  bodyweightKg,
  gender,
}: StructuralBalanceProps) => {
  const { t, i18n } = useTranslation()
  const lang = normalizeLang(i18n.language)
  const [templateId, setTemplateId] = useState(DEFAULT_TEMPLATE_ID)
  const statusLabel = (s: string): string => {
    if (s === BALANCE_STATUSES.BALANCED) return t("structural.balanced")
    if (s === BALANCE_STATUSES.BORDERLINE) return t("structural.borderline")
    if (s === BALANCE_STATUSES.WEAK) return t("structural.weak")
    return t("structural.noData")
  }
  const template = useMemo(
    () => TEMPLATE_LIST.find((tpl: BalanceTemplate) => tpl.id === templateId) as BalanceTemplate,
    [templateId],
  )
  const rows = useMemo(
    () => computeBalance({ sessions, exercises, template, bodyweightKg, gender }),
    [sessions, exercises, template, bodyweightKg, gender],
  )
  const balanced = rows.filter((r: BalanceRow) => r.status === BALANCE_STATUSES.BALANCED).length

  return (
    <section className="balance-section" aria-label={t("structural.title")}>
      <div className="balance-section-head">
        <h3>{t("structural.title")}</h3>
        <p className="panel-subtitle">
          {t("structural.balancedOf", { a: balanced, b: rows.length })}
        </p>
      </div>
      <RangeTabs
        options={TEMPLATE_LIST}
        value={template.id}
        onChange={setTemplateId}
        ariaLabel={t("structural.template")}
        renderLabel={(tpl: BalanceTemplate) => tpl.label}
      />
      {!(bodyweightKg > 0) && template.roles.some((r: BalanceRole) => r.evaluationMode === EVALUATION_MODES.BODYWEIGHT_RATIO) && (
        <p className="balance-hint">{t("structural.needBwHint")}</p>
      )}
      <ul className="balance-ratio-list">
        {rows.map((row: BalanceRow, index: number) => {
          const role = template.roles.find((r: BalanceRole) => r.id === row.roleId) as BalanceRole
          const isReps = role.evaluationMode === EVALUATION_MODES.REP_COUNT
          // In zh the role label is English-only: show the Chinese exercise
          // name in the label and keep the English name in the sub line.
          const displayId = (row.mappedExerciseId ?? row.configuredExerciseId) as Exercise["id"]
          const subName = (id: Exercise["id"]) => exerciseName(exercises, id, lang)
          return (
            <StaggeredEntry as="li" key={row.roleId} index={index} step={50} className={`balance-ratio is-${row.status}`}>
              <div className="balance-ratio-head">
                <div>
                  <span className="balance-ratio-label">{lang === "zh" ? exerciseName(exercises, displayId, "zh") : role.label}</span>
                  <span className="recovery-sub">
                    {" "}{t("structural.target", { v: row.targetPct, u: isReps ? t("structural.repsUnit") : t("structural.pctUnit") })}
                    {row.actualPct != null && isFinite(row.actualPct) ? t("structural.youAt", { v: Math.round(row.actualPct) }) : ""}
                    {row.needsAnchor ? t("structural.needAnchor") : ""}
                    {row.needsBodyweight ? t("structural.needBw") : ""}
                  </span>
                </div>
                <span className={`recovery-badge is-${row.status === "no-data" ? "recovering" : row.status === "balanced" ? "recovered" : row.status === "borderline" ? "recovering" : "fatigued"}`}>
                  {statusLabel(row.status)}
                </span>
              </div>
              <div className="balance-ratio-meta">
                <span className="recovery-sub">
                  {row.current
                    ? isReps
                      ? t("structural.currentReps", { r: row.current.r, name: subName(row.mappedExerciseId as Exercise["id"]) })
                      : t("structural.currentBest", { v: row.current.estKg != null ? t("structural.estRm", { v: row.current.estKg.toFixed(1) }) : t("structural.atReps", { v: row.current.repsKg?.toFixed(1), r: role.reps }), name: subName(row.mappedExerciseId as Exercise["id"]) })
                    : t("structural.noDataFor", { name: subName(row.configuredExerciseId as Exercise["id"]) })}
                </span>
              </div>
            </StaggeredEntry>
          )
        })}
      </ul>
    </section>
  )
}
