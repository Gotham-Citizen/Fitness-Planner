// Types
import type { HierarchyCategory, HierarchyTarget } from "../../lib/muscles"
import type { buildListPayload } from "../../lib/presets"
import type { RecentRow } from "../../lib/recent"

import type { Exercise } from "../../types/exercise"

/** A body part (category) as the catalog hierarchy describes it. */
export type PlannerCategory = HierarchyCategory

/** A sub-muscle (target) of a body part, plus the body part's label. */
export type PlannerTarget = HierarchyTarget & { categoryLabel?: string }

/** The scope picked in the library sidebar; empty means the whole catalog. */
export type PlannerSelection = {
  category?: string | null
  target?: PlannerTarget | null
  equipment?: string | null
}

/** A sub-muscle chip: `value` filters, `label` is localized. */
export type PlannerTargetItem = { value: string; label: string }

/** Index of recently touched / unexplored muscles, handed to the sidebar. */
export type PlannerRecentRows = { touched: RecentRow[]; unexplored: RecentRow[] }

/** The catalog tree the library sidebar walks. */
export type PlannerHierarchy = HierarchyCategory[] | null

/** A saved list the planner can add exercises to. */
export type PlannerList = { id: string; name?: string | null }

/** The saved sub-muscle filter, keyed to the scope it was picked in. */
export type PlannerTargetFilter = { scope: string; target: string } | null

/** Only `showMuscleBubbles` is read here; the rest of the account stays opaque. */
export type PlannerUser = { showMuscleBubbles?: number | null } | null

export type PlannerExercise = Exercise

/** The scope the shell remembers, as this page reads it. */
export type PlannerSelectedScope = {
  category?: string | null
  target?: string | null
  equipment?: string | null
}

/** A preset payload, as the list builder accepts it. */
export type PlannerPresetPayload = Parameters<typeof buildListPayload>[0]
