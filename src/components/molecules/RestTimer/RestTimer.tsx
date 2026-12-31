// React
import { type ChangeEvent, useState } from "react";

// Libraries
import { useTranslation } from "react-i18next"

import { formatClock, loadEnabled, loadSecs, normalizeSecs, PRESETS } from "./restTimerModel"
import { type RestTimerApiTarget, useRestCountdown } from "./useRestCountdown";
// Components
import { Button } from "../../atoms"

// Utils
import { applyCssStyle } from "../../../utils/index"

// Styles
import "./RestTimer.css"

/** Per-movement rest timer; controlled when the session owns the settings. */
export type RestTimerProps = {
  exerciseId: string | number
  /** Set by the session: the timer then follows it instead of localStorage. */
  initialSecs?: number | null
  initialEnabled?: boolean | null
  /** Rendered inside a running session: no toggle, no presets. */
  readOnly?: boolean
  onFinish?: () => void
  onStart?: () => void
  /** Where the imperative start/stop surface is published. */
  apiRef?: RestTimerApiTarget
  /** Older name for `apiRef`. */
  ref?: RestTimerApiTarget
  /** Alert settings (Training preferences, account-synced). */
  sound?: string | null
  /** The account stores the toggles as 0/1, so both shapes arrive. */
  vibrate?: number | boolean | null
  flash?: number | boolean | null
}

// Global rest-timer alert (Training preferences, account-synced):
// sound 'off'|'beep'|'chime'|'bell', vibrate on/off, flash on/off.
export const RestTimer = ({
  exerciseId,
  initialSecs,
  initialEnabled,
  readOnly = false,
  onFinish,
  onStart,
  apiRef,
  ref = null,
  sound,
  vibrate,
  flash,
}: RestTimerProps) => {
  const { t } = useTranslation()
  const effectiveRef = apiRef ?? ref
  const [localEnabled, setLocalEnabled] = useState(() => loadEnabled(exerciseId))
  const [localSecs, setLocalSecs] = useState(() => loadSecs(exerciseId))
  const controlledEnabled = initialEnabled !== undefined ? Boolean(initialEnabled) : null
  const controlledSecs = initialSecs === undefined ? null : normalizeSecs(initialSecs)
  const enabled = controlledEnabled ?? localEnabled
  const secs = controlledSecs ?? localSecs

  const { remaining, justDone, flashing, reset, addTime } = useRestCountdown({
    enabled,
    secs,
    apiRef: effectiveRef,
    sound,
    vibrate,
    flash,
    onFinish,
    onStart,
  })

  const toggle = () => {
    if (readOnly || initialEnabled !== undefined) return
    const next = !enabled
    setLocalEnabled(next)
    try {
      localStorage.setItem(`rest-enabled-${exerciseId}`, next ? "1" : "0")
    } catch {
      // ignore
    }
    if (!next) reset()
  }

  const chooseSecs = (s: number) => {
    if (readOnly || initialSecs !== undefined) return
    if (!Number.isFinite(s) || s < 5 || s > 1800) return
    setLocalSecs(s)
    try {
      localStorage.setItem(`rest-secs-${exerciseId}`, String(s))
    } catch {
      // ignore
    }
  }

  const progress = remaining === null || secs <= 0 ? 0 : Math.min(1, remaining / secs)

  if (readOnly && !(enabled && (remaining !== null || justDone || flashing))) return null

  return (
    <div className="rest-timer">
      {flashing && <div className="rest-flash-overlay" aria-hidden="true" />}
      {!readOnly && (
      <div className="rest-timer-row">
        <button
          type="button"
          className={`rest-toggle ${enabled ? "is-on" : ""}`}
          onClick={toggle}
          aria-pressed={enabled}
          aria-label={t("rest.restAria", { state: enabled ? t("rest.on") : t("rest.off") })}
          title={enabled ? t("rest.restTitleOn") : t("rest.restTitleOff")}
        >
          ⏱ {enabled ? t("rest.on") : t("rest.off")}
        </button>
        {enabled && (
          <div className="rest-presets" role="group" aria-label={t("rest.restDuration")}>
            {PRESETS.map((p: number) => (
              <button
                key={p}
                type="button"
                className={`rest-preset ${secs === p ? "is-selected" : ""}`}
                onClick={() => chooseSecs(p)}
                aria-pressed={secs === p}
              >
                {p >= 60 ? `${p / 60}${t("rest.minUnit")}` : `${p}${t("rest.secUnit")}`}
              </button>
            ))}
            <input
              className="rest-custom"
              type="number"
              min="5"
              max="1800"
              value={secs}
              onChange={(e: ChangeEvent<HTMLInputElement>) => chooseSecs(parseInt(e.target.value, 10))}
              aria-label={t("rest.customRest")}
              title={t("rest.customRest")}
            />
          </div>
        )}
      </div>
      )}
      {enabled && (remaining !== null || justDone) && (
        <div className={`rest-countdown ${justDone ? "is-done" : ""}`}>
          <span className="rest-clock" role="timer">
            {justDone ? t("rest.done") : formatClock(remaining!)}
          </span>
          {!justDone && (
            <div className="rest-bar" aria-hidden="true">
              <div className="rest-bar-fill" ref={(el) => applyCssStyle(el, { width: `${Math.round(progress * 100)}%` })} />
            </div>
          )}
          <div className="rest-countdown-actions">
            {!justDone && (
              <>
                <Button variant="ghost" size="rest-small" onClick={addTime}>
                  {t("rest.add15")}
                </Button>
                <Button variant="ghost" size="rest-small" onClick={reset}>
                  {t("rest.skip")}
                </Button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
