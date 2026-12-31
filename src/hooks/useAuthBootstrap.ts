// React
import { useCallback, useEffect, useState } from "react"

// Utils
import { fetchCsrfToken, fetchMe } from "../lib/index"
import { clearStoredLanguage } from "../utils/index"

import type { User } from "../types/index"

/** One-time session bootstrap; cookies are HttpOnly so we always ask the API. */
export const useAuthBootstrap = () => {
  // State
  const [authLoaded, setAuthLoaded] = useState(false)
  const [user, setUser] = useState<User | null>(null)

  // Actions
  const clearUser = useCallback(() => {
    setUser(null)
    clearStoredLanguage()
  }, [])

  // Hooks
  useEffect(() => {
    let alive = true
    const bootstrap = async () => {
      try {
        await fetchCsrfToken()
        if (!alive) return
        const { user: current } = await fetchMe()
        if (alive) setUser(current)
      } catch {
        if (alive) clearUser()
      } finally {
        if (alive) setAuthLoaded(true)
      }
    }
    bootstrap()

    // Any protected request that returns 401 invalidates the local UI session.
    const onAuthLost = () => clearUser()
    window.addEventListener("fitplan:auth-lost", onAuthLost)
    return () => {
      alive = false
      window.removeEventListener("fitplan:auth-lost", onAuthLost)
    }
  }, [clearUser])

  // Values
  const authenticated = Boolean(user)

  return { authLoaded, user, setUser, authenticated }
}
