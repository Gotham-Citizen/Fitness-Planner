// Libraries
import { cookies, headers } from "next/headers"

// React
import type { ReactNode } from "react"

const HTML_LANG: Record<string, string> = { en: "en", zh: "zh-CN", es: "es" }

const normalize = (raw?: string | null): string => {
  const v = String(raw || "").toLowerCase()
  if (v.startsWith("zh")) return "zh"
  if (v.startsWith("es")) return "es"
  return "en"
}

// The account language is cached in the `fitplan-lang` cookie by
// persistLanguage; guests fall back to the browser's Accept-Language.
const initialLanguage = async (): Promise<string> => {
  const cookieLang = (await cookies()).get("fitplan-lang")?.value
  if (cookieLang) return normalize(cookieLang)
  const accept = (await headers()).get("accept-language") || ""
  const tags = accept.split(",").map((part) => part.trim().split(";")[0])
  for (const tag of tags) {
    if (/^(zh|es|en)/i.test(tag)) return normalize(tag)
  }
  return "en"
}

const RootLayout = async ({ children }: { children: ReactNode }) => {
  const lang = HTML_LANG[await initialLanguage()] ?? "en"
  return (
    <html lang={lang} suppressHydrationWarning>
      <head>
        {/* These two files are also the @font-face sources in src/styles/fonts.css,
            which references them as root-absolute /fonts/…; the preloads must use
            the same URL or the browser fetches each face twice. */}
        <meta name="description" content="Plan workouts, track sessions, and follow your recovery with a geometric fitness planner." />
        <meta name="theme-color" content="#0f1115" />
        <link rel="preload" href="/fonts/plus-jakarta-sans-latin.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        <link rel="preload" href="/fonts/sora-latin.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
        <link rel="alternate icon" href="/favicon.svg" />
        <title>Fitness Planner — Geometric Workout Tracker</title>
      </head>
      <body>{children}</body>
    </html>
  )
}

export default RootLayout
