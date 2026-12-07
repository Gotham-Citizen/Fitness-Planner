export const PROTECTED_VIEWS = [
  "workouts", "journal", "balance", "structural-balance", "session", "summary",
  "history", "history-summary", "workout-history", "account", "timer-alerts",
  "friends", "add-friend", "questionnaire", "plan-schedule", "personal-records", "streak",
  "points-shop",
  "pk", "pk-result", "pk-history",
]

export const AUTH_REQUIRED_NAV = ["workouts", "journal", "balance"]

// Left-to-right order of the bottom tabs; horizontal swipes walk this list.
// Build contributes two stops (exercises, then programs), so one left swipe
// carries on from exercises to programs and the next one on to Workouts.
export const SWIPE_TAB_ORDER = ["home", "planner", "planner-programs", "workouts", "journal", "balance"]

export const SWIPE_PLANNER_MODES = { planner: "exercises", "planner-programs": "programs" }

// Build's two stops are the same bottom tab, so stepping between them must not
// turn the page (a full sweep carried the search bar and cards away). The step
// commits like a swipe but animates like a click on the planner's mode tab.
export const SOFT_SWIPE_PAIRS = [["planner", "planner-programs"]]

// Pages that live inside a bottom tab swipe as well: a drill-down (a workout's
// sessions, personal records, structural balance, …) still turns to the
// neighbouring tab one step at a time instead of swallowing the gesture.
export const SWIPE_TAB_VIEWS = [
  "home", "planner", "workouts", "session", "summary", "history",
  "history-summary", "pk-result", "journal", "personal-records",
  "workout-history", "balance", "structural-balance",
]

export const JOURNAL_TAB_VIEWS = ["journal", "personal-records", "workout-history"]
export const WORKOUT_TAB_VIEWS = ["workouts", "session", "summary", "history", "history-summary", "pk-result"]
export const BALANCE_TAB_VIEWS = ["balance", "structural-balance"]
export const JOURNAL_RETURN_VIEWS = ["journal", "personal-records", "workout-history"]

export const THROW_ERROR_KEYS = {
  PK_BAD_REQUEST: "throw.badRequest",
  PK_NOT_FOUND: "throw.noTarget",
  PK_FORBIDDEN: "throw.forbiddenError",
  TIMEOUT: "throw.timeoutError",
}
