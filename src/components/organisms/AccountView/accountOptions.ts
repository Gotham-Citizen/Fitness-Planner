// Utils
import { MEME_MODES } from "../../../lib/memes"
import { formatLongDate } from "../../../utils/format"
import { THEMES } from "../../../utils/themes"

import type { User } from "../../../types/user"

/** The translator the option labels go through. */
type Translate = (key: string, options?: Record<string, unknown>) => string

/** The language codes the app ships. */
export type LanguageCode = "en" | "zh" | "es"

export const LANGUAGE_OPTIONS: Array<{ value: LanguageCode; label: string }> = [
  { value: "en", label: "English" },
  { value: "zh", label: "中文" },
  { value: "es", label: "Español" },
]

export const MEME_MODE_LABEL_KEYS: Record<string, string> = {
  off: "memeOff",
  cat: "memeCat",
  dog: "memeDog",
  both: "memeBoth",
}

export const normalizeLanguageCode = (raw?: string | null): LanguageCode => {
  const v = String(raw || "").toLowerCase()
  if (v.startsWith("zh")) return "zh"
  if (v.startsWith("es")) return "es"
  return "en"
}

export const genderLabel = (t: Translate, gender?: string | null): string => {
  if (gender === "male") return t("auth.male")
  if (gender === "female") return t("auth.female")
  if (gender === "other") return t("auth.other")
  return t("account.genderNotSet")
}

export const formatAccountDate = (value?: string | null, locale = "en"): string =>
  formatLongDate(value, locale)

export const timerSummary = (t: Translate, user?: User | null): string => {
  const playOn = user?.timerPlaySound === undefined || user?.timerPlaySound === null
    ? String(user?.timerSound ?? "").toLowerCase() !== "off"
    : Boolean(user.timerPlaySound)
  const parts: string[] = []
  if (playOn) {
    const s = String(user?.timerSound ?? "beep").toLowerCase()
    parts.push(t(`timer.${s === "off" ? "beep" : s}`))
  }
  if ((user?.timerVibrate ?? 1)) parts.push(t("timer.vibrate"))
  if ((user?.timerFlash ?? 0)) parts.push(t("timer.flash"))
  return parts.length > 0 ? parts.join(" · ") : t("common.off")
}

export const planScheduleSummary = (t: Translate, user?: User | null): string => {
  const s = user?.schedule
  if (!s || typeof s !== "object") return t("common.notSet")
  if (s.mode === "rotation") {
    return t("account.planRotationSummary", {
      count: (Array.isArray(s.rotation) ? s.rotation : []).length,
    })
  }
  const days = Object.values(s.fixed || {}).filter(Boolean).length
  return t("account.planFixedSummary", { count: days })
}

export const memeModeOptions = (t: Translate) => MEME_MODES.map((value: string) => ({
  value,
  label: t(`account.${MEME_MODE_LABEL_KEYS[value] || "memeOff"}`),
}))

// Theme picker options — each row is painted in the theme's own colors.
// We try explicit colors on the THEMES entry first, then fall back to
// `data-theme` (CSS-variable based theming).
export const themePickerOptions = (t: Translate) => THEMES.map((th) => {
  const bg = th.bg || th.preview?.bg || th.colors?.bg || th.previewBg
  const fg = th.fg || th.text || th.preview?.text || th.colors?.text || th.previewText
  return {
    value: th.id,
    label: t(`account.${th.nameKey}`),
    dataTheme: th.id,
    style: bg && fg ? { background: bg, color: fg, borderColor: fg } : undefined,
  }
})
