// Shared domain contract between the Worker (server/) and the client (src/).
//
// The unions below are derived from the runtime `as const` arrays in
// shared/normalize.ts, so there is exactly one definition of each enum: adding
// a value to the array widens the type automatically and every `switch` that
// stops being exhaustive fails to compile.
//
// Import from this module instead of repeating string literals in the API
// layer (src/types/api.ts) or in D1 row types (server/db.ts).

export type { Activity, MovementLike, SessionSetLike } from "./calories.js"
export type { EffortScale, Gender, MemeMode, ThemeId } from "./normalize.js"
export type { SetRuleInput } from "./setRules.js"

/** Weight unit a user can pick for logging and display. */
export type WeightUnit = "kg" | "lbs"
