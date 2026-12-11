// React
import { useEffect, useState } from "react"

// Utils
import { isValidTheme, loadStoredTheme, persistTheme, THEMES, themeScheme } from "../utils/index"

/** Owns the active theme and mirrors it onto <html> for CSS and persistence. */
export const useAppTheme = () => {
  // State
  const [theme, setTheme] = useState(loadStoredTheme)

  useEffect(() => {
    const root = document.documentElement
    root.dataset.theme = theme
    // Light-themed components read this to adapt their colors.
    root.dataset.scheme = themeScheme(theme)
    // Keep the browser chrome in sync with the active palette.
    const themeColorMeta = document.querySelector('meta[name="theme-color"]')
    if (themeColorMeta) {
      themeColorMeta.setAttribute("content", getComputedStyle(root).getPropertyValue("--bg").trim())
    }
    persistTheme(theme)
  }, [theme])

  // Actions
  const handlePickTheme = (next: string) => {
    if (isValidTheme(next)) setTheme(next)
  }

  const handleToggleTheme = () => {
    const i = THEMES.findIndex((x) => x.id === theme)
    setTheme(THEMES[(i + 1) % THEMES.length].id)
  }

  return { theme, setTheme, handlePickTheme, handleToggleTheme }
}
