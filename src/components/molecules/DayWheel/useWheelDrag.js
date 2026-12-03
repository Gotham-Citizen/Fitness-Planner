import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react"

// Tuning constants. ITEM_HEIGHT must stay in sync with --day-wheel-item-h
// in DayWheel.css.
const ITEM_HEIGHT = 44
const FRICTION = 0.94
const MIN_VELOCITY = 0.02
const MAX_VELOCITY = 3
const TAP_SLOP = 6
const SAMPLE_MS = 90
const SNAP_MS = 180
const VIBRATE_MS = 8
const VIBRATE_THROTTLE_MS = 45

const clamp = (value, min, max) => Math.min(max, Math.max(min, value))

const easeOutCubic = (t) => 1 - ((1 - t) ** 3)

const prefersReducedMotion = () => (
  typeof window !== "undefined"
  && typeof window.matchMedia === "function"
  && window.matchMedia("(prefers-reduced-motion: reduce)").matches
)

// Haptics live at module scope: one guarded helper shared by the wheel, with
// a clock that throttles ticks so momentum cannot buzz continuously. Kept out
// of the hook body so no drag callback depends on a render-scoped ref.
let lastVibrateAt = 0

const vibrateNow = () => {
  if (typeof navigator === "undefined" || typeof navigator.vibrate !== "function") return
  try {
    navigator.vibrate(VIBRATE_MS)
  } catch {
    // Some browsers expose vibrate but reject calls outside a user gesture.
  }
}

const vibrateTick = () => {
  const now = performance.now()
  if (now - lastVibrateAt < VIBRATE_THROTTLE_MS) return
  lastVibrateAt = now
  vibrateNow()
}

/**
 * Pointer drag + momentum + snap for a vertical, transform-based wheel.
 * The track is translated by `offset`; padding in CSS centres the first and
 * last item. Returns the viewport/track refs, the nearest index for the
 * highlight, and the pointer/keyboard handlers.
 */
