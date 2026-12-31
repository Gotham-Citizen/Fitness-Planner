// React
import { useCallback, useEffect, useLayoutEffect, useRef } from "react"

// Utils
import { applyCssStyle } from "../../../utils/index"
import { prefersReducedMotion } from "../../../utils/motion"

// First the highlight stretches to span the old and the new slot, then it
// contracts onto the new one with an overshooting curve. The stretch has to
// finish on its own before the landing starts, otherwise the two phases blend
// into a plain slide and the rubber never reads.
//
// Both curves are inline plain cubic-beziers: the stylesheet's --tab-spring is a
// `linear()` easing, and a browser without it drops the whole transition.
const STRETCH_MS = 190
const STRETCH_EASE = "cubic-bezier(0.23, 1, 0.32, 1)"
const LAND_MS = 400
const LAND_EASE = "cubic-bezier(0.34, 1.4, 0.64, 1)"

/**
 * The selected pill behind a `.seg` control's buttons. Render it as the first
 * child of the `.seg` element, next to the buttons:
 *
 *   <div className="seg" style={{ "--n": count, "--i": index }}>…</div>
 *
 * The pill is positioned from the selected button's measured box rather than
 * from a `100% / n` guess, so it stays exactly under its label whatever the
 * track width, the number of tabs or how their labels wrap. A switch stretches
 * it across both slots and springs it into place.
 */
export const SegSelection = ({ index = 0, count = 2 }) => {
  const ref = useRef<HTMLSpanElement | null>(null)
  const boxRef = useRef<{ x: number; w: number } | null>(null)
  const timerRef = useRef(0)
  // True from the start of the stretch until the landing is painted.
  const tweenRef = useRef(false)

  // Write the box straight to the element: the pill must land on the pixel the
  // button occupies, and that should never wait for a React render.
  const paint = useCallback((x: number, width: number, transition: string) => {
    const el = ref.current!
    el.style.transition = transition
    el.style.setProperty("--seg-x", `${x}px`)
    el.style.setProperty("--seg-w", `${width}px`)
  }, [])

  // The selected button's box in the track's padding box (the box the pill is
  // absolutely positioned against).
  const measure = useCallback((): { x: number; w: number } | null => {
    const track = ref.current!.parentElement!
    const button = track.querySelectorAll("button")[index]
    if (!button) return null
    const t = track.getBoundingClientRect()
    const b = button.getBoundingClientRect()
    // A hidden pane measures 0: painting that would collapse the pill and it
    // would stay collapsed (nothing left to compare against). Keep the last
    // usable box instead; the observer re-measures when the track is back.
    if (b.width < 1) return null
    // The track can sit under a scale transform while the page-turn surface
    // stretches (SwipeTabs). getBoundingClientRect reports the transformed
    // box, so undo the ancestor scale with the track's layout width; otherwise
    // a pill measured mid-swipe stays too narrow after the gesture ends.
    const scaleX = track.offsetWidth > 0 ? t.width / track.offsetWidth : 1
    return { x: (b.left - t.left) / scaleX - track.clientLeft, w: b.width / scaleX }
  }, [index])

  useLayoutEffect(() => {
    const next = measure()
    if (!next) return undefined
    const prev = boxRef.current
    boxRef.current = next

    if (!prev || Math.abs(prev.x - next.x) < 0.5) {
      window.clearTimeout(timerRef.current)
      tweenRef.current = false
      paint(next.x, next.w, "none")
      return undefined
    }
    if (prefersReducedMotion()) {
      window.clearTimeout(timerRef.current)
      tweenRef.current = false
      paint(next.x, next.w, "none")
      return undefined
    }

    // 1) Bulge across both slots, so the pill bridges the gap. The pill is
    // placed by `transform` and sized by `width` (both driven by --seg-x and
    // --seg-w), so those are the two properties that have to tween: `left`
    // stays 0 and nothing would move.
    const left = Math.min(prev.x, next.x)
    const right = Math.max(prev.x + prev.w, next.x + next.w)
    tweenRef.current = true
    paint(left, right - left, `transform ${STRETCH_MS}ms ${STRETCH_EASE}, width ${STRETCH_MS}ms ${STRETCH_EASE}`)

    // 2) Contract onto the new slot; the overshoot is the rubber landing. The
    // target is measured again here: the mode switch also re-lays the page, and
    // the slot can shift a few pixels between the stretch and the landing.
    window.clearTimeout(timerRef.current)
    timerRef.current = window.setTimeout(() => {
      const latest = measure() || next
      boxRef.current = latest
      paint(latest.x, latest.w, `transform ${LAND_MS}ms ${LAND_EASE}, width ${LAND_MS}ms ${LAND_EASE}`)
      tweenRef.current = false
    }, STRETCH_MS)
    return () => window.clearTimeout(timerRef.current)
  }, [measure, paint])

  // Labels re-wrap on resize (and on a font swap), which moves every slot: keep
  // the pill on the selected one without animating. A resize that leaves the
  // selected slot where it was has to be ignored outright — the track also
  // resizes when the page's scrollbar appears, and repainting there landed in
  // the same frame as the stretch, cancelling it before it was seen.
  useEffect(() => {
    const track = ref.current?.parentElement
    if (!track || typeof ResizeObserver !== "function") return undefined
    const observer = new ResizeObserver(() => {
      // A tween re-measures before it lands; reacting here as well would
      // repaint with no transition and cut the stretch short.
      if (tweenRef.current) return
      const next = measure()
      if (!next) return
      const prev = boxRef.current
      if (prev && Math.abs(prev.x - next.x) < 0.5 && Math.abs(prev.w - next.w) < 0.5) return
      boxRef.current = next
      window.clearTimeout(timerRef.current)
      paint(next.x, next.w, "none")
    })
    observer.observe(track)
    return () => observer.disconnect()
  }, [measure, paint])

  useEffect(() => () => window.clearTimeout(timerRef.current), [])

  return (
    <span
      ref={(el) => {
        ref.current = el
        applyCssStyle(el, { "--n": count, "--i": index })
      }}
      className="seg-sel"
      aria-hidden="true"
    />
  )
}
