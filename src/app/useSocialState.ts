import { useRef, useState } from "react"

import type { AppView } from "../hooks/types"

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
  // PK exercise picking: { matchId } while the planner is used as a picker.
  const [pkPick, setPkPick] = useState<{ matchId: string } | null>(null)
  const [throwBusy, setThrowBusy] = useState(false)
  // Session-local per-friend counts. Server-side daily quota is disabled for QA,
  // but the four throw buttons still disable after ten successful throws.
  const [throwCounts, setThrowCounts] = useState<Record<string, number>>({})
  const throwInFlightRef = useRef<boolean>(false)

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
    throwCounts,
    setThrowCounts,
    throwInFlightRef,
  }
}
