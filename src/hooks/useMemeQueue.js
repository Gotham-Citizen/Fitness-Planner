import { useCallback, useState } from "react"

// Reactions can arrive together (rank-up + finish on the same session). Keep
// them in FIFO order so each reaction page gets its moment instead of overlapping.
export const useMemeQueue = () => {
  const [queue, setQueue] = useState([])

  const enqueue = useCallback((reaction) => {
    if (!reaction) return
    setQueue((prev) => [...prev, reaction])
  }, [])

  const dismiss = useCallback(() => setQueue((prev) => prev.slice(1)), [])

  const clear = useCallback(() => setQueue([]), [])

  return { current: queue[0] || null, enqueue, dismiss, clear }
}
