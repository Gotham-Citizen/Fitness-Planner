// React
import { useState } from "react"

// Libraries
import { useTranslation } from "react-i18next"
// Types
import type { ReactNode } from "react"

// Hooks
import { useExercisePages } from "../../../hooks/index"
import type { ExercisePagesArgs } from "../../../hooks/useExercisePages"

// Components
import { LoadMore } from "../../atoms/index"
import { MovementCard } from "../../molecules/index"

import type { Exercise } from "../../../types/exercise"

// Styles
import "./AllExercisesView.css"

// Infinite-scroll page size. Entry animation restarts at the start of each
// 48-card batch, so the last card waits at most 2.35s (48 × 50ms).
const PAGE_SIZE = 48
const MAX_RESTORE = 480
const VISIBLE_KEY = "all-exercises-visible"

// Restore how far the list had been scrolled before opening a movement, but
// round down to a whole batch so the next batch's stagger starts at 0.
const loadVisible = () => {
  try {
    const saved = Number(sessionStorage.getItem(VISIBLE_KEY))
    if (!Number.isFinite(saved) || saved < PAGE_SIZE) return PAGE_SIZE
    return Math.min(MAX_RESTORE, Math.max(PAGE_SIZE, Math.floor(saved / PAGE_SIZE) * PAGE_SIZE))
  } catch {
    return PAGE_SIZE
  }
}

export type AllExercisesViewProps = {
  /** Full catalog, used for the count while the first page is in flight. */
  exercises?: Exercise[] | null
  /** Present when the list pages through the endpoint instead of a pool. */
  pageParams?: ExercisePagesArgs
  toolbar?: ReactNode
  onSelectExercise: (exercise: Exercise) => void
  onSaveExercise: (exercise: Exercise) => void
  quickAddListId?: string | null
  addedIds?: Set<Exercise["id"]> | null
}

export const AllExercisesView = ({
  exercises,
  pageParams,
  toolbar,
  onSelectExercise,
  onSaveExercise,
  quickAddListId,
  addedIds,
}: AllExercisesViewProps) => {
  const { t } = useTranslation()
  const [initialLimit] = useState(loadVisible)
  const {
    items,
    total: pageTotal,
    loading,
    loadingMore,
    error,
    sentinelRef,
    retry,
  } = useExercisePages({
    enabled: Boolean(pageParams),
    ...pageParams,
    pageSize: PAGE_SIZE,
    initialLimit,
    storageKey: VISIBLE_KEY,
  })

  const list = pageParams ? items : exercises || []
  // While the first page is in flight, keep showing the already-loaded
  // catalog count instead of flashing "0 exercises".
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
          <h2 className="movement-list-title">{t("movement.planTitle")}</h2>
          <p className="movement-list-subtitle">
            {t("movement.browseLead")}{" "}
            <strong>{t("movement.browseCount", { n: total.toLocaleString() })}</strong>{" "}
            {t("movement.browseRest")}
          </p>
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
