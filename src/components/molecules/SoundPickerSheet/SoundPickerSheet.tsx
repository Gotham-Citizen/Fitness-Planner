import { useTranslation } from "react-i18next"

import { normalizeTimerSound, playTimerSound,TIMER_SOUNDS } from "../../../lib/index"
import { applyCssStyle } from "../../../utils/index"

import { BottomSheet } from ".."

// Bottom-sheet sound picker (openGym-style): tapping a sound plays it
// immediately as a preview, then saves it via onSelect.
/** What the sound picker sheet receives. */
export type SoundPickerSheetProps = {
  value?: string | null
  onSelect?: (sound: string) => void
  onClose?: () => void
}

export const SoundPickerSheet = ({ value, onSelect, onClose }: SoundPickerSheetProps) => {
  const { t } = useTranslation()
  const current = normalizeTimerSound(value)
  const label = (s: string) => t(`timer.${s}`)
  const blurb = (s: string) => t(`timer.${s}Blurb`)

  const pick = (s: string) => {
    playTimerSound(s)
    if (s !== current) onSelect?.(s)
    onClose?.()
  }

  return (
    <BottomSheet label={t("timer.chooseSound")} onClose={onClose}>
      <h3 className="rir-sheet-title">{t("timer.sheetTitle")}</h3>
        <div className="rir-sheet-subtitle">{t("timer.tapToHear")}</div>
        <div className="list menu-list effpick">
          {TIMER_SOUNDS.map((s: string) => {
            const active = current === s
            return (
              <button
                key={s}
                type="button"
                className={`item menu-item${active ? " is-active" : ""}`}
                aria-pressed={active}
                aria-label={t("timer.soundItem", { name: label(s) })}
                onClick={() => pick(s)}
              >
                <span className="lrow-i effpick-n effpick-n-sm">{label(s)}</span>
                <span className="grow"><span className="tt">{blurb(s)}</span></span>
                <span className="menu-on" aria-hidden={!active}>
                  <svg className="icn" data-icon="check" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                    <path d="m4.8 12.6 4.8 4.8L19.2 6.8"></path>
                  </svg>
                </span>
              </button>
            )
          })}
        </div>
        <div ref={(el) => applyCssStyle(el, { height: "var(--space-1)" })}></div>
    </BottomSheet>
  )
}
