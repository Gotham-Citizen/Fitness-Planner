// Libraries
import { useTranslation } from "react-i18next"

// Hooks
import { useExercisePages } from "../../../hooks/index.js"

// Components
import { LoadMore } from "../../atoms/index.js"
import { MovementCard } from "../../molecules/index.js"

// Utils
import { localizedCategory, localizedTarget } from "../../../lib/muscles.js"

const PAGE_SIZE = 48

export const MovementList = ({ target, toolbar, categoryLabel, exercises, pageParams, onSelectExercise, onSaveExercise, quickAddListId, addedIds }) => {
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
  const list = pageParams
    ? items
    : exercises
      ? exercises.filter((ex) => ex.target === target.name)
      : target.exercises || []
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
          <h2 className="movement-list-title">{localizedTarget(target.name)}</h2>
          <p className="movement-list-subtitle">
            {localizedCategory(categoryLabel)} · {t("movement.movements", { n: total })}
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
          {list.map((ex, index) => (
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
