import type { ReactNode } from "react"

import { effortTagForSet } from "../../../lib/effort"

import type { SetLike } from "../../../types/workout"

/** What one row of set tags needs; the caller owns the label format. */
export type SetTagsProps<S extends SetLike = SetLike> = {
  sets?: readonly S[] | null
  showEffort?: boolean
  formatSet: (set: S, index: number) => ReactNode
}

/**
 * Logged set tags (`1: 8 reps × 80 kg · RIR 2`). `showEffort` comes from
 * `resolveShowEffort`; `formatSet(set, index)` renders the leading text.
 */
export const SetTags = <S extends SetLike,>({ sets, showEffort, formatSet }: SetTagsProps<S>) => {
  return (
    <>
      {(sets || []).map((s, i) => {
        const tag = showEffort ? effortTagForSet(s) : null
        // Logged rows carry a database id; drafts and summary sets may not.
        const key = "id" in s && s.id != null ? String(s.id) : i
        return (
          <span key={key} className="history-set-tag">
            {formatSet(s, i)}
            {tag ? ` · ${tag}` : ""}
          </span>
        )
      })}
    </>
  )
}
