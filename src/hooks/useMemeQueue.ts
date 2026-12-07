import { useCallback, useState } from "react"

// Types
import type { buildFinishReaction } from "../lib/memes"

/** What a reaction page renders: the object `lib/memes` builds. */
export type MemeReaction = ReturnType<typeof buildFinishReaction>

// Reactions can arrive together (rank-up + finish on the same session). Keep
// them in FIFO order so each reaction page gets its moment instead of overlapping.
export const useMemeQueue = () => {
  const [queue, setQueue] = useState<MemeReaction[]>([])

  const enqueue = useCallback((reaction: MemeReaction | null | undefined) => {
    if (!reaction) return
    setQueue((prev) => [...prev, reaction])
  }, [])

  const dismiss = useCallback(() => setQueue((prev) => prev.slice(1)), [])

  const clear = useCallback(() => setQueue([]), [])

  return { current: queue[0] || null, enqueue, dismiss, clear }
}
