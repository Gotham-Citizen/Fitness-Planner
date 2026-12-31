import { useId, useState } from "react"

import { useTranslation } from "react-i18next"

import { Button } from "../../atoms"

import { exerciseName } from "../../../lib/index"
import type { ResolvedPreset } from "../../../lib/presets"
import { equipmentName, goalName, levelName, presetDesc, presetName } from "../../../lib/presets/index"
import { normalizeLang } from "../../../utils/index"

// Types
import type { Exercise } from "../../../types/index"

import "./PresetCard.css"

/** What one preset card draws: a preset already resolved to the catalogue. */
export type PresetCardProps = {
  preset: ResolvedPreset
  onAdd?: (preset: ResolvedPreset) => Promise<unknown> | void
  onOpenExercise?: (exercise: Exercise) => void
  adding?: boolean
  isAdded?: boolean
}

// One preset in the browser. The card carries the summary; the Peek Tray is a
// separate lighter surface attached just below it. Closed, the tray is one
// line of small text; opening slides the exercise list down inside the tray
// while the card itself stays where it is.
export const PresetCard = ({
  preset,
  onAdd,
  onOpenExercise,
  adding = false,
  isAdded = false,
}: PresetCardProps) => {
  const { t, i18n } = useTranslation()
  const lang = normalizeLang(i18n.language)
  const [expanded, setExpanded] = useState(false)
  const [justAdded, setJustAdded] = useState(false)
  const detailId = useId()
  const added = isAdded || justAdded
  const presetTitle = presetName(preset, lang)
  const addedLabel = t("presets.removeAria", { name: presetTitle })

  const handleAdd = async () => {
    const wasAdded = added
    const ok = await onAdd?.(preset)
    if (ok) setJustAdded(!wasAdded)
  }

  const restLabel = (secs: number) => {
    if (secs >= 60) {
      const minutes = Math.floor(secs / 60)
      const rest = secs % 60
      return t("presets.restMixed", { minutes, seconds: rest })
    }
    return t("presets.restSecs", { count: secs })
  }

  return (
    <div className={`preset-card-shell${expanded ? " is-open" : ""}`}>
      <article className="preset-card">
        <div className="preset-card-badges">
          <span className="preset-badge">{equipmentName(preset.equipment, lang)}</span>
          <span className="preset-badge-sep" aria-hidden="true">·</span>
          <span className="preset-badge">{levelName(preset.level, lang)}</span>
        </div>

        <h3 className="preset-card-name">{presetTitle}</h3>
        <p className="preset-card-desc">{presetDesc(preset, lang)}</p>

        {/* Every focus label is shown; the row wraps instead of collapsing the
            overflow into a "+n" chip. */}
        <div className="preset-card-focus">
          {preset.focusLabels.map((label) => (
            <span key={label} className="preset-focus-chip">{label}</span>
          ))}
        </div>

        {/* Footer row: goal tag on the left, filled add button on the right. */}
        <div className="preset-card-foot">
          <span className="preset-badge preset-badge-goal">
            <span aria-hidden="true">{preset.goalIcon}</span> {goalName(preset.goal, lang)}
          </span>
          <Button
            className={`preset-card-add${added ? " is-added" : ""}`}
            loading={adding}
            disabled={preset.availableCount === 0}
            aria-label={added ? addedLabel : undefined}
            title={added ? addedLabel : undefined}
            onClick={handleAdd}
          >
            {added ? t("presets.added") : t("presets.addAsList")}
          </Button>
        </div>
      </article>

      {/* Tray: a darker surface that peeks 46px out from under the card. It has
          its own shadow and only its own height animates, never the card. */}
      <div className="preset-peek">
        <button
          type="button"
          className="preset-peek-toggle"
          onClick={() => setExpanded((prev) => !prev)}
          aria-expanded={expanded}
          aria-controls={detailId}
        >
          <span className="preset-peek-summary">
            {t("presets.viewExercises", { count: preset.totalCount })} • {t("presets.durationMinutes", { count: preset.durationMin })}
          </span>
          <span className="preset-peek-chevron" aria-hidden="true">
            <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="m3.5 6 4.5 4.5L12.5 6" />
            </svg>
          </span>
        </button>

        <div className="preset-peek-slot" id={detailId} inert={!expanded}>
          <div className="preset-peek-detail">
              <ul className="preset-slot-list">
                {preset.slots.map((slot, index) => {
                  // Held in a local so the click handler sees the narrowed catalogue row.
                  const exercise = slot.exercise
                  const name = exercise ? exerciseName(exercise, lang) : slot.exerciseName
                  return (
                    <li key={`${exercise}-${index}`} className={`preset-slot${exercise ? "" : " is-missing"}`}>
                      <span className="preset-slot-index" aria-hidden="true">{index + 1}</span>
                      {exercise ? (
                        <button
                          type="button"
                          className="preset-slot-name"
                          onClick={() => onOpenExercise?.(exercise)}
                        >
                          {name}
                        </button>
                      ) : (
                        <span className="preset-slot-name">{name}</span>
                      )}
                      <span className="preset-slot-rx">
                        {t("presets.setsReps", { sets: slot.sets, reps: slot.reps })}
                        {typeof slot.restSecs === "number" && (
                          <span className="preset-slot-rest">· {restLabel(slot.restSecs)}</span>
                        )}
                      </span>
                    </li>
                  )
                })}
              </ul>
              {preset.availableCount < preset.totalCount && (
                <p className="preset-card-note">{t("presets.someUnavailable", {
                  found: preset.availableCount,
                  total: preset.totalCount,
                })}</p>
              )}
            </div>
        </div>
      </div>
    </div>
  )
}
