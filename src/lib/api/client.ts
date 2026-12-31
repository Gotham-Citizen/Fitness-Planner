import type { Exercise, User } from "../../types/index"

const API_BASE = process.env.NEXT_PUBLIC_API_BASE ?? ""
const REQUEST_TIMEOUT_MS = 15000

// Exposed for the Durable-Object websocket client. The API origin may be a
// different host in production, so the ws URL is derived from the same base.
export const getApiBase = (): string => API_BASE

export const realtimeWebSocketUrl = (room: string, ticket: string): string => {
  const configured = String(API_BASE || "").replace(/\/$/, "")
  const fallback = typeof window === "undefined" ? "" : `${window.location.protocol}//${window.location.host}`
  const base = configured || fallback
  const url = new URL("/api/realtime", base)
  url.protocol = url.protocol === "https:" ? "wss:" : "ws:"
  url.searchParams.set("room", room)
  url.searchParams.set("ticket", ticket)
  return url.toString()
}

// Session lives in an HttpOnly cookie. The CSRF token arrives in the auth
// response and is replayed as a header on every state-changing request.
let csrfToken: string | null = null

export const setCsrfToken = (token: unknown): void => {
  csrfToken = typeof token === "string" && token ? token : null
}

export const getCsrfToken = (): string | null => csrfToken

/**
 * A failed API call. Replaces the previous ad-hoc `error.status = …` property
 * assignments, so every branch that reads `err.code` or `err.incompleteIds`
 * reads a declared field instead of a string-keyed guess.
 */
/** Fields the API may send in an error body. Each one is checked at runtime. */
export type ApiErrorBody = {
  error?: string
  existing?: unknown
  code?: string
  incompleteCount?: number
  incompleteIds?: string[]
}

/** Keeps only the known error fields whose types match. Anything else is ignored. */
export const readErrorBody = (value: unknown): ApiErrorBody => {
  if (typeof value !== "object" || value === null) return {}
  const data = value as Record<string, unknown>
  const body: ApiErrorBody = {}
  if (typeof data.error === "string") body.error = data.error
  if (data.existing !== undefined) body.existing = data.existing
  if (typeof data.code === "string") body.code = data.code
  if (typeof data.incompleteCount === "number") body.incompleteCount = data.incompleteCount
  if (Array.isArray(data.incompleteIds) && data.incompleteIds.every((id) => typeof id === "string")) {
    body.incompleteIds = data.incompleteIds as string[]
  }
  return body
}

export class ApiError extends Error {
  readonly status: number
  readonly code?: string
  readonly existing?: unknown
  readonly incompleteCount?: number
  readonly incompleteIds?: string[]

  // A class constructor cannot be an arrow, so the repo's arrow-only rule is
  // waived here; the call sites and every method below are arrows/statements.
  // eslint-disable-next-line no-restricted-syntax
  constructor(message: string, init: {
    status?: number
    code?: string
    existing?: unknown
    incompleteCount?: number
    incompleteIds?: string[]
  } = {}) {
    super(message)
    this.name = "ApiError"
    this.status = init.status ?? 0
    if (init.code !== undefined) this.code = init.code
    if (init.existing !== undefined) this.existing = init.existing
    if (init.incompleteCount !== undefined) this.incompleteCount = init.incompleteCount
    if (init.incompleteIds !== undefined) this.incompleteIds = init.incompleteIds
  }
}

const isWrite = (method?: string): boolean =>
  ["POST", "PUT", "PATCH", "DELETE"].includes(String(method || "GET").toUpperCase())

export const authHeaders = (method?: string): Record<string, string> => {
  const headers: Record<string, string> = {}
  if (isWrite(method) && csrfToken) headers["X-CSRF-Token"] = csrfToken
  return headers
}

// Escape hatch: keys are probed before a parser validates the object.
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- unknown keys are probed here; Record<string, unknown> would only push unchecked casts onto every caller.
export const isObject = (value: unknown): value is Record<string, any> =>
  value !== null && typeof value === "object" && !Array.isArray(value)

// JSON boundaries are parsed once here: each parser checks the one field it
// cannot work without and returns the declared domain type, so every caller
// downstream reads a real `User` / `Exercise` instead of `any`.
export const parseUser = (value: unknown): User => {
  if (!isObject(value) || typeof value.id !== "string" || !value.id) {
    throw new Error("Invalid account response")
  }
  return value as User
}

export const parseExerciseCollection = (value: unknown): Exercise[] => {
  if (!Array.isArray(value)) throw new Error("Invalid exercise response")
  return value.filter((item): item is Exercise => isObject(item) && typeof item.id === "string")
}

export const notifyAuthLost = (path: string): void => {
  if (path.startsWith("/auth/login") || path.startsWith("/auth/signup")) return
  window.dispatchEvent(new CustomEvent("fitplan:auth-lost"))
}

export const request = async <T = unknown>(
  path: string,
  { method, body }: { method?: string; body?: unknown } = {},
  allowCsrfRetry = true,
): Promise<T> => {
  const headers = { ...authHeaders(method) }
  if (body) headers["Content-Type"] = "application/json"
  const signal = typeof AbortSignal.timeout === "function" ? AbortSignal.timeout(REQUEST_TIMEOUT_MS) : undefined
  let res: Response
  try {
    res = await fetch(`${API_BASE}/api${path}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
      credentials: "include",
      signal,
    })
  } catch (err) {
    const name = (err as { name?: string } | null)?.name
    if (name === "TimeoutError" || name === "AbortError") {
      throw new ApiError("Request timed out. Please try again.", { code: "TIMEOUT" })
    }
    throw err
  }
  if (!res.ok) {
    if (res.status === 401) notifyAuthLost(path)
    let message = `Request failed (${res.status})`
    let existing: unknown
    let code: string | undefined
    let incompleteCount: number | undefined
    let incompleteIds: string[] | undefined
    try {
      const data = readErrorBody(await res.json())
      if (data.error) message = data.error
      if (data.existing) existing = data.existing
      if (data.code) code = data.code
      if (data.incompleteCount !== undefined) incompleteCount = data.incompleteCount
      if (data.incompleteIds) incompleteIds = data.incompleteIds
    } catch {
      // keep default message
    }
    // The CSRF cookie may have been rotated by another tab or replaced by a
    // login response after this page cached its token. Resync once and replay
    // the original request instead of leaving the user stuck on a 403.
    if (res.status === 403 && message === "CSRF token missing or invalid"
      && allowCsrfRetry && path !== "/auth/csrf") {
      await refreshCsrfToken()
      return request<T>(path, { method, body }, false)
    }
    throw new ApiError(message, { status: res.status, existing, code, incompleteCount, incompleteIds })
  }
  return res.json()
}

// Coalesce concurrent bootstraps (React StrictMode double-invokes effects in
// dev) so two /auth/csrf calls cannot leave the in-memory token out of sync.
let csrfInFlight: Promise<unknown> | null = null

const requestCsrfToken = async (): Promise<string> => {
  const { csrfToken: token } = await request<{ csrfToken?: unknown }>("/auth/csrf")
  setCsrfToken(token)
  if (typeof token !== "string" || !token) throw new Error("Invalid CSRF response")
  return token
}

export const fetchCsrfToken = (): Promise<unknown> => {
  if (!csrfInFlight) {
    csrfInFlight = requestCsrfToken().finally(() => { csrfInFlight = null })
  }
  return csrfInFlight
}

// Unlike fetchCsrfToken this always performs a fresh request, used by the
// one-shot 403 recovery in request().
export const refreshCsrfToken = (): Promise<string> => requestCsrfToken()
