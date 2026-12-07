// Libraries
import { useTranslation } from "react-i18next"

// Components
import { JellyRadio } from "../../components/atoms/index"

type PlannerToolbarProps = {
  hasExercises: boolean
  scopeActive: boolean
  onClearScope: () => void
  sortAlpha: boolean
  onToggleSortAlpha: () => void
  difficultyFilter: number | null
  difficultyLabel: (level: number) => string
  onToggleDifficulty: () => void
  chipScope: boolean
  targetItems: { value: string; label: string }[]
  targetFilter: string | null
  onSelectTargetFilter: (target: string | null) => void
}

// Clear-scope, sort toggles and the sub-muscle chips.
export const PlannerToolbar = ({
  hasExercises,
  scopeActive,
  onClearScope,
  sortAlpha,
  onToggleSortAlpha,
  difficultyFilter,
  difficultyLabel,
  onToggleDifficulty,
  chipScope,
  targetItems,
  targetFilter,
  onSelectTargetFilter,
}: PlannerToolbarProps) => {
  const { t } = useTranslation()

  if (!hasExercises) return null

  return (
    <div className="sort-toggles list-toolbar">
      {scopeActive && (
        <button type="button" className="clear-scope-toggle" onClick={onClearScope}>
          ✕ {t("movement.clearScope")}
        </button>
      )}
      <button
        className="sort-alpha-toggle"
        onClick={onToggleSortAlpha}
        aria-pressed={sortAlpha}
        title={sortAlpha ? t("library.sortAlphaOff") : t("library.sortAlphaOn")}
      >
        {sortAlpha ? t("library.sortAlphaOff") : t("library.sortAlphaOn")}
      </button>
      <button
        type="button"
        className={`sort-difficulty-toggle${difficultyFilter != null ? " is-active" : ""}`}
        onClick={onToggleDifficulty}
        aria-pressed={difficultyFilter != null}
        aria-haspopup={difficultyFilter != null ? undefined : "dialog"}
        title={
          difficultyFilter != null
            ? t("library.clearDifficultyFilter")
            : t("library.filterDifficulty")
        }
      >
        {difficultyFilter != null
          ? difficultyLabel(difficultyFilter)
          : t("library.filterDifficulty")}
      </button>
      {chipScope && targetItems.length > 0 && (
        <JellyRadio
          ariaLabel={t("library.filterTarget", { defaultValue: "Muscle group" })}
          items={targetItems}
          value={targetFilter}
          onChange={(next: unknown) => onSelectTargetFilter(typeof next === "string" ? next : null)}
          allowDeselect
          size="lg"
        />
      )}
    </div>
  )
}
