// Applies inline styles through the CSSOM (element.style.setProperty) instead
// of rendering a `style` attribute. Strict CSP (`style-src 'self'`) blocks
// parsed style attributes, but CSSOM style writes stay allowed.

import type { CSSProperties } from "react"

const UNITLESS = new Set([
  "animationIterationCount",
  "aspectRatio",
  "boxFlex",
  "boxFlexGroup",
  "boxOrdinalGroup",
  "columnCount",
  "columns",
  "fillOpacity",
  "flex",
  "flexGrow",
  "flexNegative",
  "flexOrder",
  "flexPositive",
  "flexShrink",
  "floodOpacity",
  "fontWeight",
  "gridArea",
  "gridColumn",
  "gridColumnEnd",
  "gridColumnSpan",
  "gridColumnStart",
  "gridRow",
  "gridRowEnd",
  "gridRowSpan",
  "gridRowStart",
  "lineClamp",
  "lineHeight",
  "opacity",
  "order",
  "orphans",
  "stopOpacity",
  "strokeDasharray",
  "strokeDashoffset",
  "strokeMiterlimit",
  "strokeOpacity",
  "strokeWidth",
  "tabSize",
  "widows",
  "zIndex",
  "zoom",
])

const kebab = (key: string): string => key.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`)

const applied = new WeakMap<Element, Record<string, string | number>>()

/** Write a React-style style object to an element without a `style` attribute. */
export const applyCssStyle = (el: Element | null | undefined, style?: CSSProperties | null): void => {
  if (!el || !(el as HTMLElement).style) return
  const css = (el as HTMLElement).style
  const prev = applied.get(el) ?? {}
  const next: Record<string, string | number> = {}
  if (style) {
    for (const [key, raw] of Object.entries(style)) {
      if (raw == null) continue
      next[key] = raw as string | number
      if (key.startsWith("--")) {
        css.setProperty(key, String(raw))
      } else if (typeof raw === "number" && raw !== 0 && !UNITLESS.has(key)) {
        css.setProperty(kebab(key), `${raw}px`)
      } else {
        css.setProperty(kebab(key), String(raw))
      }
    }
  }
  for (const key of Object.keys(prev)) {
    if (key in next) continue
    if (key.startsWith("--")) css.removeProperty(key)
    else css.removeProperty(kebab(key))
  }
  applied.set(el, next)
}
