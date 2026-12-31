import { useRef, useState } from "react"

import type { AppView } from "../hooks/index"

/**
 * The lock for one burst of throws: `used` claims, `awaiting` replies and
 * `animating` flights still out. A tap claims at once, so a slow server cannot
 * let a burst past the limit.
 */
export type ThrowLock = { used: number; awaiting: number; animating: number }

/**
 * PK and throw state. Both belong to the social flow but are read by the
 * session hooks (a PK session feeds the summary), so the state is declared
 * before those hooks and the handlers are wired after them.
 */
export const useSocialState = () => {
  const [pkMatchId, setPkMatchId] = useState<string | null>(null)
  const [pkResultMatchId, setPkResultMatchId] = useState<string | null>(null)
  // Where the result page goes back to: the workout flow or PK history.
  const [pkResultReturnView, setPkResultReturnView] = useState<AppView>("workouts")
  const [pkSessionId, setPkSessionId] = useState<string | null>(null)
  // PK exercise picking: { matchId } while the planner is used as a picker,
  // plus the exercise ids already proposed or approved in that match.
  const [pkPick, setPkPick] = useState<{ matchId: string; addedIds?: string[] } | null>(null)
  const [throwBusy, setThrowBusy] = useState(false)
  const throwBatchRef = useRef<ThrowLock>({ used: 0, awaiting: 0, animating: 0 })

  return {
    pkMatchId,
    setPkMatchId,
    pkResultMatchId,
    setPkResultMatchId,
    pkResultReturnView,
    setPkResultReturnView,
    pkSessionId,
    setPkSessionId,
    pkPick,
    setPkPick,
    throwBusy,
    setThrowBusy,
    throwBatchRef,
  }
}
