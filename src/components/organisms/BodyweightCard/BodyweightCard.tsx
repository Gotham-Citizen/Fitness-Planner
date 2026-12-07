import { useMemo, useState } from "react"

import { useTranslation } from "react-i18next"
import type { ChangeEvent } from "react"

// Hooks
import { useCountUp, useInView } from "../../../hooks/index"

import { Button, FieldError, LineChart, TextInput } from "../../atoms/index"
import { ChartPanel, RangeTabs, WeighInsModal } from "../../molecules/index"

import { convertWeightValue, fromKg, toKg } from "../../../lib/bodyweight"
import {
  deltaColor,
  pointsInRange,
  toDateInputValue,
  weeklyGroups,
  weighInPoints,
} from "../../../lib/bodyweightChart"
import { localeFromI18n } from "../../../utils/locale"

import type { User } from "../../../types/user"
import type { WeighIn, WeightUnit } from "../../../types/workout"

// Styles
import "./BodyweightCard.css"


const RANGES: Array<{ id: number; key: string }> = [
  { id: 30, key: "bw.range1M" },
  { id: 90, key: "bw.range3M" },
  { id: 365, key: "bw.range1Y" },
  { id: 0, key: "bw.rangeAll" },
]

const round1 = (v: number): number => Math.round(v * 10) / 10

/** What the bodyweight card receives from the stats page. */
export type BodyweightCardProps = {
  user: User | null
  weighIns: WeighIn[] | null
  loading: boolean
  onLogWeighIn?: (entry: { weight: number; unit: WeightUnit; loggedAt?: string }) => unknown
  onDeleteWeighIn?: (id: string) => unknown
  onSetGoal?: (weight: number | null) => unknown
  saving?: boolean
}

