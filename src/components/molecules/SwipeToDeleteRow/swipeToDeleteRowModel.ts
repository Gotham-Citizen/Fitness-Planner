// Phones and tablets only; from 1024px up the caller keeps its corner ✕ button.
export const SWIPE_QUERY = "(max-width: 1023.98px)"
// The revealed action strip is 30% of the row (see the CSS), so that is how far
// the content travels when the row latches open.
export const REVEAL_RATIO = 0.3
// A pull released past 10% of the row's width latches open.
export const OPEN_RATIO = 0.1
// Closing is the harder direction for a thumb, so a short pull is enough there.
// (Opening stays at 10% of the row, which is a longer distance on a phone.)
export const CLOSE_PX = 18
// Release short of the threshold, or a committed delete: spring over 300ms.
export const SPRING_MS = 300
// Time the row takes to slide clear once the delete runs.
export const COMMIT_MS = 180
// Movement before a press becomes a swipe (or means the user is scrolling).
export const START_PX = 8

export const ACTION_STRIP_SELECTOR = ".swipe-row-action"
export const CONTENT_SELECTOR = ".swipe-row-content"
