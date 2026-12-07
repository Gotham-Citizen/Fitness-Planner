// Safe localStorage JSON helpers (quota/private-mode errors swallowed).
// `validate`, when given, receives the parsed value and must return the value
// to use (falling back itself when the shape is wrong).

export const loadJsonKey = <T>(key: string, fallback: T, validate?: (value: unknown) => T): T => {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return fallback
    const parsed: unknown = JSON.parse(raw)
    if (validate) return validate(parsed)
    return (parsed as T | null | undefined) ?? fallback
  } catch {
    return fallback
  }
}

export const saveJsonKey = (key: string, value: unknown): void => {
  try {
    localStorage.setItem(key, JSON.stringify(value ?? {}))
  } catch {
    // ignore quota errors
  }
}
