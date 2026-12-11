import { useTranslation } from "react-i18next"
import type { ReactNode } from "react"

import { Button } from "../../atoms/index"
import { MovementCard } from "../../molecules/index"

import type { Exercise } from "../../../types/exercise"

import "./SearchResults.css"

/** The catalog search result grid. */
export type SearchResultsProps = {
  query: string
  results: Exercise[]
  toolbar?: ReactNode
  onSelectExercise: (exercise: Exercise) => void
  onSaveExercise?: (exercise: Exercise) => void
  quickAddListId?: string | null
  addedIds?: Set<Exercise["id"]> | null
  onClear: () => void
  /** Where the search is scoped to, shown under the title. */
  scopeLabel?: string | null
}

export const SearchResults = ({
  query,
  results,
  toolbar,
  onSelectExercise,
  onSaveExercise,
  quickAddListId,
  addedIds,
  onClear,
  scopeLabel,
}: SearchResultsProps) => {
  const { t } = useTranslation()
  return (
    <section className="movement-list">
      <div className="movement-list-header movement-list-header-row">
        <div>
          <h2 className="movement-list-title">{t("movement.resultsFor", { q: query.trim() })}</h2>
          <p className="movement-list-subtitle">
            {t("movement.found", { count: results.length })}
            {scopeLabel ? <> · {t("movement.inScope", { scope: scopeLabel })}</> : null}
          </p>
        </div>
      </div>
      {toolbar}
      {results.length === 0 ? (
        <div className="workouts-empty">
          <p>{t("movement.noMatch", { q: query.trim() })}</p>
          <Button variant="ghost" onClick={onClear}>
            {t("movement.clearSearch")}
          </Button>
        </div>
      ) : (
        <div className="movement-grid">
          {results.map((ex: Exercise, index: number) => (
            <MovementCard
              key={ex.id}
              exercise={ex}
              entryIndex={index % 48}
              onSelect={onSelectExercise}
              onSave={onSaveExercise}
              quickAddActive={Boolean(quickAddListId)}
              isAdded={addedIds?.has(ex.id)}
            />
          ))}
        </div>
      )}
    </section>
  )
}