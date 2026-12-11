export const GENDERS = ['male', 'female', 'other']

export const MAX_WEIGHT = 1500

export function isValidEmail(email: unknown): boolean {
  return typeof email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
}

/** Finite positive number below the sanity cap (default covers both kg and lbs). */
export function isPositiveNumber(n: unknown, max: number = MAX_WEIGHT): boolean {
  return typeof n === 'number' && Number.isFinite(n) && n > 0 && n < max
}
