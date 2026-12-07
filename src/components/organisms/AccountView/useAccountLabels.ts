// Libraries
import { useTranslation } from "react-i18next"

import {
  LANGUAGE_OPTIONS,
  MEME_MODE_LABEL_KEYS,
  memeModeOptions,
  normalizeLanguageCode,
  planScheduleSummary,
  themePickerOptions,
  timerSummary,
} from "./accountOptions"

// Utils
import { normalizeMemeMode } from "../../../lib/memes"
import { normalizeTheme, THEMES } from "../../../utils/themes"

import type { User } from "../../../types/user"

// Derived labels and picker options for the current profile.
/** What the derived labels need: the profile and the picked theme. */
export type UseAccountLabelsArgs = {
  user: User
  theme: string
}

export const useAccountLabels = ({ user, theme }: UseAccountLabelsArgs) => {
  const { t, i18n } = useTranslation()

  const currentGeneralUnit = user?.unit === "lbs" ? "lbs" : "kg"
  const currentEffort = user?.effortScale === "rpe" ? "rpe" : user?.effortScale === "off" ? "off" : "rir"
  const currentThemeId = normalizeTheme(theme)
  const themeLabel = (() => {
    const th = THEMES.find((x) => x.id === currentThemeId)
    return th ? t(`account.${th.nameKey}`) : currentThemeId
  })()

  const currentMemeMode = normalizeMemeMode(user?.memeMode) || "off"
  const currentMemeModeLabel = t(`account.${MEME_MODE_LABEL_KEYS[currentMemeMode] || "memeOff"}`)

  const currentLanguage = normalizeLanguageCode(i18n.language || user?.language)
  const currentLanguageLabel =
    LANGUAGE_OPTIONS.find((o) => o.value === currentLanguage)?.label || "English"

  return {
    currentGeneralUnit,
    currentEffort,
    currentThemeId,
    themeLabel,
    currentMemeMode,
    currentMemeModeLabel,
    memeModeOptions: memeModeOptions(t),
    themePickerOptions: themePickerOptions(t),
    currentLanguage,
    currentLanguageLabel,
    timerSummary: timerSummary(t, user),
    planScheduleSummary: planScheduleSummary(t, user),
  }
}
