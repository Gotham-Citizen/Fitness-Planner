// React
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"

import type { KeyboardEvent as ReactKeyboardEvent } from "react"

// Components
import { advance, ARROW_KEYS, restState, SIZES, type SpringState,toItem } from "./jellyRadioModel"

/** One option as the caller passes it; `toItem` normalizes it. */
export type JellyChipInput = Parameters<typeof toItem>[0]

/** Knobs for the chip spring engine. */
export type UseJellyChipsArgs = {
  items?: readonly JellyChipInput[] | null
  value?: unknown
  defaultValue?: unknown
  onChange?: (value: unknown, index: number) => void
  disabled?: boolean
  allowDeselect?: boolean
  swell?: number
  barge?: number
  shrink?: number
  jelly?: number
  bounce?: number
  stagger?: number
  stiffness?: number
  size?: keyof typeof SIZES
  gap?: number
}

/**
 * Spring engine for the jelly radio.
 *
 * Each chip integrates a spring per axis and writes its own transform, so no
 * React render happens per frame. The chosen chip grows and pushes its
 * neighbours aside; the rest step back. External value changes, mounts and
 * reduced motion jump straight to the target.
 */
export const useJellyChips = ({
  items,
  value,
  defaultValue,
  onChange,
  // Defaults mirror JellyRadio's, so the engine always has numbers to read.
  disabled = false,
  allowDeselect = false,
  swell = 0.2,
  barge = 6,
  shrink = 0.05,
  jelly = 1,
  bounce = 0.25,
  stagger = 22,
  stiffness = 580,
  size = "md",
  gap = 8,
}: UseJellyChipsArgs) => {
  const list = useMemo(() => (Array.isArray(items) ? items : []).map(toItem), [items])
  const isControlled = value !== undefined
  const [inner, setInner] = useState(defaultValue)
  const current = isControlled ? value : inner
  // -1 = nothing chosen (a cleared filter): every chip sits at rest.
  const at = list.findIndex((item) => Object.is(item.value, current))

  const reduceMotion = useRef(false)
  const groupRef = useRef<HTMLDivElement | null>(null)
  const chipRefs = useRef<(HTMLButtonElement | null)[]>([])
  const statesRef = useRef<(SpringState | undefined)[]>([])
  const widthsRef = useRef<number[]>([])
  const frameRef = useRef(0)
  const lastRef = useRef(0)
  const appliedRef = useRef(at)

  // Live knobs for the engine, which runs outside React. Refreshed before the
  // settle effect below, so the first measurement already sees them.
  const cfg = useRef({ swell, barge, shrink, jelly, bounce, stagger, stiffness, allowDeselect })
  useLayoutEffect(() => {
    cfg.current = { swell, barge, shrink, jelly, bounce, stagger, stiffness, allowDeselect }
  }, [swell, barge, shrink, jelly, bounce, stagger, stiffness, allowDeselect])

  const [chipHeight, fontSize, padX] = SIZES[size]

  const write = useCallback((i: number) => {
    const el = chipRefs.current[i]
    const st = statesRef.current[i]
    if (!el || !st) return
    el.style.transform = `translateX(${st.x.toFixed(3)}px) scale(${st.sx.toFixed(4)}, ${st.sy.toFixed(4)})`
  }, [])

  const stateFor = useCallback((i: number): SpringState => {
    const existing = statesRef.current[i]
    if (existing) return existing
    const created = restState()
    statesRef.current[i] = created
    return created
  }, [])

  /* Point every chip at its new geometry: the chosen one grows and pushes the
     rest away, the others step back. `instant` jumps (mount, reduced motion,
     external value changes). */
  const apply = useCallback((sel: number, instant: boolean) => {
    const C = cfg.current
    const now = performance.now()
    const push = sel === -1 ? 0 : ((widthsRef.current[sel] ?? 0) * C.swell) / 2 + C.barge
    const count = list.length
    for (let i = 0; i < count; i += 1) {
      const st = stateFor(i)
      const on = i === sel
      const far = sel === -1 ? 0 : Math.abs(i - sel)
      const dir = Math.sign(i - sel) // 0 when nothing is chosen
      const targetX = dir * push
      const targetScale = on ? 1 + C.swell : (sel === -1 ? 1 : 1 - C.shrink)
      if (instant || reduceMotion.current) {
        st.x = st.target_x = targetX
        st.sx = st.target_sx = targetScale
        st.sy = st.target_sy = targetScale
        st.v_x = st.v_sx = st.v_sy = 0
        st.start_x = st.start_sx = st.start_sy = 0
        write(i)
        continue
      }
      const j = C.jelly
      const k = C.stiffness * (1 - 0.12 * Math.min(far, 3))
      const delay = (far * C.stagger) / 1000
      // Translation: one stiff spring.
      st.target_x = targetX
      st.k_x = k
      st.m_x = 0.9
      st.c_x = 2 * Math.sqrt(k * st.m_x) * (1 - C.bounce)
      st.start_x = now + delay * 1000
      // Width springs a little stiffer than height, so the chip squashes on the
      // way to its new size instead of scaling uniformly.
      const kx = k * (1 + 0.24 * j)
      st.target_sx = targetScale
      st.k_sx = kx
      st.m_sx = 0.9 - 0.1 * j
      st.c_sx = 2 * Math.sqrt(kx * st.m_sx) * (1 - Math.min(0.85, C.bounce + 0.3 * j))
      st.start_sx = now + delay * 1000
      const ky = k * (1 - 0.14 * j)
      st.target_sy = targetScale
      st.k_sy = ky
      st.m_sy = 0.9 + 0.05 * j
      st.c_sy = 2 * Math.sqrt(ky * st.m_sy) * (1 - C.bounce)
      st.start_sy = now + (delay + 0.05 * j) * 1000
    }
    // Nothing to animate when everything was written directly.
    if (!instant && !reduceMotion.current && !frameRef.current) {
      const tick = (frameNow: number) => {
        const dt = Math.min(0.064, Math.max(0.001, (frameNow - lastRef.current) / 1000))
        lastRef.current = frameNow
        let moving = false
        for (let i = 0; i < count; i += 1) {
          const st = statesRef.current[i]
          if (!st) continue
          const mx = advance(st, "x", dt, frameNow)
          const msx = advance(st, "sx", dt, frameNow)
          const msy = advance(st, "sy", dt, frameNow)
          if (mx || msx || msy) moving = true
          write(i)
        }
        frameRef.current = moving ? requestAnimationFrame(tick) : 0
      }
      lastRef.current = now
      frameRef.current = requestAnimationFrame(tick)
    }
  }, [list.length, stateFor, write])

  const measure = useCallback(() => {
    const group = groupRef.current
    if (!group) return
    widthsRef.current = chipRefs.current.map((el) => el?.offsetWidth ?? 0)
    const chipH = chipRefs.current[0]?.offsetHeight ?? 0
    const maxW = Math.max(0, ...widthsRef.current)
    // Reserve room for the grown chip so the row never clips it.
    group.style.setProperty("--jr-pad-x", `${Math.ceil((maxW * cfg.current.swell * 1.3) / 2 + cfg.current.barge) + 2}px`)
    group.style.setProperty("--jr-pad-y", `${Math.ceil((chipH * cfg.current.swell) / 2) + 2}px`)
  }, [])

  // Mount + layout changes (options, size, language, fonts) re-measure and
  // settle instantly.
  const itemsKey = list.map((item) => String(item.value)).join("|")
  useLayoutEffect(() => {
    const settle = () => {
      measure()
      apply(appliedRef.current, true)
    }
    settle()
    const observer = typeof ResizeObserver === "function" ? new ResizeObserver(settle) : null
    if (observer && groupRef.current) observer.observe(groupRef.current)
    document.fonts?.ready.then(settle)
    return () => observer?.disconnect()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [itemsKey, size, gap, swell, barge, shrink, measure])

  // An outside change (reset, restored filter, another entry point) lands
  // instantly, so the highlight always matches the real state.
  useEffect(() => {
    if (appliedRef.current === at) return
    appliedRef.current = at
    apply(at, true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [at])

  useEffect(() => {
    reduceMotion.current = typeof window.matchMedia === "function"
      && window.matchMedia("(prefers-reduced-motion: reduce)").matches
  }, [])

  useEffect(() => () => {
    if (frameRef.current) cancelAnimationFrame(frameRef.current)
    frameRef.current = 0
  }, [])

  const commit = useCallback((i: number, instant: boolean) => {
    const C = cfg.current
    if (disabled) return
    if (i === at || !list[i]) {
      // Tapping the active chip clears a nullable filter.
      if (i === at && i >= 0 && C.allowDeselect) {
        appliedRef.current = -1
        apply(-1, instant)
        if (!isControlled) setInner(null)
        onChange?.(null, -1)
      }
      return
    }
    if (list[i].disabled) return
    appliedRef.current = i
    apply(i, instant)
    if (!isControlled) setInner(list[i].value)
    onChange?.(list[i].value, i)
  }, [apply, at, disabled, isControlled, list, onChange])

  const stepFrom = (from: number, dir: number) => {
    const n = list.length
    let j = from
    for (let tries = 0; tries < n; tries += 1) {
      j = (j + dir + n) % n
      if (!list[j].disabled) return j
    }
    return from
  }

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>, i: number) => {
    if (!ARROW_KEYS.includes(event.key)) return
    let next: number | null = null
    if (event.key === "ArrowRight" || event.key === "ArrowDown") next = stepFrom(i, 1)
    else if (event.key === "ArrowLeft" || event.key === "ArrowUp") next = stepFrom(i, -1)
    else if (event.key === "Home") next = stepFrom(-1, 1)
    else if (event.key === "End") next = stepFrom(list.length, -1)
    if (next === null) return
    event.preventDefault()
    commit(next, true)
    chipRefs.current[next]?.focus()
  }

  return { list, at, groupRef, chipRefs, chipHeight, fontSize, padX, commit, handleKeyDown }
}
