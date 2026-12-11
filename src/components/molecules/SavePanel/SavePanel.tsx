import { useTranslation } from "react-i18next"
import type { ChangeEvent } from "react"

import type { CreateListFromSaveResult, CreateListResult } from "../../../hooks/useWorkoutLists"

import { Button, GifFrame, TextInput } from "../../atoms/index"
import { RenameConfirm } from "./RenameConfirm"
import { useSavePanel } from "./useSavePanel"
import { ModalShell } from "../ModalShell/ModalShell"

import { exerciseName, mediaUrl } from "../../../lib/muscles"
import { normalizeLang } from "../../../utils/locale"

import type { Exercise } from "../../../types/exercise"
import type { WorkoutList, WorkoutListExercise } from "../../../types/workout"

// Styles
import "./SavePanel.css"

/** What the save-to-list sheet receives from the app shell. */
export type SavePanelProps = {
  exercise: Exercise
  workoutLists: WorkoutList[]
  onAddToList: (listId: string) => unknown
  onCreateList: (name: string) => Promise<CreateListFromSaveResult>
  onRenameList?: (id: string, name: string) => Promise<WorkoutList | CreateListResult | null>
  onClose: () => void
}

export const SavePanel = ({
  exercise,
  workoutLists,
  onAddToList,
  onCreateList,
  onRenameList,
  onClose,
}: SavePanelProps) => {
  const { t, i18n } = useTranslation()
  const lang = normalizeLang(i18n.language)
  const {
    showCreate,
    name,
    setName,
    added,
    pendingRename,
    highlightId,
    renaming,
    failed,
    resolving,
    busy,
    rowRefs,
    confirmYesRef,
    resetCreate,
    handleCreate,
    handleConfirmRename,
    handleDeclineRename,
    handleAdd,
    openCreate,
  } = useSavePanel({ onAddToList, onCreateList, onRenameList })

  const hasLists = workoutLists.length > 0
  const pendingRowExists =
    pendingRename && workoutLists.some((l: WorkoutList) => l.id === pendingRename.existing.id)

  return (
    <ModalShell
      dialogClassName="save-panel"
      title={(
        <>
          {mediaUrl(exercise.gif_url || exercise.image) ? (
            <GifFrame src={mediaUrl(exercise.gif_url || exercise.image)} alt={exerciseName(exercise, lang)} />
          ) : (
            <span className="save-panel-placeholder" aria-hidden="true">💪</span>
          )}
          <span>{t("save.title", { name: exerciseName(exercise, lang) })}</span>
        </>
      )}
      titleAs="div"
      titleClassName="save-panel-exercise"
      onClose={onClose}
      closeLabel={t("save.close")}
      footer={(close) => (
        <Button onClick={close}>
          {t("save.done")}
        </Button>
      )}
    >
          {!hasLists && !showCreate && (
            <div className="save-empty">
              <p>{t("save.empty")}</p>
              <Button onClick={openCreate}>
                {t("save.newList")}
              </Button>
            </div>
          )}

          {hasLists && (
            <div className="save-lists">
              <h3 className="save-section-title">{t("save.yourLists")}</h3>
              <ul className="save-list-rows">
                {workoutLists.map((list: WorkoutList) => (
                  <li
                    key={list.id}
                    ref={(el: HTMLLIElement | null) => {
                      if (el) rowRefs.current[list.id] = el
                      else delete rowRefs.current[list.id]
                    }}
                    className={highlightId === list.id ? "save-list-row is-highlight" : "save-list-row"}
                  >
                    <div className="save-list-row-main">
                      <div className="save-list-info">
                        <span className="save-list-name">{list.name}</span>
                        <span className="save-list-count">{t("save.exerciseCount", { count: list.exercises.length })}</span>
                      </div>
                      {added[list.id] || list.exercises.some((ex: WorkoutListExercise) => ex.id === exercise.id) ? (
                        <span className="added-badge">{t("save.added")}</span>
                      ) : (
                        <button type="button" className="add-button" onClick={() => handleAdd(list.id)}>
                          {t("save.add")}
                        </button>
                      )}
                    </div>
                    {pendingRename && pendingRename.existing.id === list.id && (
                      <RenameConfirm
                        inline
                        pendingRename={pendingRename}
                        busy={busy}
                        renaming={renaming}
                        resolving={resolving}
                        confirmRef={confirmYesRef}
                        onConfirm={handleConfirmRename}
                        onDecline={handleDeclineRename}
                        t={t}
                      />
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="save-create">
            {showCreate ? (
              <form className="create-list-form" onSubmit={handleCreate}>
                <TextInput
                  autoFocus
                  value={name}
                  onChange={(e: ChangeEvent<HTMLInputElement>) => setName(e.target.value)}
                  placeholder={t("save.listNamePh")}
                  aria-label={t("save.listNameAria")}
                />
                <Button
                  type="submit"
                  disabled={!name.trim() || busy}
                  failed={failed}
                  retryLabel={t("common.retryFailed")}
                >
                  {resolving ? t("save.adding") : t("save.createAdd")}
                </Button>
                <Button variant="ghost" onClick={resetCreate} disabled={busy}>
                  {t("save.cancel")}
                </Button>
              </form>
            ) : (
              <Button variant="secondary" onClick={openCreate}>
                {t("save.newListFull")}
              </Button>
            )}
            {pendingRename && !pendingRowExists && (
              <RenameConfirm
                pendingRename={pendingRename}
                busy={busy}
                renaming={renaming}
                resolving={resolving}
                confirmRef={confirmYesRef}
                onConfirm={handleConfirmRename}
                onDecline={handleDeclineRename}
                t={t}
              />
            )}
          </div>
    </ModalShell>
  )
}
