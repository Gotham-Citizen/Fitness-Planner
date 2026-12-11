/* Must stay in sync with RestTimePicker.css (--rtd-item-h / --rtd-width). */
export const ITEM_HEIGHT = 44
export const DEFAULT_VISIBLE_ITEMS = 5
export const LIST_HEIGHT = ITEM_HEIGHT * DEFAULT_VISIBLE_ITEMS

/* picker chrome: 4px padding top/bottom + 1px border top/bottom */
export const PICKER_CHROME = 10
export const POPOVER_GAP = 8
export const POPOVER_WIDTH = 132
export const EDGE_MARGIN = 8

/* Sheet mode reserves roughly this much vertical space for the grabber,
   title, top/bottom padding, and the safe area. Used to derive a matching
   wheel row count from 50vh. */
export const SHEET_CHROME = 76

export const clamp = (n: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, n))

/** Index of the value closest to `raw`; 0 when `raw` is not a number. */
export const nearestIndex = (values: readonly number[], raw: unknown): number => {
  const target = Number(raw)
  if (!Number.isFinite(target)) return 0
  let best = 0
  let bestDiff = Infinity
  for (let i = 0; i < values.length; i += 1) {
    const diff = Math.abs(values[i] - target)
    if (diff < bestDiff) {
      bestDiff = diff
      best = i
    }
  }
  return best
}

/** The wheel's selectable values: every step from `min` up to `max`. */
export const buildValues = (min: number, max: number, step: number): number[] => {
  const safeStep = Math.max(1, Math.round(step))
  const out: number[] = []
  for (let v = Math.ceil(min / safeStep) * safeStep; v <= max; v += safeStep) out.push(v)
  if (out.length === 0) out.push(min)
  return out
}
