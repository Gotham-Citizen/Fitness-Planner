import { useState } from "react"

import { useTranslation } from "react-i18next"
import type { ChangeEvent, KeyboardEvent } from "react"

import type { CreateConflict, CreateListResult } from "../../../hooks/useWorkoutLists"

import { BurstButton, Button, GifFrame, TextInput } from "../../atoms/index"

import { exerciseName, mediaUrl } from "../../../lib/muscles"
import { normalizeLang } from "../../../utils/locale"

import type { Exercise } from "../../../types/exercise"
import type { WorkoutList, WorkoutListExercise } from "../../../types/workout"

import "./WorkoutListsView.css"


/** A create attempt that matched an existing list's name. */
type PendingRename = {
  existing: { id: string | number; name?: string | null }
  proposed: string
}

/** A list row as the workouts page reads it. */
export type ViewWorkoutList = WorkoutList

/** What the My Workouts view receives. */
export type WorkoutListsViewProps = {
  workoutLists: WorkoutList[]
  onOpenExercise: (exercise: Exercise) => void
  /** May resolve with a legacy id string or a status object. */
  onCreateList: (name: string) => Promise<CreateListResult | string | null>
  onRenameList?: (id: string, name: string) => Promise<WorkoutList | CreateConflict | null | undefined>
  onEditWorkout: (list: WorkoutList) => void
  onAddExercises?: (list: { id: string; name?: string | null }) => void
  onStartSession: (list: WorkoutList) => void
  onHistory: (list: WorkoutList) => void
  startingSession: boolean
  showGoalsPrompt: boolean
  onOpenQuestionnaire: () => void
  onOpenPresets?: () => void
}