export const BodyweightCard = ({
  user,
  weighIns,
  loading,
  onLogWeighIn,
  onDeleteWeighIn,
  onSetGoal,
  saving,
}: BodyweightCardProps) => {
  const { t, i18n } = useTranslation()
  const locale = localeFromI18n(i18n)
  const [range, setRange] = useState(90)
  const [showLog, setShowLog] = useState(false)
  const [showGoal, setShowGoal] = useState(false)
  const [showHistoryModal, setShowHistoryModal] = useState(false)
  const [weightDraft, setWeightDraft] = useState("")
  const [dateDraft, setDateDraft] = useState(() => toDateInputValue())
  const [goalDraft, setGoalDraft] = useState(user?.targetWeight != null ? String(user.targetWeight) : "")
  const [goalUnitDraft, setGoalUnitDraft] = useState(user?.bodyweightUnit || "kg")
  const [formError, setFormError] = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)

  const unit: WeightUnit = user?.bodyweightUnit === "lbs" ? "lbs" : "kg"
  const points = useMemo(() => weighInPoints(weighIns, unit), [weighIns, unit])
  const windowed = useMemo(() => pointsInRange(points, range), [points, range])
  const current = points.length ? points[points.length - 1] : null
  // Data awakening: the run starts when the card is scrolled into view, and
  // opens on the 40 kg floor (88.2 lb) instead of zero — a bodyweight figure
  // climbing out of 0 reads as a glitch, and nobody on the card is lighter.
  const [cardRef, awake] = useInView()
  const countFloor = fromKg(40, unit) ?? 0
  const currentCount = useCountUp(current?.y ?? 0, { from: countFloor, duration: 950, delay: 160, start: awake })
  const groups = useMemo(() => weeklyGroups(weighIns, unit), [weighIns, unit])
  // Week-over-week change of the current week's average (null until 2 weeks).
  const change = groups.length > 0 ? (groups[0] as { delta?: number | null }).delta ?? null : null
  // Goal is stored in the profile unit (same convention as the bodyweight field).
  const goalKg = user?.targetWeight != null
    ? fromKg(toKg(user.targetWeight, user?.bodyweightUnit || "kg"), unit)
    : null
  const goalDisplay = goalKg != null ? Math.round(goalKg * 10) / 10 : null
  const history = groups

  const submitLog = async () => {
    const n = Number(weightDraft)
    if (!(n > 0 && n < 1500)) {
      setFormError(t("bw.positiveWeight"))
      return
    }
    try {
      setFormError(null)
      // No date means "now": the server stamps it rather than getting a null.
      const loggedAt = dateDraft ? new Date(`${dateDraft}T12:00:00`).toISOString() : undefined
      await onLogWeighIn?.({ weight: n, unit, loggedAt })
      setWeightDraft("")
      setShowLog(false)
    } catch (err) {
      setFormError((err as { message?: string }).message || t("bw.failedLog"))
    }
  }

  const handleGoalUnitChange = (nextUnit: string) => {
    const next = nextUnit === "lbs" ? "lbs" : "kg"
    if (next === goalUnitDraft) return
    setGoalDraft((prev) => convertWeightValue(prev, goalUnitDraft, next))
    setGoalUnitDraft(next)
    setFormError(null)
  }

  const submitGoal = async () => {
    const trimmed = String(goalDraft || "").trim()
    if (trimmed === "") {
      try {
        setFormError(null)
        await onSetGoal?.(null)
        setShowGoal(false)
      } catch (err) {
        setFormError((err as { message?: string }).message || t("bw.failedClearGoal"))
      }
      return
    }
    const n = Number(trimmed)
    if (!(n > 0 && n < 1500)) {
      setFormError(t("bw.positiveGoal"))
      return
    }
    try {
      setFormError(null)
      // targetWeight is stored in the profile unit; the draft may be in lbs.
      const profileUnit = user?.bodyweightUnit || "kg"
      const canonical = Number(convertWeightValue(String(n), goalUnitDraft, profileUnit))
      await onSetGoal?.(canonical)
      setShowGoal(false)
    } catch (err) {
      setFormError((err as { message?: string }).message || t("bw.failedGoal"))
    }
  }

  const removeEntry = async (id: string) => {
    try {
      setDeletingId(id)
      await onDeleteWeighIn?.(id)
    } catch {
      // toast handled upstream; keep list as-is
    } finally {
      setDeletingId(null)
    }
  }

  return (
    <section
      ref={cardRef}
      className={`balance-card metric-card${awake ? " is-awake" : ""}`}
      aria-label={t("bw.title")}
    >
      <div className="metric-card-head">
        <div>
          <h3>{t("bw.title")}</h3>
          {loading ? (
            <p className="panel-subtitle">{t("bw.loading")}</p>
          ) : current ? (
            <p className="panel-subtitle">
              <span className="metric-current">{round1(currentCount)} {unit}</span>
              {change !== null && (
                <span className="metric-delta" style={{ color: deltaColor(change) }}>
                  {" "}({change > 0 ? "+" : ""}{change} {unit}{t("bw.perWeek")})
                </span>
              )}
            </p>
          ) : (
            <p className="panel-subtitle">{t("bw.empty")}</p>
          )}
        </div>
        <div className="metric-card-actions">
          <Button
            variant="ghost"
            size="detail-small"
            onClick={() => {
              setShowGoal((s) => !s)
              setShowLog(false)
              setFormError(null)
              setGoalDraft(user?.targetWeight != null ? String(user.targetWeight) : "")
              setGoalUnitDraft(user?.bodyweightUnit || "kg")
            }}
          >
            {user?.targetWeight != null ? t("bw.goalWith", { v: user.targetWeight, u: unit }) : t("bw.goal")}
          </Button>
          {points.length > 0 && (
            <Button variant="ghost" size="detail-small" onClick={() => setShowHistoryModal(true)}>
              {t("bw.allWeighIns", { n: points.length })}
            </Button>
          )}
          <Button
            size="detail-small"
            onClick={() => { setShowLog((s) => !s); setShowGoal(false); setFormError(null) }}
          >
            {t("bw.log")}
          </Button>
        </div>
      </div>

      {showLog && (
        <div className="bw-form">
          <label className="auth-label">
            {t("bw.weight", { u: unit })}
            <TextInput
              type="number"
              min="20"
              max="1500"
              step="0.1"
              value={weightDraft}
              onChange={(e: ChangeEvent<HTMLInputElement>) => { setWeightDraft(e.target.value); setFormError(null) }}
              placeholder={t("bw.weightPh")}
              aria-label={t("bw.weightAria")}
              autoFocus
            />
          </label>
          <label className="auth-label">
            {t("bw.date")}
            <TextInput
              type="date"
              value={dateDraft}
              onChange={(e: ChangeEvent<HTMLInputElement>) => { setDateDraft(e.target.value); setFormError(null) }}
              aria-label={t("bw.dateAria")}
            />
          </label>
          <Button size="detail-small" onClick={submitLog} disabled={saving || !(Number(weightDraft) > 0)}>
            {saving ? t("bw.saving") : t("bw.saveWeighIn")}
          </Button>
          <FieldError error={formError} />
        </div>
      )}

      {showGoal && (
        <div className="bw-form bw-goal-form">
          <div className="auth-label">
            <span>{t("bw.goalWeight")}</span>
            <div className="bw-goal-controls">
              <TextInput
                type="number"
                min="20"
                max="1500"
                step="0.1"
                value={goalDraft}
                onChange={(e: ChangeEvent<HTMLInputElement>) => { setGoalDraft(e.target.value); setFormError(null) }}
                placeholder={t("bw.goalPh")}
                aria-label={t("bw.goalAria")}
                autoFocus
              />
              <select
                className="text-input text-input--unit"
                value={goalUnitDraft}
                onChange={(e: ChangeEvent<HTMLSelectElement>) => handleGoalUnitChange(e.target.value)}
                aria-label={t("bw.goalUnit")}
              >
                <option value="kg">kg</option>
                <option value="lbs">lbs</option>
              </select>
            </div>
          </div>
          <Button size="detail-small" onClick={submitGoal} disabled={saving}>
            {saving ? t("bw.saving") : t("bw.saveGoal")}
          </Button>
          <FieldError error={formError} />
        </div>
      )}

      {points.length > 0 && (
        <>
          <RangeTabs
            options={RANGES}
            value={range}
            onChange={setRange}
            ariaLabel={t("bw.range")}
            renderLabel={(r) => t(r.key)}
          />
          {windowed.length > 0 ? (
            <ChartPanel ariaLabel={t("bw.chartAria", { n: windowed.length })}>
              <LineChart points={windowed} goal={goalDisplay} unit={unit} locale={locale} animate={awake} />
            </ChartPanel>
          ) : (
            <p className="balance-hint">{t("bw.noInRange")}</p>
          )}
        </>
      )}

      {showHistoryModal && (
        <WeighInsModal
          groups={history}
          unit={unit}
          deletingId={deletingId}
          onDeleteWeighIn={removeEntry}
          onClose={() => setShowHistoryModal(false)}
        />
      )}
    </section>
  )
}
