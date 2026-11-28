// React
import { useEffect } from "react"

// Utils
import { normalizeLang, persistLanguage, storedLanguage } from "../utils/index.js"

/**
 * Keeps i18next, <html lang> and the account-language cache in step. Guests
 * follow the browser; only a signed-in account persists its choice.
 */
export const useAppLanguage = ({ user, i18n }) => {
  useEffect(() => {
    const next = normalizeLang(user?.language || storedLanguage())
    if (normalizeLang(i18n.language) !== next) {
      i18n.changeLanguage(next)
      document.documentElement.lang = next
      // Only a signed-in account caches its language — guests always follow
      // the browser (clearStoredLanguage on logout resets to it).
      if (user?.language) persistLanguage(next)
    }
  }, [user?.language, i18n])
}
