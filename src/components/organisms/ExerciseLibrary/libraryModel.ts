import type { LibraryTab, PartCard } from "./libraryTypes"

import type { HierarchyCategory } from "../../../lib/muscles"

export const TABS: Array<{ id: LibraryTab; key: string }> = [
  { id: "parts", key: "library.tabParts" },
  { id: "equipment", key: "library.tabEquipment" },
  { id: "recent", key: "library.tabRecent" },
]
const TAB_KEY = "exercise-library-tab"

const FORGOTTEN_DAYS = 14
const FORGOTTEN_MS = FORGOTTEN_DAYS * 24 * 60 * 60 * 1000
export const BUBBLE_VISIBLE_MS = 4000

export const getForgottenCandidates = (
  parts: PartCard[] | null | undefined,
  lastTrainedByPart: Map<string, string>,
  nowMs: number,
): string[] =>
  (parts || [])
    .filter((part) => {
      const lastTrained = lastTrainedByPart.get(part.name)
      return !lastTrained || nowMs - new Date(lastTrained).getTime() > FORGOTTEN_MS
    })
    .map((part) => part.name)

export const randomPick = (list: string[]): string | null =>
  (list.length ? list[Math.floor(Math.random() * list.length)] : null)

export const loadTab = (): LibraryTab => {
  try {
    const v = localStorage.getItem(TAB_KEY)
    return TABS.some((t) => t.id === v) ? v as LibraryTab : "parts"
  } catch {
    return "parts"
  }
}

export const saveTab = (id: string) => {
  try {
    localStorage.setItem(TAB_KEY, id)
  } catch {
    // ignore
  }
}

export const thumbFor = (
  hierarchy: HierarchyCategory[] | null | undefined,
  category: string,
  target: string,
): string | null => {
  const part = (hierarchy || []).find((p) => p.name === category)
  const t = part?.targets.find((x) => x.name === target)
  return t?.exercises?.[0]?.image || null
}
