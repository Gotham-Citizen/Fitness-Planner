import { WorkoutSummaryView } from "../../components/organisms/index.js"
import { PlannerTemplate } from "../../components/templates/index.js"


/**
 * Summary page: covers both `summary` and `history-summary` modes.
 * Thin composition.
 */
export const SummaryPage = ({
  banner,
  pageTitle,
  list,
  session,
  mode = "finish",
  heroTitle,
  previousSessions,
  gender,
  weightUnit,
  bodyweightKg,
  onDone,
  onBack,
}) => {
  return (
    <PlannerTemplate
      banner={banner}
      pageTitle={pageTitle}
      main={(
        <WorkoutSummaryView
          list={list}
          session={session}
          mode={mode}
          heroTitle={heroTitle}
          weightUnit={weightUnit}
          bodyweightKg={bodyweightKg}
          onDone={onDone}
          onBack={onBack}
          previousSessions={previousSessions}
          gender={gender}
        />
      )}
    />
  )
}
