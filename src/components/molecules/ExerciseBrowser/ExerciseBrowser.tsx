import { useMemo } from "react"

import { useTranslation } from "react-i18next"

import { EquipmentImage } from "../../atoms"

import { CUSTOM_EQUIPMENT_KEY, groupExercisesByEquipment, localizedEquipment, titleCase } from "../../../lib/index"
import { normalizeLang } from "../../../utils/index"

import type { Exercise } from "../../../types/index"

import "./ExerciseBrowser.css"

// Equipment picker: one card per equipment type. Selecting a card hands
// the equipment scope to the main page (which lists its exercises) and
// the library drawer closes — no in-drawer drill-down anymore.
export type ExerciseBrowserProps = {
  exercises?: Exercise[] | null
  onSelectEquipment?: (equipment?: string | null) => void
}

export const ExerciseBrowser = ({ exercises, onSelectEquipment }: ExerciseBrowserProps) => {
  // Hooks
  const { t, i18n } = useTranslation()
  const lang = normalizeLang(i18n.language)

  // Canonical equipment first (most used → least), then custom, then other.
  const groups = useMemo(() => {
    const withLabels = groupExercisesByEquipment(exercises).map((g) => ({
      ...g,
      label: g.key === CUSTOM_EQUIPMENT_KEY
        ? t("library.customExercises")
        : titleCase(localizedEquipment(g.key)),
    }))
    withLabels.sort((a, b) => {
      if (a.key === "other") return 1
      if (b.key === "other") return -1
      if (a.key === CUSTOM_EQUIPMENT_KEY) return 1
      if (b.key === CUSTOM_EQUIPMENT_KEY) return -1
      const byCount = b.exercises.length - a.exercises.length
      if (byCount !== 0) return byCount
      return a.label.localeCompare(b.label, normalizeLang(lang))
    })
    return withLabels
  }, [exercises, lang, t])

  // Picker: one card per equipment type.
  return (
    <div className="equipment-browser">
      <ul className="equipment-grid">
        {groups.map((g) => (
          <li key={g.key}>
            <button
              type="button"
              className="equipment-card"
              onClick={() => onSelectEquipment?.(g.key)}
              aria-label={t("library.equipmentPickAria", { name: g.label, n: g.exercises.length })}
            >
              <EquipmentImage equipment={g.key} className="equipment-card-icon" />
              <span className="equipment-card-name">{g.label}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}