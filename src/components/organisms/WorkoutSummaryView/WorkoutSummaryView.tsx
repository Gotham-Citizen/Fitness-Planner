// React
import { useMemo, useState } from "react"

// Libraries
import { useTranslation } from "react-i18next"

// Components
import { Button, ComparisonImage, StatCard } from "../../atoms/index"
import { PageCarousel } from "../../molecules/index"
import { StatIcon } from "./statIcons"
import { SummaryExerciseCard } from "./SummaryExerciseCard"
import { formatDate, formatNum } from "./summaryFormat"

// Utils
import { sessionBodyweightKg } from "../../../lib/bodyweight"
import { calorieComparisonFor, kcalForSession } from "../../../lib/calories"
import { resolveShowEffort } from "../../../lib/effort"
import { buildExerciseMeta, type ExerciseMeta, lookupExercise } from "../../../lib/exerciseIds"
import { isMaleGender, previousBestsByExercise } from "../../../lib/ranks"
import { formatDuration, summarizeSession } from "../../../lib/summary"
import { fromKg, toKg } from "../../../lib/units"
import { localeFromI18n, normalizeLang } from "../../../utils/locale"

import type { Session, SetLike, WeightUnit, WorkoutList } from "../../../types/workout"

// Styles
import "./WorkoutSummaryView.css"

// mode="finish" (post-workout: Done + View sessions) or
// mode="history" (from a sessions card: single primary Back button at the top).
// gender: 'male' | 'female' | 'other' | null (null = unspecified -> show both).
// `onDone` finishes a live session and `onBack` leaves a history summary, so
// each action only exists in its own mode and both stay optional.
/** Catalog fields the calorie estimate reads beside the display ones. */
type SummaryExerciseMeta = ExerciseMeta & { category?: string | null; equipment?: string | null }

type WorkoutSummaryViewProps = {
  list: WorkoutList | null
  session: Session | null
  mode?: "finish" | "history"
  heroTitle?: string | null
  onDone?: (() => void) | null
  onBack?: (() => void) | null
  previousSessions: Session[]
  gender: string | null
  weightUnit?: WeightUnit
  bodyweightKg?: number | null
}

