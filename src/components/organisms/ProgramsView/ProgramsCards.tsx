// Libraries
import { useTranslation } from "react-i18next"

// Components
import { StaggeredEntry } from "../../atoms/index"
import { PresetCard } from "../../molecules/index"

import type { ResolvedPreset } from "../../../lib/presets"

import type { Exercise } from "../../../types/exercise"

/** A programme card: every producer resolves presets to this catalogue first. */
export type ProgramPreset = ResolvedPreset

/** What the card rows need; the shell owns the add/expand behaviour. */
export type ProgramsCardsProps = {
  addingId: string | null
  isPresetAdded: (preset: ProgramPreset) => boolean
  onAdd?: (preset: ProgramPreset) => Promise<unknown> | void
  onOpenExercise?: (exercise: Exercise) => void
}

const cardProps = (
  preset: ProgramPreset,
  addingId: string | null,
  isPresetAdded: (preset: ProgramPreset) => boolean,
  onAdd: ProgramsCardsProps["onAdd"],
  onOpenExercise: ProgramsCardsProps["onOpenExercise"],
) => ({
  preset,
  adding: addingId === preset.id,
  isAdded: isPresetAdded(preset),
  onAdd,
  onOpenExercise,
})

// Horizontal row of programme cards for the active tab.
export type ProgramsCardListProps = ProgramsCardsProps & { list: ProgramPreset[] }

export const ProgramsCardList = ({
  list,
  addingId,
  isPresetAdded,
  onAdd,
  onOpenExercise,
}: ProgramsCardListProps) => (
  <div className="programs-row">
    {list.map((preset: ProgramPreset, i: number) => (
      <StaggeredEntry as="div" key={preset.id} index={Math.min(i, 6)} className="programs-card-entry">
        <PresetCard {...cardProps(preset, addingId, isPresetAdded, onAdd, onOpenExercise)} />
      </StaggeredEntry>
    ))}
  </div>
)

// Full search results for the typed query.
export type ProgramsResultsProps = ProgramsCardsProps & { results: ProgramPreset[]; query: string }

export const ProgramsResults = ({
  results,
  query,
  addingId,
  isPresetAdded,
  onAdd,
  onOpenExercise,
}: ProgramsResultsProps) => {
  const { t } = useTranslation()

  return (
    <section className="programs-results">
      <h3 className="programs-results-title">
        {t("presets.resultsCount", { count: results.length })}
      </h3>
      {results.length === 0 ? (
        <p className="programs-empty">{t("presets.searchEmpty", { query })}</p>
      ) : (
        <div className="programs-results-grid">
          {results.map((preset: ProgramPreset) => (
            <PresetCard
              key={preset.id}
              {...cardProps(preset, addingId, isPresetAdded, onAdd, onOpenExercise)}
            />
          ))}
        </div>
      )}
    </section>
  )
}
