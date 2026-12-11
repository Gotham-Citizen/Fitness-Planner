import { useEffect, useState } from "react"

const readMatches = (query: string): boolean => (
  typeof window !== "undefined" && typeof window.matchMedia === "function"
    ? window.matchMedia(query).matches
    : false
)

/**
 * Subscribe to a CSS media query. The first value is read synchronously in
 * the browser so the initial render already matches the viewport (no flash
 * of the wrong layout when a breakpoint switches a component).
 */
export const useMediaQuery = (query: string): boolean => {
  const [matches, setMatches] = useState(() => readMatches(query))

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return undefined
    const mql = window.matchMedia(query)
    const onChange = (event: MediaQueryListEvent) => setMatches(event.matches)
    if (typeof mql.addEventListener === "function") {
      mql.addEventListener("change", onChange)
      return () => mql.removeEventListener("change", onChange)
    }
    // Safari < 14 fallback
    mql.addListener(onChange)
    return () => mql.removeListener(onChange)
  }, [query])

  // Sync when query changes; state initializer covers first client render.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- resync on query identity change
    setMatches(readMatches(query))
  }, [query])

  return matches
}
