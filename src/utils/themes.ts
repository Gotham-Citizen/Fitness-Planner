export interface ThemeOption {
  id: string
  /** i18n key for the theme's display name. */
  nameKey: string
  scheme: "dark" | "light"
  /** Optional explicit preview colours (unused today: `data-theme` drives the
   *  CSS variables). Kept so the picker can paint swatches without a lookup. */
  bg?: string
  fg?: string
  text?: string
  previewBg?: string
  previewText?: string
  preview?: { bg?: string; text?: string }
  colors?: { bg?: string; text?: string }
}

export const THEMES: ThemeOption[] = [
  { id: "dark", nameKey: "themeAzure", scheme: "dark" },
  { id: "light", nameKey: "themeEmber", scheme: "light" },
  { id: "forest", nameKey: "themeForest", scheme: "dark" },
  { id: "violet", nameKey: "themeViolet", scheme: "light" },
  { id: "rose", nameKey: "themeRose", scheme: "dark" },
  // 'iron' is the persisted id for Sakura Fields (localStorage + the account's
  // `theme` column); the palette itself is the light Sakura Fields scheme.
  { id: "iron", nameKey: "themeSakura", scheme: "light" },
]

export const DEFAULT_THEME = "dark"

export const THEME_STORAGE_KEY = "fitness-planner-theme"

export const isValidTheme = (id: string): boolean => THEMES.some((theme) => theme.id === id)

export const normalizeTheme = (id: string | null | undefined): string =>
  (isValidTheme(id ?? "") ? (id as string) : DEFAULT_THEME)

export const themeScheme = (id: string): "dark" | "light" =>
  THEMES.find((theme) => theme.id === id)?.scheme ?? "dark"

const systemTheme = (): string =>
  typeof window !== "undefined" && window.matchMedia?.("(prefers-color-scheme: light)").matches
    ? "light"
    : DEFAULT_THEME

// 读：没有/非法都回默认，不做任何迁移
export const loadStoredTheme = (): string =>
  normalizeTheme(localStorage.getItem(THEME_STORAGE_KEY) ?? systemTheme())

// 写：顺手 normalize，防止脏值落库
export const persistTheme = (id: string): void =>
  localStorage.setItem(THEME_STORAGE_KEY, normalizeTheme(id))
