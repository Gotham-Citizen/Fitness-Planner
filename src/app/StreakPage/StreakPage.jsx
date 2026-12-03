import { StreakView } from "../../components/organisms/index.js"

/**
 * Streak page: shown after finishing a workout and from the journal streak
 * card's View more button. App.jsx supplies the week/day counts and return
 * action; `mode` decides between the post-workout Done and the journal back.
 */
export const StreakPage = ({ weeks, totalDays, mode = "finish", onDone }) => (
  <StreakView weeks={weeks} totalDays={totalDays} mode={mode} onDone={onDone} />
)
