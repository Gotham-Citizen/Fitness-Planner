import { StreakView } from "../../components/organisms/index"

/**
 * Streak page: shown after finishing a workout and from the journal streak
 * card's View more button. App.jsx supplies the week/day counts and return
 * action; `mode` decides between the post-workout Done and the journal back.
 */
/** Which flow opened the page: post-workout or the journal's View more. */
export type StreakMode = "finish" | "view"

export type StreakPageProps = {
  weeks: number
  totalDays: number
  mode?: StreakMode
  onDone: () => void
}

export const StreakPage = ({ weeks, totalDays, mode = "finish", onDone }: StreakPageProps) => (
  <StreakView weeks={weeks} totalDays={totalDays} mode={mode} onDone={onDone} />
)
