// Types
import type { RefObject } from "react"

import type { HierarchyCategory } from "../../../lib/muscles"
import type { RecentRow } from "../../../lib/recent"

import type { Exercise } from "../../../types/exercise"

/** The three browser tabs of the library drawer. */
export type LibraryTab = "parts" | "equipment" | "recent"

/** A body-part card on the parts tab. */
export type PartCard = {
  name: string
  label: string
  count: number
  image: string | null
}

/** Everything the library drawer reads from the planner page. */
export type ExerciseLibraryProps = {
  hierarchy?: HierarchyCategory[] | null
  exercises?: Exercise[] | null
  selectedCategory?: string | null
  selectedTarget?: string | null
  onSelectCategory?: (category: string | null) => void
  onSelectTarget?: (category: string, target: string) => void
  onSelectEquipment?: (equipment?: string | null) => void
  recentTouched: RecentRow[]
  recentUnexplored: RecentRow[]
  recentLoading?: boolean
  onRequestRecent?: () => void
  sortByAlpha: boolean
  sortByDifficulty: boolean
  showMuscleBubbles?: number | null
}

/** The three tab panels inside the drawer. */
export type ExerciseLibraryPanelsProps = {
  tab: LibraryTab
  hierarchy?: HierarchyCategory[] | null
  lang: string
  sortedExercises: Exercise[]
  onSelectEquipment: (equipment?: string | null) => void
  recentTouched: RecentRow[]
  recentUnexplored: RecentRow[]
  recentLoading?: boolean
  onSelectTarget: (category: string, target: string) => void
  partCards: PartCard[]
  selectedCategory?: string | null
  onSelectCategory: (category: string) => void
  forgottenPartName: string | null
  bubbleCardRef: RefObject<HTMLButtonElement | null>
  partGridRef: RefObject<HTMLUListElement | null>
}
