// Workout calorie estimate plus a 14-rung food comparison ladder.
// Kept separate from summary.js so the calorie page can reuse the visual
// hierarchy of the volume fun fact without coupling the two calculators.

const DENSITY_TO_MET = [
  { max: 1.5, met: 3.5 },
  { max: 3, met: 5.0 },
]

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

const metForDensity = (density) => {
  const tier = DENSITY_TO_MET.find((entry) => density < entry.max)
  return tier?.met ?? 6.0
}

/**
 * Pure calorie calculator. `sets` entries must already be in kg.
 * Returns zeros when there is no usable data so callers can hide the page.
 */
export const calcKcal = (bodyKg, durationMin, sets) => {
  if (!(bodyKg > 0) || !(durationMin > 0) || !sets?.length) {
    return { kcal: 0, met: 0, volume: 0, density: 0 }
  }

  const volume = sets.reduce(
    (sum, set) => sum + (Number(set?.weight) || 0) * (Number(set?.reps) || 0),
    0,
  )
  const density = volume / durationMin / bodyKg
  const met = metForDensity(density)
  const kcal = met * bodyKg * (durationMin / 60)

  return {
    kcal: Math.round(kcal * 10) / 10,
    met,
    volume,
    density: Math.round(density * 100) / 100,
  }
}

/** Highest food rung reached by `kcal`, with a repeat multiplier. */
export const calorieComparisonFor = (kcal, labelList = null) => {
  if (!Number.isFinite(kcal) || kcal <= 0) return null

  let ladder = CALORIE_COMPARISONS
  if (Array.isArray(labelList)) {
    if (labelList.length === CALORIE_COMPARISONS.length) {
      ladder = CALORIE_COMPARISONS.map((entry, index) => ({ ...entry, label: labelList[index] }))
    } else {
      console.error(
        `calorieComparisonFor: label list length ${labelList.length} !== ladder length ${CALORIE_COMPARISONS.length}; falling back to built-in labels`,
      )
    }
  }

  let best = null
  for (const entry of ladder) {
    if (kcal >= entry.amount) best = entry
    else break
  }
  if (!best) return { ...ladder[0], times: 0 }
  return { ...best, times: Math.max(1, Math.floor(kcal / best.amount)) }
}
