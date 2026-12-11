// Libraries
import { useTranslation } from "react-i18next"

// Components
import { Button } from "../../atoms/index"
import { MovementDetailCard, RirPickerSheet, SessionProgressBar } from "../../molecules/index"
import { SessionExerciseSets } from "./SessionExerciseSets"
import { SessionNav } from "./SessionNav"
import type { SessionViewProps } from "./sessionTypes"
import { useWorkoutSession } from "./useWorkoutSession"

// Utils
import { rirOf } from "../../../lib/effort"

import type { EffortScaleMode } from "../../../types/workout"

// Styles
import "./WorkoutSessionView.css"

/**
 * Active workout session, one movement at a time.
 *
 * The whole session is driven by `currentIndex`: everything above the set table
 * (title, prescription, GIF, instructions) comes from the single movement that
 * index points at, and the progress bar above it doubles as nav — Previous /
 * Next move by one, and each segment jumps straight to that movement. Movement
 * is always manual: there is no auto-advance, so a rest timer running on one
 * movement never yanks you to the next one before you are done with it.
 *
 * The editing state lives in `useWorkoutSession`; this file is the presentation.
 */
export const WorkoutSessionView = ({
  list,
  session,
  effortScale,
  timerSound,
  timerVibrate,
  timerFlash,
  defaultWeightUnit = "kg",
  onLogSet,
  onUpdateSet,
  onDeleteSet,
  onFinish,
  onBack,
  invalidSetIds,
}: SessionViewProps) => {
  const { t } = useTranslation()
  const {
    userScale,
    restOwner,
    invalidIds,
    exercises,
    lastIndex,
    activeIndex,
    current,
    exSets,
    timerOwnerId,
    openEx,
    restingEx,
    weightDrafts,
    repDrafts,
    setRirSheetSetId,
    rirSheetSet,
    navigateTo,
    handleAddSet,
    handleDuplicateSet,
    handleFinishSet,
    handleNext,
    handleDeleteSet,
    handleSetChange,
    commitWeight,
    commitReps,
    draftWeight,
    flushRepDrafts,
    handleToggleUnit,
    handleRestFinish,
    handleRestStart,
    registerTimerApi,
  } = useWorkoutSession({ list, session, effortScale, defaultWeightUnit, onLogSet, onUpdateSet, onDeleteSet, invalidSetIds })

  // An empty workout can reach the session (every exercise deleted after start),
  // in which case there is nothing to present and finishing is the only action.
  if (!current) {
    return (
      <section className="session-view">
        <div className="session-header">
          <Button onClick={onBack}>{t("common.back")}</Button>
          <h2 className="session-title">{t("session.activeTitle", { name: list.name })}</h2>
        </div>
        <p className="workout-list-empty">{t("editWorkout.empty")}</p>
        <div className="session-footer">
          <Button onClick={() => onFinish(session.id, flushRepDrafts())}>
            <span className="finish-full-label">{t("session.finish")}</span>
            <span className="finish-short-label">{t("session.finishShort")}</span>
          </Button>
        </div>
      </section>
    )
  }

  return (
    <section className="session-view">
      <div className="session-header">
        <Button onClick={onBack}>{t("common.back")}</Button>
        <h2 className="session-title">{t("session.activeTitle", { name: list.name })}</h2>
      </div>

      <SessionProgressBar
        current={activeIndex}
        total={exercises.length}
        onSelect={navigateTo}
      />

      <MovementDetailCard exercise={current}>
        <SessionExerciseSets
          exercise={current}
          timerExerciseId={timerOwnerId}
          timerSecs={restOwner?.secs ?? current.restSecs}
          timerEnabled={restOwner?.enabled ?? current.restEnabled}
          sets={exSets}
          userScale={userScale}
          timerSound={timerSound}
          timerVibrate={timerVibrate}
          timerFlash={timerFlash}
          invalidIds={invalidIds}
          weightDrafts={weightDrafts}
          repDrafts={repDrafts}
          resting={Boolean(restingEx[current.id])}
          open={Boolean(openEx[current.id])}
          onAddSet={() => handleAddSet(String(current.id))}
          onDuplicateSet={() => handleDuplicateSet(String(current.id))}
          onFinishSet={() => handleFinishSet(current.id)}
          onDeleteSet={handleDeleteSet}
          onSetChange={handleSetChange}
          onToggleUnit={handleToggleUnit}
          onCommitWeight={commitWeight}
          onWeightDraft={draftWeight}
          onCommitReps={commitReps}
          onOpenRir={setRirSheetSetId}
          onRestFinish={handleRestFinish}
          onRestStart={handleRestStart}
          onRestApi={registerTimerApi}
        />
      </MovementDetailCard>

      <SessionNav
        activeIndex={activeIndex}
        lastIndex={lastIndex}
        total={exercises.length}
        onPrevious={() => navigateTo(activeIndex - 1)}
        onNext={handleNext}
        onFinish={() => onFinish(session.id, flushRepDrafts())}
      />

      {rirSheetSet && (
        <RirPickerSheet
          key={rirSheetSet.id}
          value={rirOf(rirSheetSet)}
          scale={userScale}
          lockScale
          onSelect={(v: number | null, pickedScale?: EffortScaleMode | null) =>
            handleSetChange(rirSheetSet.id, "rir", v, pickedScale ?? userScale)}
          onClose={() => setRirSheetSetId(null)}
        />
      )}
    </section>
  )
}
