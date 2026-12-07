// Workout calorie estimate plus a 14-rung food comparison ladder.
// Kept separate from summary.js so the calorie page can reuse the visual
// hierarchy of the volume fun fact without coupling the two calculators.
//
// The estimate itself lives in shared/calories.js because the monthly report
// uses the same model; this module only owns the comparison ladder.

export { kcalForSession } from "../../shared/calories.js"

// Ascending typical kcal per item. The count mirrors COMPARISONS_KG in
// summary.js (14 rungs); labels are supplied by i18n at render time.
export const CALORIE_COMPARISONS = [
  { amount: 95, slug: "apple", label: "an apple (95 kcal)" },
  { amount: 105, slug: "banana", label: "a banana (105 kcal)" },
  { amount: 140, slug: "soda", label: "a soda (140 kcal)" },
  { amount: 200, slug: "rice", label: "a bowl of rice (200 kcal)" },
  { amount: 250, slug: "hamburger", label: "a hamburger (250 kcal)" },
  { amount: 300, slug: "pizza-slice", label: "a slice of pizza (300 kcal)" },
  { amount: 350, slug: "croissant", label: "a croissant (350 kcal)" },
  { amount: 400, slug: "blueberry-muffin", label: "a blueberry muffin (400 kcal)" },
  { amount: 450, slug: "burrito", label: "a breakfast burrito (450 kcal)" },
  { amount: 500, slug: "fries", label: "an order of large fries (500 kcal)" },
  { amount: 550, slug: "milkshake", label: "a chocolate milkshake (550 kcal)" },
  { amount: 700, slug: "beef-lasagna", label: "a serving of beef lasagna (700 kcal)" },
  { amount: 900, slug: "steak-dinner", label: "a steak dinner (900 kcal)" },
  { amount: 1200, slug: "nachos", label: "a large plate of nachos (1,200 kcal)" },
]

/** Highest food rung reached by `kcal`, with a repeat multiplier. */
export type CalorieComparison = (typeof CALORIE_COMPARISONS)[number]

/**
 * @param kcal the estimate to describe
 * @param labelList the translated ladder; used only when it is an array
 */
export const calorieComparisonFor = (kcal: number, labelList: unknown = null) => {
  if (!Number.isFinite(kcal) || kcal <= 0) return null

  let ladder: CalorieComparison[] = CALORIE_COMPARISONS
  if (Array.isArray(labelList)) {
    const labels = labelList as string[]
    if (labels.length === CALORIE_COMPARISONS.length) {
      ladder = CALORIE_COMPARISONS.map((entry, index) => ({ ...entry, label: labels[index] }))
    } else {
      console.error(
        `calorieComparisonFor: label list length ${labels.length} !== ladder length ${CALORIE_COMPARISONS.length}; falling back to built-in labels`,
      )
    }
  }

  let best: CalorieComparison | null = null
  for (const entry of ladder) {
    if (kcal >= entry.amount) best = entry
    else break
  }
  if (!best) return { ...ladder[0], times: 0 }
  return { ...best, times: Math.max(1, Math.floor(kcal / best.amount)) }
}
