import { useEffect, useRef, useState } from "react"

import { isFlightInProgress, LIST_ICON_ARRIVE } from "../../../lib/listFly"

import "./WorkoutListIcon.css"

export type WorkoutListIconProps = {
  /** Movements in the list; the corner badge is hidden when it is 0. */
  exerciseCount?: number
  className?: string
}

// Pop on arrival: grow past the target size, settle back under it, then rest.
const PULSE_KEYFRAMES: Keyframe[] = [
  { transform: "scale(1)" },
  { transform: "scale(1.3)", offset: 0.42 },
  { transform: "scale(0.94)", offset: 0.72 },
  { transform: "scale(1)" },
]

/**
 * Workout-list mark: a framed list with three rows. It is also the landing
 * point of the movement frame that flies out of a card's Add button, so it
 * pops and rolls its count badge when that frame arrives.
 */
export const WorkoutListIcon = ({ exerciseCount = 0, className }: WorkoutListIconProps) => {
  const rootRef = useRef<HTMLSpanElement | null>(null)
  // Shown count. It waits for the landing while a frame is in the air, so the
  // number moves with the icon pop instead of when the save replies.
  const [shown, setShown] = useState(exerciseCount)
  const latestCount = useRef(exerciseCount)
  // Bumped on each arrival: the new count re-mounts below, which restarts the
  // roll animation.
  const [roll, setRoll] = useState(0)

  useEffect(() => {
    latestCount.current = exerciseCount
  }, [exerciseCount])

  // With no frame in the air (a removal, or a reply after the landing) the
  // badge follows the list count at once. While one is flying, the arrival
  // handler moves it instead.
  if (!isFlightInProgress() && shown !== exerciseCount) setShown(exerciseCount)

  useEffect(() => {
    const root = rootRef.current
    if (!root) return undefined
    const onArrive = () => {
      setShown(latestCount.current)
      setRoll((n) => n + 1)
      root.querySelector(".workout-list-icon-glyph")?.animate(PULSE_KEYFRAMES, {
        duration: 500,
        easing: "cubic-bezier(0.34, 1.56, 0.64, 1)",
      })
    }
    root.addEventListener(LIST_ICON_ARRIVE, onArrive)
    return () => root.removeEventListener(LIST_ICON_ARRIVE, onArrive)
  }, [])

  return (
    <span
      ref={rootRef}
      className={`workout-list-icon${className ? ` ${className}` : ""}`}
      data-list-fly-target=""
    >
      <span className="workout-list-icon-glyph">
        <svg className="workout-list-icon-svg" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <rect
            x="4"
            y="4"
            width="16"
            height="16"
            rx="4.2"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
          />
          <circle cx="7.7" cy="8" r="1.2" fill="currentColor" />
          <circle cx="7.7" cy="12" r="1.2" fill="currentColor" />
          <circle cx="7.7" cy="16" r="1.2" fill="currentColor" />
          <rect x="10.2" y="6.8" width="6.8" height="2.4" rx="1.2" fill="currentColor" />
          <rect x="10.2" y="10.8" width="6.8" height="2.4" rx="1.2" fill="currentColor" />
          <rect x="10.2" y="14.8" width="6.8" height="2.4" rx="1.2" fill="currentColor" />
        </svg>
      </span>
      {shown > 0 && (
        <span className="workout-list-icon-badge" aria-hidden="true">
          <span key={roll} className="workout-list-icon-count">{shown}</span>
        </span>
      )}
    </span>
  )
}