export const WorkoutSummaryView = ({
  list,
  session,
  mode = "finish",
  heroTitle = null,
  onDone = null,
  onBack = null,
  previousSessions,
  gender,
  weightUnit = "kg",
  bodyweightKg = null,
}: WorkoutSummaryViewProps) => {
  const { t, i18n } = useTranslation()
  const locale = localeFromI18n(i18n)
  const lang = normalizeLang(i18n.language)
  const unit = weightUnit === "lbs" ? "lbs" : "kg"
  const [previewGender, setPreviewGender] = useState<"male" | "female" | null>(null)
  const summary = summarizeSession(session, list, {
    kg: t("summary.cmpKg", { returnObjects: true }),
    lbs: t("summary.cmpLbs", { returnObjects: true }),
  })
  const inLbs = unit === "lbs"
  const totalVolume = inLbs ? summary.totalVolumeLbs : summary.totalVolumeKg
  const comparison = inLbs ? summary.comparisonLbs : summary.comparison

  const exerciseMeta = useMemo(
    () => buildExerciseMeta<SummaryExerciseMeta>(list?.exercises || []),
    [list],
  )

  // Values — kg-normalized sets and calorie estimate (no fallback weight).
  // Each set carries its movement's catalog class, so bodyweight and
  // conditioning work (burpees, cardio machines) earn their own MET instead of
  // being dropped for carrying no external load.
  const kcalSets = (session?.sets || []).map((set) => {
    const meta = lookupExercise(exerciseMeta, set?.exercise_id)
    return {
      reps: Number(set?.reps) || 0,
      weightKg: toKg(set?.weight, set?.weight_unit) || 0,
      category: meta?.category,
      equipment: meta?.equipment,
      name: meta?.name,
    }
  })
  const weightKg = sessionBodyweightKg(session, bodyweightKg)
  const durationMin = Number.isFinite(summary.durationMs) ? summary.durationMs / 60000 : 0
  const calories = kcalForSession({ bodyKg: weightKg, minutes: durationMin, sets: kcalSets })
  const calorieLabels = t("summary.cmpKcal", { returnObjects: true })
  const calorieComparison = calorieComparisonFor(calories.kcal, calorieLabels)

  // Logged effort shows only on exercises with effort logging enabled
  // (see resolveShowEffort for the flag-unknown fallback).
  const showEffortFor = (exerciseId: string | number, exSets: readonly SetLike[] | null | undefined) => {
    return resolveShowEffort(lookupExercise<SummaryExerciseMeta>(exerciseMeta, exerciseId), exSets)
  }

  // Weight is optional (bodyweight work logs reps only), so a missing or zero
  // weight drops the "× kg" part instead of rendering "× ? kg".
  const displaySetWeight = (s: SetLike) => {
    const weight = s?.weight
    const raw = typeof weight === "number" ? weight : parseFloat(String(weight ?? ""))
    if (!Number.isFinite(raw) || raw <= 0) return null
    const converted = fromKg(toKg(raw, s.weight_unit), unit)
    if (converted == null) return { weight: raw, unit: s.weight_unit || unit }
    return { weight: converted, unit }
  }

  const formatSetTag = (s: SetLike, i: number) => {
    const dw = displaySetWeight(s)
    return dw
      ? t("summary.setTag", { i: i + 1, reps: s.reps ?? "?", weight: dw.weight, unit: dw.unit })
      : t("summary.setTagNoWeight", { i: i + 1, reps: s.reps ?? "?" })
  }

  const prevBests = useMemo(
    () => previousBestsByExercise(previousSessions, session?.id),
    [previousSessions, session?.id],
  )

  const specified = gender === "male" || gender === "female" || gender === "other"
  const resolvedUserGender = specified ? (isMaleGender(gender) ? "male" : "female") : null
  // When gender is set, allow flipping to preview the other table (view-only).
  const displayGender = specified ? (previewGender ?? resolvedUserGender) : null
  const otherGender = displayGender === "male" ? "female" : "male"

  return (
    <section className="summary-view">
      {mode === "history" && (
        <Button className="summary-back" onClick={onBack ?? undefined}>
          {t("summary.backToSessions")}
        </Button>
      )}
      <div className="summary-hero">
        <h2 className="summary-title">{heroTitle || t("summary.complete")}</h2>
        <p className="summary-subtitle">
          {formatDate(summary.completedAt, locale)}
        </p>
        {Number(session?.removedEmptySets) > 0 && (
          <p className="summary-removed-note" role="status">
            {t("summary.removed", { count: session?.removedEmptySets })}
          </p>
        )}
      </div>

      <PageCarousel
        className="summary-carousel"
        ariaLabel={t("summary.carouselLabel")}
        pageTitles={[
          list?.name ?? "",
          t("summary.funFact"),
          ...(calorieComparison ? [t("summary.calorieFact")] : []),
        ]}
        pageLabels={[
          t("summary.statsPage"),
          t("summary.funPage"),
          ...(calorieComparison ? [t("summary.caloriePage")] : []),
        ]}
        prevLabel={t("carousel.prev")}
        nextLabel={t("carousel.next")}
      >
        <div className="summary-stats">
          <StatCard
            icon={<StatIcon name="duration" />}
            value={formatDuration(summary.durationMs, lang)}
            label={t("summary.duration")}
          />
          <StatCard
            icon={<StatIcon name="exercises" />}
            value={summary.exerciseCount}
            label={t("summary.exercises")}
          />
          <StatCard
            icon={<StatIcon name="sets" />}
            value={summary.setCount}
            label={t("summary.sets")}
          />
          <StatCard
            icon={<StatIcon name="volume" />}
            value={`${formatNum(totalVolume, locale)} ${unit}`}
            label={t("summary.volume")}
          />
        </div>
        {comparison && totalVolume > 0 && (
          <div className="summary-fun" role="status">
            <p className="summary-fun-text">
              {t("summary.funLead", { v: formatNum(totalVolume, locale), u: unit })}{" "}
              {comparison.times > 1 ? `${comparison.times}× ` : ""}{comparison.label}!
            </p>
            <ComparisonImage slug={comparison.slug} className="summary-fun-img" />
          </div>
        )}
        {calorieComparison && (
          <div className="summary-fun summary-fun-kcal" role="status">
            <p className="summary-fun-text">
              {t("summary.kcalLead", { v: formatNum(Math.round(calories.kcal), locale) })}{" "}
              {calorieComparison.times > 1 ? `${calorieComparison.times}× ` : ""}{calorieComparison.label}!
            </p>
            <ComparisonImage slug={calorieComparison.slug} className="summary-fun-img" />
            <p className="summary-fun-note">{t("summary.kcalEstimateNote")}</p>
          </div>
        )}
      </PageCarousel>

      {specified && (
        <div className="rank-flip-row">
          <span>{t("summary.standards", { g: displayGender === "male" ? t("summary.male") : t("summary.female") })}</span>
          {previewGender ? (
            <Button
              variant="ghost"
              size="rest-small"
              onClick={() => setPreviewGender(null)}
            >
              {t("summary.resetGender", { g: t(`summary.${resolvedUserGender}`) })}
            </Button>
          ) : (
            <Button
              variant="ghost"
              size="rest-small"
              onClick={() => setPreviewGender(otherGender)}
            >
              {t("summary.viewOther", { g: otherGender === "male" ? t("summary.male") : t("summary.female") })}
            </Button>
          )}
        </div>
      )}

      <div className="summary-exercises">
        {summary.perExercise.map((ex) => (
          <SummaryExerciseCard
            key={ex.exerciseId}
            ex={ex}
            meta={lookupExercise<SummaryExerciseMeta>(exerciseMeta, ex.exerciseId) || { name: ex.name }}
            prevMax={prevBests.get(ex.exerciseId)}
            inLbs={inLbs}
            unit={unit}
            lang={lang}
            specified={specified}
            displayGender={displayGender}
            formatSetTag={formatSetTag}
            showEffort={showEffortFor(ex.exerciseId, ex.sets)}
          />
        ))}
      </div>

      {mode !== "history" && (
        <div className="summary-actions">
          <Button onClick={onDone ?? undefined}>
            {t("summary.done")}
          </Button>
        </div>
      )}
    </section>
  )
}
