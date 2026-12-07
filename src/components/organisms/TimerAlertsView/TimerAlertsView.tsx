import { useState } from "react"

import { useTranslation } from "react-i18next"

import { Button, SegmentedToggle } from "../../atoms/index"
import { SoundPickerSheet } from "../../molecules/index"

import { normalizeTimerSound, playTimerSound, resolveAlertSound, vibrateTimerAlert } from "../../../lib/timerAlert"

import type { User } from "../../../types/user"

/** The profile patch the timer controls write. */
type TimerProfilePatch = {
  timerSound?: string
  timerPlaySound?: number
  timerVibrate?: number
  timerFlash?: number
}

type ToggleRowProps = {
  label: string
  ariaLabel: string
  value: number
  disabled: boolean
  onPick: (value: number) => void
  t: (key: string, options?: Record<string, unknown>) => string
}

const ToggleRow = ({ label, ariaLabel, value, disabled, onPick, t }: ToggleRowProps) => {
  return (
    <div className="account-row">
      <span className="account-label">{label}</span>
      <SegmentedToggle
        options={[{ value: 1, label: t("common.on") }, { value: 0, label: t("common.off") }]}
        value={value}
        disabled={disabled}
        onPick={onPick}
        ariaLabel={ariaLabel}
      />
    </div>
  )
}

/** What the timer-alerts settings page receives. */
export type TimerAlertsViewProps = {
  user: User | null
  onUpdateProfile: (patch: Record<string, unknown>) => Promise<unknown>
  onBack: () => void
}

export const TimerAlertsView = ({ user, onUpdateProfile, onBack }: TimerAlertsViewProps) => {
  const { t } = useTranslation()
  const soundLabel = (s: string) => t(`timer.${s}`)
  const [saving, setSaving] = useState(false)
  const [timerError, setTimerError] = useState<string | null>(null)
  const [testingAlert, setTestingAlert] = useState(false)
  const [soundSheetOpen, setSoundSheetOpen] = useState(false)

  // Legacy 'off' sound without the flag means play-off.
  const currentPlaySound = user?.timerPlaySound === undefined || user?.timerPlaySound === null
    ? (String(user?.timerSound ?? "").toLowerCase() === "off" ? 0 : 1)
    : (user.timerPlaySound ? 1 : 0)
  const currentSound = normalizeTimerSound(user?.timerSound) === "off" ? "beep" : normalizeTimerSound(user?.timerSound)
  const currentVibrate = (user?.timerVibrate ?? 1) ? 1 : 0
  const currentFlash = (user?.timerFlash ?? 0) ? 1 : 0

  const pickTimer = async (field: keyof TimerProfilePatch, value: number | string) => {
    const current = field === "timerSound" ? currentSound : field === "timerPlaySound" ? currentPlaySound : field === "timerVibrate" ? currentVibrate : currentFlash
    if (value === current || saving) return
    try {
      setSaving(true)
      setTimerError(null)
      await onUpdateProfile({ [field]: value })
    } catch (err) {
      setTimerError((err as Error | null)?.message || "Failed to update timer alert.")
    } finally {
      setSaving(false)
    }
  }

  const pickTimerSound = async (sound: string) => {
    playTimerSound(sound)
    await pickTimer("timerSound", sound)
  }

  const testTimerAlert = (): void => {
    if (testingAlert) return
    playTimerSound(resolveAlertSound(currentPlaySound, currentSound))
    if (currentVibrate) vibrateTimerAlert()
    if (currentFlash) {
      setTestingAlert(true)
      setTimeout(() => setTestingAlert(false), 1300)
    }
  }

  return (
    <section className="account-view" aria-label={t("timer.title")}>
      <Button className="balance-back" onClick={onBack}>
        {t("timer.backToAccount")}
      </Button>
      <div className="account-card">
        <h2 className="account-section-title">{t("timer.title")}</h2>
        <ToggleRow
          label={t("timer.playSound")}
          ariaLabel={t("timer.playSound")}
          t={t}
          value={currentPlaySound}
          disabled={saving}
          onPick={(v) => pickTimer("timerPlaySound", v)}
        />
        <div className="account-row">
          <button
            type="button"
            className="account-row-expand"
            onClick={() => setSoundSheetOpen(true)}
            aria-label={t("timer.soundAria", { sound: soundLabel(currentSound) })}
          >
            <span className="account-label">{t("timer.sound")}</span>
            <span className="account-value">{soundLabel(currentSound)}</span>
            <span className="history-expand-icon" aria-hidden="true">&rsaquo;</span>
          </button>
        </div>
        <ToggleRow
          label={t("timer.vibrate")}
          ariaLabel={t("timer.vibrate")}
          t={t}
          value={currentVibrate}
          disabled={saving}
          onPick={(v) => pickTimer("timerVibrate", v)}
        />
        <ToggleRow
          label={t("timer.flash")}
          ariaLabel={t("timer.flash")}
          t={t}
          value={currentFlash}
          disabled={saving}
          onPick={(v) => pickTimer("timerFlash", v)}
        />
        <p className="account-hint">
          {t("timer.hint")}
        </p>
        <div className="account-edit-row">
          <Button variant="ghost" size="detail-small" onClick={testTimerAlert} disabled={testingAlert}>
            {t("timer.test")}
          </Button>
        </div>
        {timerError && <p className="account-inline-error">{timerError}</p>}
      </div>
      {testingAlert && <div className="rest-flash-overlay" aria-hidden="true" />}
      {soundSheetOpen && (
        <SoundPickerSheet
          value={currentSound}
          onSelect={(s) => pickTimerSound(s)}
          onClose={() => setSoundSheetOpen(false)}
        />
      )}
    </section>
  )
}
