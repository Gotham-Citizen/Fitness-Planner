// React
import { useCallback, useEffect, useRef, useState } from "react"

// Utils
import { normalizeTimerSound, playTimerSound, vibrateTimerAlert } from "../../../lib/timerAlert"

/**
 * Countdown engine for the rest timer.
 *
 * The remaining time is derived from a wall-clock deadline every tick, so a
 * throttled or backgrounded tab cannot drift behind the real rest time. The
 * alert settings are read through a ref: changing the sound mid-countdown must
 * not restart the interval. The timer API is published through `apiRef` so the
 * session can start/stop it while it belongs to another movement.
 */
/** A mounted rest timer's imperative surface, as the session registers it. */
export type RestTimerApi = {
  start?: (options?: { secs?: number | null; enabled?: boolean | null }) => boolean
  stop?: () => void
}

/** How the session can take hold of the timer. */
export type RestTimerApiTarget =
  | ((api: RestTimerApi | null) => void)
  | { current: RestTimerApi | null }
  | null

/** What the countdown reads and reports. */
export type UseRestCountdownArgs = {
  enabled: boolean
  secs: number
  apiRef?: RestTimerApiTarget
  sound?: string | null
  /** Account settings store 0/1, so both shapes arrive. */
  vibrate?: number | boolean | null
  flash?: number | boolean | null
  onFinish?: () => void
  onStart?: () => void
}

export const useRestCountdown = ({ enabled, secs, apiRef, sound, vibrate, flash, onFinish, onStart }: UseRestCountdownArgs) => {
  const alertSound = normalizeTimerSound(sound)
  const alertVibrate = vibrate === undefined ? true : Boolean(vibrate)
  const alertFlash = flash === undefined ? false : Boolean(flash)

  const [remaining, setRemaining] = useState<number | null>(null)
  const [justDone, setJustDone] = useState(false)
  const [flashing, setFlashing] = useState(false)
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const deadlineRef = useRef<number | null>(null)
  const flashTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const doneTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const remainingRef = useRef<number | null>(null)
  const alertRef = useRef({ sound: alertSound, vibrate: alertVibrate, flash: alertFlash })
  const onFinishRef = useRef(onFinish)
  const onStartRef = useRef(onStart)

  useEffect(() => {
    alertRef.current = { sound: alertSound, vibrate: alertVibrate, flash: alertFlash }
  }, [alertSound, alertVibrate, alertFlash])

  useEffect(() => {
    onFinishRef.current = onFinish
  })

  useEffect(() => {
    onStartRef.current = onStart
  })

  const notifyDone = () => {
    try {
      onFinishRef.current?.()
    } catch {
      // parent unavailable — timer display still resolves
    }
  }

  const notifyStart = () => {
    try {
      onStartRef.current?.()
    } catch {
      // ignore
    }
  }

  const clearAlertTimeouts = useCallback(() => {
    if (flashTimeoutRef.current) {
      clearTimeout(flashTimeoutRef.current)
      flashTimeoutRef.current = null
    }
    if (doneTimeoutRef.current) {
      clearTimeout(doneTimeoutRef.current)
      doneTimeoutRef.current = null
    }
  }, [])

  const stop = useCallback(() => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current)
      intervalRef.current = null
    }
    deadlineRef.current = null
    clearAlertTimeouts()
  }, [clearAlertTimeouts])

  const start = useCallback((s: number) => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current)
      intervalRef.current = null
    }
    clearAlertTimeouts()
    setJustDone(false)
    setFlashing(false)
    remainingRef.current = s
    deadlineRef.current = Date.now() + s * 1000
    setRemaining(s)
    intervalRef.current = setInterval(() => {
      const deadline = deadlineRef.current ?? Date.now()
      const next = Math.max(0, Math.ceil((deadline - Date.now()) / 1000))
      remainingRef.current = next
      setRemaining(next)
      if (next <= 0) {
        if (intervalRef.current) {
          clearInterval(intervalRef.current)
          intervalRef.current = null
        }
        deadlineRef.current = null
        const alert = alertRef.current
        playTimerSound(alert.sound)
        if (alert.vibrate) vibrateTimerAlert()
        if (alert.flash) {
          setFlashing(true)
          flashTimeoutRef.current = setTimeout(() => {
            setFlashing(false)
            flashTimeoutRef.current = null
          }, 1300)
        }
        setJustDone(true)
        notifyDone()
        doneTimeoutRef.current = setTimeout(() => {
          setJustDone(false)
          doneTimeoutRef.current = null
        }, 6000)
      }
    }, 1000)
  }, [clearAlertTimeouts])

  // Starts a rest countdown. Returns false when the timer is off
  // (caller should proceed immediately instead of waiting).
  // Accepts overrides so the session can start a timer with the settings of
  // the exercise it belongs to, even if the visible timer was last rendered
  // for a different movement.
  const startTimer = useCallback((options?: { secs?: number | null; enabled?: boolean | null }) => {
    const nextEnabled = options?.enabled ?? enabled
    const requestedSecs = Number(options?.secs)
    const nextSecs = Number.isFinite(requestedSecs)
      ? Math.min(1800, Math.max(5, Math.round(requestedSecs)))
      : secs
    if (!nextEnabled) return false
    start(nextSecs)
    notifyStart()
    return true
  }, [enabled, secs, start])

  useEffect(() => {
    if (!apiRef) return
    const api: RestTimerApi = { start: startTimer, stop }
    if (typeof apiRef === "function") {
      apiRef(api)
      return () => {
        try {
          apiRef(null)
        } catch {
          // ignore
        }
      }
    }
    const target = apiRef
    /* eslint-disable-next-line react-hooks/immutability -- ref object populated intentionally */
    target.current = api
    return () => {
      try {
        if (target.current === api) target.current = null
      } catch {
        // ignore
      }
    }
  }, [apiRef, startTimer, stop])

  useEffect(() => () => {
    if (intervalRef.current) clearInterval(intervalRef.current)
    if (flashTimeoutRef.current) clearTimeout(flashTimeoutRef.current)
    if (doneTimeoutRef.current) clearTimeout(doneTimeoutRef.current)
  }, [])

  // Ends the countdown (skip, or the rest toggle turned off).
  const reset = (): void => {
    stop()
    setRemaining(null)
    setJustDone(false)
    setFlashing(false)
    notifyDone()
  }

  const addTime = (): void => {
    if (remaining === null) {
      start(secs)
      notifyStart()
      return
    }
    const next = remaining + 15
    remainingRef.current = next
    deadlineRef.current = Date.now() + next * 1000
    setRemaining(next)
  }

  return { remaining, justDone, flashing, startTimer, stop, reset, addTime }
}
