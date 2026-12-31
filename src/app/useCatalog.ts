// Hooks
import { type ExerciseCatalogArgs, useExerciseCatalog } from "../hooks/index"

/**
 * The exercise catalog, its filters and the movement detail selection. Split
 * from the workout data because every hook below it needs `goLogin`, which
 * needs the selection setters this hook owns.
 */
export const useCatalog = ({
  authenticated,
  language,
  showError,
  translate,
  openPlannerExercises,
}: ExerciseCatalogArgs): ReturnType<typeof useExerciseCatalog> => useExerciseCatalog({
  authenticated,
  language,
  showError,
  translate,
  openPlannerExercises,
})
