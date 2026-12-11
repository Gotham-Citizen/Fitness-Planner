// Libraries
import { useTranslation } from "react-i18next"
import type { ReactNode } from "react"

// Hooks
import { useExercisePages } from "../../../hooks/index"
import type { ExercisePagesArgs } from "../../../hooks/useExercisePages"

// Components
import { LoadMore } from "../../atoms/index"
import { MovementCard } from "../../molecules/index"

// Utils
import { localizedEquipment, titleCase } from "../../../lib/muscles"

import type { Exercise } from "../../../types/exercise"

const PAGE_SIZE = 48

/**
 * Main-page view for one equipment scope (e.g. "Barbell"): header with the
 * localized equipment name + movement count, then the movement card grid.
 * Mirrors MovementList / CategoryMovementList.
 */
/** One equipment's exercises, paged or filtered from the in-memory pool. */
export type EquipmentMovementListProps = {
  equipment: string
  toolbar?: ReactNode
  exercises?: Exercise[] | null
  /** Present when the list is server-paged instead of filtered locally. */
  pageParams?: ExercisePagesArgs | null
  onSelectExercise: (exercise: Exercise) => void
  onSaveExercise?: (exercise: Exercise) => void
  quickAddListId?: string | null
  addedIds?: Set<Exercise["id"]> | null
}

export const EquipmentMovementList = ({
  equipment,
  toolbar,
  exercises,
  pageParams,
  onSelectExercise,
  onSaveExercise,
  quickAddListId,
  addedIds,
}: EquipmentMovementListProps) => {
  const { t } = useTranslation()
  const {
    items,
    total: pageTotal,
    loading,
    loadingMore,
    error,
    sentinelRef,
    retry,
  } = useExercisePages({ enabled: Boolean(pageParams), ...pageParams, pageSize: PAGE_SIZE })
  const list = pageParams ? items : exercises || []
  const total = pageParams
    ? loading && pageTotal === 0
      ? exercises?.length ?? 0
      : pageTotal
    : list.length
  const initialLoading = Boolean(pageParams) && loading && list.length === 0

  return (
    <section className="movement-list">
      <div className="movement-list-header">
        <div>
          <h2 className="movement-list-title">{titleCase(localizedEquipment(equipment))}</h2>
          <p className="movement-list-subtitle">{t("movement.movements", { n: total })}</p>
        </div>
      </div>
      {toolbar}
      {initialLoading ? (
        <div className="loading">
          <span className="spinner" aria-hidden="true"></span> {t("common.loadingExercises")}
        </div>
      ) : (
        <div className="movement-grid">
          {list.map((ex: Exercise, index: number) => (
            <MovementCard
              key={ex.id}
              exercise={ex}
              entryIndex={index % PAGE_SIZE}
              onSelect={onSelectExercise}
              onSave={onSaveExercise}
              quickAddActive={Boolean(quickAddListId)}
              isAdded={addedIds?.has(ex.id)}
            />
          ))}
        </div>
      )}
      {pageParams ? (
        <div ref={sentinelRef}>
          <LoadMore
            loading={loadingMore}
            error={error}
            onRetry={retry}
            loadingLabel={t("movement.loadingMore")}
            retryLabel={t("movement.retryLoad")}
          />
        </div>
      ) : null}
    </section>
  )
}
