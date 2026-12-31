import { NextResponse } from "next/server"
import type { NextRequest } from "next/server"

// NEXT_PUBLIC_API_BASE is inlined at build time by vinext.
const apiOrigin = String(process.env.NEXT_PUBLIC_API_BASE ?? "")
  .trim()
  .replace(/\/$/, "")

const wsOrigin = apiOrigin.startsWith("https://")
  ? `wss://${apiOrigin.slice("https://".length)}`
  : apiOrigin.startsWith("http://")
    ? `ws://${apiOrigin.slice("http://".length)}`
    : ""

const securityHeaders: Record<string, string> = {
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
}

const contentSecurityPolicy = (nonce: string): string => {
  const connect = ["'self'", apiOrigin, wsOrigin].filter(Boolean).join(" ")
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'`,
    `style-src 'self' 'nonce-${nonce}'`,
    "font-src 'self'",
    "img-src 'self' data: blob: https:",
    `connect-src ${connect}`,
    "object-src 'none'",
    "base-uri 'none'",
    "frame-ancestors 'none'",
    "form-action 'self'",
  ].join("; ")
}

/**
 * Security headers for the rendered page. The strict nonce CSP runs only in
 * production: the dev server needs inline scripts for HMR and React Refresh.
 * vinext copies the nonce from the request CSP header onto every script it
 * emits, so the React hydration payload stays allowed.
 */
export const proxy = (request: NextRequest) => {
  const nonce = process.env.NODE_ENV === "production" ? btoa(crypto.randomUUID()) : null
  const csp = nonce ? contentSecurityPolicy(nonce) : null
  const requestHeaders = nonce ? new Headers(request.headers) : null
  if (requestHeaders && csp) requestHeaders.set("Content-Security-Policy", csp)
  const response = NextResponse.next(requestHeaders ? { request: { headers: requestHeaders } } : undefined)
  if (csp) response.headers.set("Content-Security-Policy", csp)
  for (const [key, value] of Object.entries(securityHeaders)) response.headers.set(key, value)
  return response
}

export const config = {
  // Every page route gets the headers, including routes added later. Only the
  // static files are skipped: they are served from public/_headers and have no
  // HTML to secure. An invalid pattern makes vinext run the proxy on all paths,
  // so this list can never open a gap.
  matcher: [
    "/((?!_next/static|_next/image|fonts/|images/|equipment/|icons/|comparisons/|favicon\\.svg|icons\\.svg|frame-guard\\.js|_headers).*)",
  ],
}
