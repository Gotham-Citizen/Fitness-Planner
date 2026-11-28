import { StreakView } from "../../components/organisms/index.js"

/**
 * Streak page: shown after finishing a workout and from the journal streak
 * card's View more button. App.jsx supplies the week/day counts and return action.
 */
export const StreakPage = ({ weeks, totalDays, onDone }) => (
  <StreakView weeks={weeks} totalDays={totalDays} onDone={onDone} />
)
