import { parseUser, refreshCsrfToken, request, setCsrfToken } from "./client"

import type { User } from "../../types/index"

/** Fields a profile update may send; absent keys are left untouched. */
export type ProfilePatch = {
  email?: string
  gender?: string | null
  name?: string | null
  bodyweight?: number | null
  bodyweightUnit?: string
  unit?: string
  effortScale?: string
  timerSound?: string
  timerPlaySound?: boolean
  timerVibrate?: boolean
  timerFlash?: boolean
  showMuscleBubbles?: number
  memeMode?: string
  theme?: string
  language?: string
  schedule?: unknown
}

/**
 * @param {string} email
 * @param {string} password
 * @param {string|null} [gender]
 * @param {string|null} [name]
 * @param {string|null} [language]
 * @param {object|null} [questionnaire]
 * @param {number|null} [bodyweight]
 * @param {string} [bodyweightUnit]
 * @param {string} [memeMode]
 */
export const signup = async (
  email: string,
  password: string,
  gender: string | null = null,
  name: string | null = null,
  language: string | null = null,
  questionnaire: unknown = null,
  bodyweight: number | null = null,
  bodyweightUnit = "kg",
  memeMode = "off",
) => {
  const data = await request<{ user?: unknown; csrfToken?: unknown }>("/auth/signup", { method: "POST", body: { email, password, gender, name, language, questionnaire, bodyweight, bodyweightUnit, memeMode } })
  setCsrfToken(data.csrfToken)
  return { user: parseUser(data.user) }
}

export const login = async (email: string, password: string) => {
  const data = await request<{ user?: unknown; csrfToken?: unknown }>("/auth/login", { method: "POST", body: { email, password } })
  setCsrfToken(data.csrfToken)
  return { user: parseUser(data.user) }
}

export const logout = async () => {
  try {
    await request("/auth/logout", { method: "POST" })
  } finally {
    // Logout clears the CSRF cookie. Refresh it immediately so the next login
    // does not hit a one-shot 403 before request()'s CSRF retry kicks in.
    setCsrfToken(null)
    await refreshCsrfToken()
  }
}

export const fetchMe = async () => {
  const data = await request<{ user?: unknown }>("/auth/me")
  return { user: parseUser(data.user) }
}

export const updateProfile = ({
  email,
  gender,
  name,
  bodyweight,
  bodyweightUnit,
  unit,
  effortScale,
  timerSound,
  timerPlaySound,
  timerVibrate,
  timerFlash,
  showMuscleBubbles,
  memeMode,
  theme,
  language,
  schedule,
}: ProfilePatch = {}) => {
  const body: Record<string, unknown> = {}
  if (email !== undefined) body.email = email
  if (gender !== undefined) body.gender = gender
  if (name !== undefined) body.name = name
  if (bodyweight !== undefined) body.bodyweight = bodyweight
  if (bodyweightUnit !== undefined) body.bodyweightUnit = bodyweightUnit
  if (unit !== undefined) body.unit = unit
  if (effortScale !== undefined) body.effortScale = effortScale
  if (timerSound !== undefined) body.timerSound = timerSound
  if (timerPlaySound !== undefined) body.timerPlaySound = timerPlaySound
  if (timerVibrate !== undefined) body.timerVibrate = timerVibrate
  if (timerFlash !== undefined) body.timerFlash = timerFlash
  if (showMuscleBubbles !== undefined) body.showMuscleBubbles = showMuscleBubbles
  if (memeMode !== undefined) body.memeMode = memeMode
  if (theme !== undefined) body.theme = theme
  if (language !== undefined) body.language = language
  if (schedule !== undefined) body.schedule = schedule
  return request<{ user?: User }>("/auth/profile", { method: "PUT", body })
}

// Save (or re-save) the registration questionnaire answers.
export const saveQuestionnaire = (answers: unknown) =>
  request<{ user?: User }>("/auth/questionnaire", { method: "PUT", body: { answers } })

export const deleteAccount = () =>
  request("/auth/me", { method: "DELETE" })
