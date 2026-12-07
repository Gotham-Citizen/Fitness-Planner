// How many movements a workout may hold. Bounds the progress bar and the index
// arithmetic in the session hook; presets are seeded with at most 30 exercises
// anyway.
export const MAX_EXERCISES = 200

export const clampIndex = (value: number, last: number) => (value < 0 ? 0 : value > last ? last : value)

// Reps are whole numbers. Keep the raw string while typing, then accept only
// digits on commit so partial input like "-" or "1e" never reaches the server.
export const parseRepsInput = (value: string | number | null | undefined): number | null => {
  const raw = String(value ?? "").trim()
  if (!/^\d+$/.test(raw)) return null
  const parsed = Number(raw)
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : null
}
