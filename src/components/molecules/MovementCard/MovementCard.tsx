// Libraries
import { useTranslation } from "react-i18next"

// Components
import { GifFrame } from "../../atoms/index"

// Utils
import { flyFrameToList } from "../../../lib/listFly"
import { markMorphSource } from "../../../lib/morph"
import { exerciseName, localizedEquipment, mediaUrl } from "../../../lib/muscles"
import { normalizeLang } from "../../../utils/locale"

// Types
import type { Exercise } from "../../../types/exercise"

// Styles
import "./MovementCard.css"

export type MovementCardProps = {
  exercise: Exercise
  onSelect: (exercise: Exercise) => void
  /** Present when the card can be added to a list. */
  onSave?: (exercise: Exercise) => void
  quickAddActive?: boolean
  isAdded?: boolean
  /** Explicit language; defaults to the active i18n language. */
  lang?: string
  /** Stagger index for the entry animation. */
  entryIndex?: number
}

export const MovementCard = ({ exercise, onSelect, onSave, quickAddActive, isAdded, lang, entryIndex }: MovementCardProps) => {
  const { t, i18n } = useTranslation()
  const l = lang ? normalizeLang(lang) : normalizeLang(i18n.language)
  const name = exerciseName(exercise, l)
  const gifSrc = mediaUrl(exercise.gif_url || exercise.image)
  const added = quickAddActive && isAdded
  return (
    <div
      className="movement-card"
      data-movement-id={exercise.id}
      style={entryIndex != null ? { "--entry-index": entryIndex } : undefined}
    >
      <button
        type="button"
        className="movement-card-open"
        onClick={(event) => {
          // Marks this card as the source of the detail-page morph before the
          // page swaps; a no-op where View Transitions are unavailable.
          markMorphSource(event.currentTarget.closest(".movement-card"))
          onSelect(exercise)
        }}
        aria-label={t("movement.openAria", { name })}
      >
        <span className="movement-card-media" aria-hidden="true">
          {gifSrc ? (
            <GifFrame src={gifSrc} alt={name} />
          ) : (
            <span className="movement-card-placeholder">💪</span>
          )}
        </span>
        <span className="movement-card-body">
          <span className="movement-card-name">{name}</span>
          <span className="movement-card-equipment">{localizedEquipment(exercise.equipment)}</span>
        </span>
      </button>
      {onSave && (
        <button
          type="button"
          className={`movement-card-add${added ? " is-added" : ""}`}
          onClick={(e) => {
            e.stopPropagation()
            // On an add, the card's frame flies to the list icon first; the
            // icon reacts when it lands (see lib/listFly).
            if (!added) {
              const card = e.currentTarget.closest(".movement-card")
              flyFrameToList(card?.querySelector<HTMLElement>(".movement-card-media") ?? null)
            }
            // Toggle: the same movement tapped again leaves the list.
            onSave(exercise)
          }}
          aria-pressed={added}
          aria-label={added ? t("movement.removeAria", { name }) : t("movement.saveAria", { name })}
          title={added ? t("movement.removeAria", { name }) : t("movement.saveAria", { name })}
        >
          {added ? t("movement.added") : t("movement.add")}
        </button>
      )}
    </div>
  )
}
