// Total-workout-day fun facts, mirroring the comparison ladders in summary.js
// and calories.js: each threshold unlocks a fact about a real event whose
// duration is close to that many days. Facts come from i18n at render time.

export const STREAK_FACT_DAYS = [7, 14, 30, 60, 100, 125, 160, 240, 365, 500, 550, 730]

const DEFAULT_FACTS = [
  "A bar-tailed godwit once flew nonstop for about 8–9 days, covering nearly 12,000 km across the Pacific.",
  "The Cuban Missile Crisis standoff lasted about 13 days, from October 16 to 28, 1962.",
  "Fruit flies live about 30–40 days in favorable conditions.",
  "Monarch butterflies migrate for about eight weeks (roughly 56 days), flying nearly 5,000 km to Mexico.",
  "Sunflowers take about 80–120 days from planting to flowering.",
  "The U.S. Constitutional Convention ran from May 25 to September 17, 1787 — about 116 days.",
  "The 1919 Paris Peace Conference ran from January 18 to June 28 — about 161 days.",
  "Arctic terns travel roughly 70,000 km between the poles each year, spending about eight months (≈240 days) migrating.",
  "A full monarch butterfly migration cycle takes four generations and nearly a year.",
  "A pineapple takes roughly 12–18 months (≈365–550 days) from planting to ripe fruit.",
  "An octopus typically lives only 1–2 years, often about a year and a half (≈550 days).",
  "Pacific salmon spend 2–5 years at sea before swimming thousands of kilometers home to spawn.",
]

/**
 * Highest unlocked fun fact for `totalDays`, or null before the first threshold.
 * @param {number} totalDays
 * @param {string[] | null} [factList] translated facts, in ladder order
 * @returns {string | null}
 */
/** The `t` passed by callers (react-i18next or a stub). */
type TranslateFn = (key: string, options: Record<string, unknown>) => string

export const streakFactFor = (totalDays: number, factList: unknown = null): string | null => {
  if (!Number.isFinite(totalDays) || totalDays <= 0) return null

  let facts = DEFAULT_FACTS
  if (Array.isArray(factList)) {
    if (factList.length === STREAK_FACT_DAYS.length) facts = factList
    else {
      console.error(
        `streakFactFor: fact list length ${factList.length} !== ladder length ${STREAK_FACT_DAYS.length}; falling back to built-in facts`,
      )
    }
  }

  let index = -1
  for (let i = 0; i < STREAK_FACT_DAYS.length; i += 1) {
    if (totalDays < STREAK_FACT_DAYS[i]) break
    index = i
  }
  return index < 0 ? null : facts[index]
}

// Headline helpers. The journal card is week-based only; the streak page adds
// year milestones keyed to total workout days. defaultValue keeps a literal
// translation key off-screen if resources are briefly stale.
const STREAK_TITLE_DEFAULTS: Record<string, string> = {
  "journal.streakTitle": "You've trained consistently for {{count}} weeks",
  "journal.streakTitleEmpty": "Start training consistently — keep one session each week",
  "journal.streakMilestoneYear": "Congrats on a full year of training — a new year begins",
  "journal.streakMilestoneTwoYear": "Two years strong — you are your own legend",
}

const streakTitleText = (t: TranslateFn, key: string, count: number | null): string =>
  t(key, {
    ...(count === null ? {} : { count }),
    defaultValue: STREAK_TITLE_DEFAULTS[key],
  })

/** Week-based headline for the journal streak card. */
export const streakTitle = (weeks: number, t: TranslateFn): string =>
  Number.isFinite(weeks) && weeks >= 1
    ? streakTitleText(t, "journal.streakTitle", weeks)
    : streakTitleText(t, "journal.streakTitleEmpty", null)

/** Streak-page headline; year milestones use total workout days. */
export const streakPageTitle = (weeks: number, totalDays: number, t: TranslateFn): string => {
  if (Number.isFinite(totalDays) && totalDays >= 730) {
    return streakTitleText(t, "journal.streakMilestoneTwoYear", null)
  }
  if (Number.isFinite(totalDays) && totalDays >= 365) {
    return streakTitleText(t, "journal.streakMilestoneYear", null)
  }
  return streakTitle(weeks, t)
}