export const useWheelDrag = ({ count, valueIndex, onCommit, disabled = false }) => {
  const viewportRef = useRef(null)
  const trackRef = useRef(null)
  const offsetRef = useRef(0)
  const rafRef = useRef(0)
  const gestureRef = useRef(null)
  const samplesRef = useRef([])
  const activeRef = useRef(0)
  const commitRef = useRef(onCommit)
  const valueRef = useRef(valueIndex)
  const [activeIndex, setActiveIndex] = useState(() => clamp(valueIndex, 0, Math.max(0, count - 1)))
  const [dragging, setDragging] = useState(false)

  const maxOffset = Math.max(0, (count - 1) * ITEM_HEIGHT)

  // Keep callback/value refs current without reading refs during render.
  useLayoutEffect(() => {
    commitRef.current = onCommit
    valueRef.current = valueIndex
  })

  const applyOffset = useCallback((next) => {
    const offset = clamp(next, 0, maxOffset)
    offsetRef.current = offset
    if (trackRef.current) {
      trackRef.current.style.transform = `translate3d(0, ${-offset}px, 0)`
    }
  }, [maxOffset])

  const cancelAnimation = useCallback(() => {
    if (!rafRef.current) return
    cancelAnimationFrame(rafRef.current)
    rafRef.current = 0
  }, [])

  const setActiveFromOffset = useCallback((notify = false) => {
    if (count <= 0) return
    const next = clamp(Math.round(offsetRef.current / ITEM_HEIGHT), 0, count - 1)
    if (next === activeRef.current) return
    activeRef.current = next
    setActiveIndex(next)
    if (!notify) return
    // Momentum can cross several rows per frame; vibrateTick throttles the buzz.
    vibrateTick()
  }, [count])

  const commit = useCallback((index) => {
    if (index === valueRef.current) return
    valueRef.current = index
    commitRef.current?.(index)
  }, [])

  const animateTo = useCallback((targetOffset, commitIndex = null) => {
    cancelAnimation()
    const startOffset = offsetRef.current
    const delta = targetOffset - startOffset
    if (Math.abs(delta) < 0.5 || prefersReducedMotion()) {
      applyOffset(targetOffset)
      setActiveFromOffset()
      if (commitIndex != null) commit(commitIndex)
      return
    }
    const startTime = performance.now()
    const step = (now) => {
      const progress = Math.min(1, (now - startTime) / SNAP_MS)
      applyOffset(startOffset + delta * easeOutCubic(progress))
      setActiveFromOffset()
      if (progress < 1) {
        rafRef.current = requestAnimationFrame(step)
      } else {
        rafRef.current = 0
        if (commitIndex != null) commit(commitIndex)
      }
    }
    rafRef.current = requestAnimationFrame(step)
  }, [applyOffset, cancelAnimation, commit, setActiveFromOffset])

  const startMomentum = useCallback((initialVelocity) => {
    if (prefersReducedMotion()) {
      const index = clamp(Math.round(offsetRef.current / ITEM_HEIGHT), 0, count - 1)
      animateTo(index * ITEM_HEIGHT, index)
      return
    }
    let velocity = clamp(initialVelocity, -MAX_VELOCITY, MAX_VELOCITY)
    let lastTime = performance.now()
    const step = (now) => {
      const dt = Math.min(32, now - lastTime)
      lastTime = now
      let next = offsetRef.current + velocity * dt
      if (next < 0) {
        next = 0
        velocity = 0
      } else if (next > maxOffset) {
        next = maxOffset
        velocity = 0
      }
      applyOffset(next)
      setActiveFromOffset(true)
      velocity *= Math.pow(FRICTION, dt / 16.67)
      if (Math.abs(velocity) > MIN_VELOCITY && next > 0 && next < maxOffset) {
        rafRef.current = requestAnimationFrame(step)
      } else {
        rafRef.current = 0
        const index = clamp(Math.round(offsetRef.current / ITEM_HEIGHT), 0, count - 1)
        animateTo(index * ITEM_HEIGHT, index)
      }
    }
    rafRef.current = requestAnimationFrame(step)
  }, [animateTo, applyOffset, count, maxOffset, setActiveFromOffset])

  const snapToNearest = useCallback((commitSelection = true) => {
    const index = clamp(Math.round(offsetRef.current / ITEM_HEIGHT), 0, count - 1)
    animateTo(index * ITEM_HEIGHT, commitSelection ? index : null)
  }, [animateTo, count])

  const onPointerDown = (event) => {
    if (disabled) return
    if (event.pointerType === "mouse" && event.button !== 0) return
    if (gestureRef.current) return
    cancelAnimation()
    samplesRef.current = []
    gestureRef.current = {
      pointerId: event.pointerId,
      startY: event.clientY,
      startOffset: offsetRef.current,
      moved: 0,
      lastTime: performance.now(),
    }
    setDragging(true)
    viewportRef.current?.focus({ preventScroll: true })
    event.currentTarget.setPointerCapture?.(event.pointerId)
  }

  const onPointerMove = (event) => {
    const gesture = gestureRef.current
    if (!gesture || gesture.pointerId !== event.pointerId) return
    event.preventDefault()
    const now = performance.now()
    const next = clamp(gesture.startOffset + gesture.startY - event.clientY, 0, maxOffset)
    gesture.moved = Math.max(gesture.moved, Math.abs(next - gesture.startOffset))
    gesture.lastTime = now
    applyOffset(next)
    setActiveFromOffset(true)
    const samples = samplesRef.current
    samples.push({ time: now, offset: next })
    while (samples.length > 2 && now - samples[0].time > SAMPLE_MS) samples.shift()
  }

  const onPointerUp = (event) => {
    const gesture = gestureRef.current
    if (!gesture || gesture.pointerId !== event.pointerId) return
    const now = performance.now()
    gestureRef.current = null
    setDragging(false)
    if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }

    if (gesture.moved < TAP_SLOP) {
      const viewport = viewportRef.current
      if (!viewport) return
      const rect = viewport.getBoundingClientRect()
      const padding = (rect.height - ITEM_HEIGHT) / 2
      const tapped = clamp(
        Math.floor((event.clientY - rect.top - padding + offsetRef.current) / ITEM_HEIGHT),
        0,
        count - 1,
      )
      vibrateNow()
      animateTo(tapped * ITEM_HEIGHT, tapped)
      return
    }

    let velocity = 0
    const samples = samplesRef.current
    if (samples.length >= 2) {
      const first = samples[0]
      const last = samples[samples.length - 1]
      const elapsed = last.time - first.time
      if (elapsed > 0 && now - last.time < 100) {
        velocity = (last.offset - first.offset) / elapsed
      }
    }
    if (Math.abs(velocity) > MIN_VELOCITY) startMomentum(velocity)
    else snapToNearest()
  }

  const onPointerCancel = (event) => {
    const gesture = gestureRef.current
    if (!gesture || gesture.pointerId !== event.pointerId) return
    gestureRef.current = null
    setDragging(false)
    snapToNearest()
  }

  const onLostPointerCapture = () => {
    if (!gestureRef.current) return
    gestureRef.current = null
    setDragging(false)
    snapToNearest()
  }

  const onKeyDown = (event) => {
    if (disabled || count <= 0) return
    const current = clamp(valueRef.current, 0, count - 1)
    const moveTo = (next) => {
      event.preventDefault()
      cancelAnimation()
      applyOffset(next * ITEM_HEIGHT)
      setActiveFromOffset()
      commit(next)
    }
    if (event.key === "ArrowDown") {
      moveTo(Math.min(count - 1, current + 1))
      return
    }
    if (event.key === "ArrowUp") {
      moveTo(Math.max(0, current - 1))
      return
    }
    if (event.key === "Home") {
      moveTo(0)
      return
    }
    if (event.key === "End") {
      moveTo(count - 1)
      return
    }
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault()
      commit(activeRef.current)
    }
  }

  // Keep the wheel parked on the external value (mount + parent updates).
  useLayoutEffect(() => {
    const nextIndex = clamp(valueIndex, 0, Math.max(0, count - 1))
    activeRef.current = nextIndex
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sync highlight with external value
    setActiveIndex(nextIndex)
    cancelAnimation()
    applyOffset(nextIndex * ITEM_HEIGHT)
  }, [valueIndex, count, applyOffset, cancelAnimation])

  // Stop any in-flight animation if the component unmounts mid-gesture.
  useEffect(() => () => cancelAnimation(), [cancelAnimation])

  return {
    viewportRef,
    trackRef,
    activeIndex,
    dragging,
    onPointerDown,
    onPointerMove,
    onPointerUp,
    onPointerCancel,
    onLostPointerCapture,
    onKeyDown,
  }
}
