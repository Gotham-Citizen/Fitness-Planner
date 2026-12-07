import { useMemo } from "react"

import { useTranslation } from "react-i18next"
import type { ReactNode } from "react"

import { MovementCard } from "../../molecules/index"

import type { HierarchyCategory, HierarchyTarget } from "../../../lib/muscles"
import { localizedCategory, localizedTarget } from "../../../lib/muscles"

import type { Exercise } from "../../../types/exercise"

// Styles
import "./CategoryMovementList.css"

/** One muscle target group: its exercises, and how many there are. */
type MovementGroup = {
  name: string
  exercises: Exercise[]
  count: number
}

/** One body part's exercises, grouped by sub-muscle. */
export type CategoryMovementListProps = {
  category: HierarchyCategory
  toolbar?: ReactNode
  exercises?: Exercise[] | null
  onSelectExercise: (exercise: Exercise) => void
  onSaveExercise?: (exercise: Exercise) => void
  quickAddListId?: string | null
  addedIds?: Set<Exercise["id"]> | null
}

export const CategoryMovementList = ({
  category,
  toolbar,
  exercises,
  onSelectExercise,
  onSaveExercise,
  quickAddListId,
  addedIds,
}: CategoryMovementListProps) => {
  const { t } = useTranslation()
  const groupedExercises = useMemo(() => {
    if (!exercises) {
      return category.targets.map((tg: HierarchyTarget) => ({
        name: tg.name,
        exercises: tg.exercises || [],
        count: tg.count,
      }))
    }
    const filtered = exercises.filter((ex: Exercise) => ex.category === category.name)
    const groups = new Map<string, Exercise[]>()
    for (const ex of filtered) {
      const target = ex.target
      if (!target) continue
      const bucket = groups.get(target)
      if (bucket) bucket.push(ex)
      else groups.set(target, [ex])
    }
    const result: MovementGroup[] = []
    for (const tg of category.targets as HierarchyTarget[]) {
      result.push({
        name: tg.name,
        exercises: groups.get(tg.name) || [],
        count: groups.get(tg.name)?.length || 0,
      })
    }
    // Sub-muscle filtering empties the other groups — drop them.
    return result.filter((g: MovementGroup) => g.count > 0)
  }, [exercises, category])

  return (
    <section className="movement-list">
      <div className="movement-list-header">
        <div>
          <h2 className="movement-list-title">{localizedCategory(category.name)}</h2>
          <p className="movement-list-subtitle">
            {t("movement.movements", {
              n: groupedExercises.reduce((sum: number, g: MovementGroup) => sum + g.count, 0),
            })}
            {" · "}
            {t("movement.muscle", {
              count: groupedExercises.filter((g: MovementGroup) => g.count > 0).length,
            })}
          </p>
        </div>
      </div>
      {toolbar}
      {groupedExercises.map((tg: MovementGroup) => (
        <div key={tg.name} className="movement-group">
          <h3 className="movement-group-title">
            {localizedTarget(tg.name)} · {t("movement.movements", { n: tg.count })}
          </h3>
          <div className="movement-grid">
            {tg.exercises.map((ex: Exercise, index: number) => (
              <MovementCard key={ex.id} exercise={ex} entryIndex={index % 48} onSelect={onSelectExercise} onSave={onSaveExercise} quickAddActive={Boolean(quickAddListId)} isAdded={addedIds?.has(ex.id)} />
            ))}
          </div>
        </div>
      ))}
    </section>
  )
}