export const WorkoutListsView = ({
  workoutLists,
  onOpenExercise,
  onCreateList,
  onRenameList,
  onEditWorkout,
  onAddExercises,
  onStartSession,
  onHistory,
  startingSession,
  showGoalsPrompt,
  onOpenQuestionnaire,
  onOpenPresets,
}: WorkoutListsViewProps) => {
  const { t, i18n } = useTranslation()
  const lang = normalizeLang(i18n.language)
  const [showCreate, setShowCreate] = useState(false)
  const [name, setName] = useState("")
  const [pendingRename, setPendingRename] = useState<PendingRename | null>(null)
  const [renaming, setRenaming] = useState(false)
  const [creating, setCreating] = useState(false)

  const resetCreate = () => {
    setName("")
    setShowCreate(false)
    setPendingRename(null)
    setCreating(false)
  }

  const finishCreate = (list: { id: string; name?: string | null } | null | undefined) => {
    resetCreate()
    if (list?.id) onAddExercises?.(list)
  }

  const handleCreate = async (e: { preventDefault: () => void }) => {
    e.preventDefault()
    if (creating) return
    const trimmed = name.trim()
    if (!trimmed) return
    setCreating(true)
    try {
      // Backwards compatibility: onCreateList may return a legacy id string.
      const result = await onCreateList(trimmed)
      if (typeof result === "string") {
        finishCreate({ id: result, name: trimmed })
        return
      }
      if (!result) {
        resetCreate()
        return
      }
      if (result.status === "conflict") {
        setPendingRename({ existing: result.existing, proposed: result.proposed })
        return
      }
      if (result.status === "created") {
        finishCreate(result.list)
        return
      }
      // duplicate / error / empty / auth: App already toasted; keep the form open.
    } finally {
      setCreating(false)
    }
  }

  const handleNameKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    // Enter confirms an IME candidate first; only submit once composition ends.
    if (e.key !== "Enter" || e.nativeEvent?.isComposing || e.nativeEvent?.keyCode === 229) return
    e.preventDefault()
    handleCreate(e)
  }

  const handleConfirmRename = async () => {
    if (!pendingRename || !onRenameList) return
    try {
      setRenaming(true)
      const updated = await onRenameList(String(pendingRename.existing.id), pendingRename.proposed)
      if (updated) resetCreate()
      else setPendingRename(null)
    } finally {
      setRenaming(false)
    }
  }

  const handleCancelRename = () => {
    setPendingRename(null)
  }

  return (
    <section className="workouts-view">
      <h2 className="workouts-title">{t("lists.title")}</h2>

      {showGoalsPrompt && (
        <div className="goals-prompt">
          <div>
            <strong>{t("lists.goalsPromptTitle")}</strong>
            <p>{t("lists.goalsPromptBody")}</p>
          </div>
          <Button onClick={onOpenQuestionnaire}>{t("lists.goalsPromptCta")}</Button>
        </div>
      )}

      <div className="workouts-create">
        {showCreate ? (
          <>
            <form className="create-list-form" onSubmit={handleCreate}>
              <TextInput
                autoFocus
                value={name}
                onChange={(e: ChangeEvent<HTMLInputElement>) => setName(e.target.value)}
                onKeyDown={handleNameKeyDown}
                placeholder={t("lists.listNamePh")}
                aria-label={t("lists.listNameAria")}
              />
              <Button type="submit" disabled={!name.trim() || creating}>
                {t("lists.create")}
              </Button>
              <Button variant="ghost" onClick={resetCreate} disabled={creating}>
                {t("lists.cancel")}
              </Button>
            </form>
            {pendingRename && (
              <div className="rename-confirm" role="alert">
                <p>
                  {t("lists.wantRename", { from: pendingRename.existing.name, to: pendingRename.proposed })}
                </p>
                <div className="rename-confirm-actions">
                  <Button
                    onClick={handleConfirmRename}
                    disabled={renaming}
                  >
                    {renaming ? t("lists.renaming") : t("lists.yesRename")}
                  </Button>
                  <Button
                    variant="ghost"
                    onClick={handleCancelRename}
                    disabled={renaming}
                  >
                    {t("lists.keepName", { name: pendingRename.existing.name })}
                  </Button>
                </div>
              </div>
            )}
          </>
        ) : (
          <div className="workouts-create-actions">
            <Button variant="secondary" onClick={() => setShowCreate(true)}>
              {t("lists.newList")}
            </Button>
          </div>
        )}
      </div>

      {workoutLists.length === 0 ? (
        <div className="workouts-empty">
          <p>{t("lists.empty")}</p>
        </div>
      ) : (
        <div className="workout-lists">
          {workoutLists.map((list: WorkoutList) => (
            <div key={list.id} className="workout-list-card">
              <div className="workout-list-header">
                <div className="workout-list-title">
                  <h3 className="workout-list-name">{list.name}</h3>
                  <span className="workout-list-count">{t("lists.exerciseCount", { count: list.exercises.length })}</span>
                </div>
                <div className="workout-list-actions">
                  <Button
                    variant="ghost"
                    onClick={() => onEditWorkout(list)}
                    aria-label={t("lists.editAria", { name: list.name })}
                  >
                    <span className="wl-full">{t("lists.editWorkout")}</span><span className="wl-short" aria-hidden="true">{t("lists.editShort")}</span>
                  </Button>
                  {list.exercises.length > 0 && (
                    <>
                      <BurstButton
                        burstDelay={750}
                        disabled={startingSession}
                        onClick={() => onStartSession(list)}
                      >
                        {startingSession
                          ? t("lists.starting")
                          : (<><span className="wl-full">{t("lists.start")}</span><span className="wl-short" aria-hidden="true">{t("lists.startShort")}</span></>)}
                      </BurstButton>
                      <Button
                        variant="ghost"
                        onClick={() => onHistory(list)}
                        aria-label={t("lists.sessionsAria", { name: list.name })}
                      >
                        <span className="wl-full">{t("lists.sessions")}</span><span className="wl-short" aria-hidden="true">{t("lists.sessionsShort")}</span>
                      </Button>
                    </>
                  )}
                </div>
              </div>
              {list.exercises.length === 0 ? (
                <p className="workout-list-empty">{t("lists.noExercises")}</p>
              ) : (
                <ul className="workout-exercise-list">
                  {list.exercises.map((ex: WorkoutListExercise) => (
                    <li key={ex.id} className="workout-exercise-row">
                      <button type="button" className="workout-exercise-main" onClick={() => onOpenExercise(ex)}>
                        {mediaUrl(ex.image) ? (
                          <img src={mediaUrl(ex.image)} alt="" loading="lazy" />
                        ) : mediaUrl(ex.gif_url) ? (
                          // No static image: show one frame of the movement's GIF.
                          <span className="workout-exercise-placeholder" aria-hidden="true">
                            <GifFrame src={mediaUrl(ex.gif_url)} />
                          </span>
                        ) : (
                          <span className="workout-exercise-placeholder" aria-hidden="true">💪</span>
                        )}
                        <span className="workout-exercise-name">{exerciseName(ex, lang)}</span>
                      </button>
                      {(ex.prescribedSets != null || ex.prescribedReps) && (
                        <span className="workout-exercise-rx">
                          {t("presets.setsReps", {
                            sets: ex.prescribedSets ?? "–",
                            reps: ex.prescribedReps ?? "",
                          })}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>
      )}

      {onOpenPresets && (
        <div className="workouts-browse">
          <Button variant="ghost" onClick={onOpenPresets}>
            {t("lists.browsePresets")}
          </Button>
        </div>
      )}
    </section>
  )
}
