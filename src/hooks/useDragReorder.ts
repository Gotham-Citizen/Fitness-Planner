import { useCallback, useEffect, useRef, useState } from "react"

// Types
import type { PointerEvent as ReactPointerEvent } from "react"

// Pointer movement (px) before a press on the grip becomes a drag. Keeps a tap
// on the handle — and a page scroll that happens to begin on it — from moving
// the row by accident.
const DRAG_THRESHOLD = 8

const clamp = (value: number, min: number, max: number): number => Math.max(min, Math.min(max, value))

/**
 * Vertical reordering for a list of rows. Returns the drag state to spread over
 * the list plus a `move(index, offset)` action that both the pointer gesture and
 * a caller's own up/down buttons funnel into, so the two paths can never
 * disagree about the order.
 *
 * Drag model: the DOM order is left untouched while dragging (so row geometry
 * stays stable and `data-drag-index` keeps matching the array), and the rows
 * themselves are translated via CSS — the lifted row follows the pointer and
 * the rows between the origin slot and the destination slot slide by one row
 * height. Only on drop does the caller's array actually change. That keeps a
 * dropped gesture from collapsing a row's height and re-measuring mid-gesture.
 *
 * Two ways to arm it:
 * - default (0): 8px of movement starts the drag, for lists with a grip.
 * - `longPressMs > 0`: holding still for that long arms the drag, so a touch
 *   list without a handle can be reordered without a visible grip. Movement
 *   before the hold completes means scrolling or swiping, and cancels it.
 *
 * `handleOnly` narrows the press to the grip itself: a pointerdown anywhere
 * else in the row is ignored, so a row whose grip is visible on desktop can
 * still be selected, scrolled and typed into without moving.
 *
 * Why pointer events rather than HTML5 drag: the app is mobile-first (dvh
 * layouts, a MobileTabBar) and `draggable` never fires for touch. One
 * pointerdown/move/up path covers finger, stylus and mouse; the listeners sit on
 * `window` so the gesture survives the pointer leaving the list, and a second
 * finger landing mid-drag cancels it rather than hijacking the row.
 */
/** A row lifted by the pointer: where it started, where it is over, and by how much. */
type DragState = {
  dy: number
  from: number
  rowHeight: number
  to: number
}

/** The press being tracked, before the pointer has moved far enough to lift the row. */
type DragGesture = Omit<DragState, "dy"> & {
  pointerId: number
  startY: number
  startX: number
  armed: boolean
  holding: boolean
  timer: number
}

/** What the row list hands this hook: its order and where a new order goes. */
export type DragReorderArgs<T> = {
  items: readonly T[]
  onDrop?: (next: T[]) => void
  disabled?: boolean
  longPressMs?: number
  handleOnly?: boolean
}

export const useDragReorder = <T,>({
  items,
  onDrop,
  disabled = false,
  longPressMs = 0,
  handleOnly = false,
}: DragReorderArgs<T>) => {
  // { from, to, dy, rowHeight } while dragging — from is where the row started,
  // to is the slot it is currently over, dy is the pointer offset from the
  // initial press.
  const [drag, setDrag] = useState<DragState | null>(null)
  const gestureRef = useRef<DragGesture | null>(null)

  const count = (items || []).length
  const last = count - 1

  // Reorder `items` by moving the row at `index` to `index + offset`, clamped to
  // the list bounds. Used directly by the up/down buttons; the pointer path
  // builds the same array once, on drop.
  const move = useCallback(
    (index: number, offset: number): T[] | null => {
      if (disabled) return null
      const source = items || []
      const target = clamp(index + offset, 0, source.length - 1)
      if (index < 0 || index >= source.length || target === index) return null
      const next = source.slice()
      const [row] = next.splice(index, 1)
      next.splice(target, 0, row)
      onDrop?.(next)
      return next
    },
    [disabled, items, onDrop],
  )

  const onPointerDown = useCallback(
    (event: ReactPointerEvent<HTMLElement>) => {
      if (disabled) return
      if (event.button != null && event.button !== 0) return
      const target = event.target as HTMLElement
      if (handleOnly && !target.closest?.("[data-drag-handle]")) return
      // A held press is the drag trigger, so a control inside the row keeps its
      // own press instead of grabbing the row.
      if (longPressMs > 0 && target.closest?.("button, a, input, textarea, select, [role='button']")) return
      const row = event.currentTarget.closest<HTMLElement>("[data-drag-index]")
      if (!row) return
      const index = Number(row.dataset.dragIndex)
      if (!Number.isInteger(index) || index < 0 || index >= count) return
      const gesture = {
        pointerId: event.pointerId,
        from: index,
        to: index,
        startY: event.clientY,
        startX: event.clientX,
        rowHeight: row.getBoundingClientRect().height,
        armed: false,
        holding: false,
        timer: 0,
      }
      if (longPressMs > 0) {
        gesture.timer = window.setTimeout(() => {
          // The press stayed still: lift the row now, before it moves, so the
          // hold itself reads as "picked up".
          gesture.timer = 0
          gesture.armed = true
          gesture.holding = true
          setDrag({ from: gesture.from, to: gesture.from, dy: 0, rowHeight: gesture.rowHeight })
        }, longPressMs)
      }
      gestureRef.current = gesture
    },
    [count, disabled, handleOnly, longPressMs],
  )

  useEffect(() => {
    if (disabled) return undefined
    const onPointerMove = (event: PointerEvent) => {
      const gesture = gestureRef.current
      if (!gesture || gesture.pointerId !== event.pointerId) return
      const dy = event.clientY - gesture.startY
      const dx = event.clientX - gesture.startX
      if (!gesture.armed) {
        if (Math.abs(dy) < DRAG_THRESHOLD && Math.abs(dx) < DRAG_THRESHOLD) return
        if (longPressMs > 0) {
          // Moved before the hold completed: a scroll or a swipe, not a grab.
          window.clearTimeout(gesture.timer)
          gestureRef.current = null
          return
        }
        gesture.armed = true
      }
      if (!gesture.rowHeight) return
      // Track the destination on the ref as well as in state: `commit` reads it
      // on pointerup without depending on whether the last move has rendered.
      gesture.to = clamp(gesture.from + Math.round(dy / gesture.rowHeight), 0, last)
      setDrag({
        from: gesture.from,
        to: gesture.to,
        dy,
        rowHeight: gesture.rowHeight,
      })
    }

    const commit = (event: PointerEvent) => {
      const gesture = gestureRef.current
      if (!gesture || gesture.pointerId !== event.pointerId) return
      window.clearTimeout(gesture.timer)
      gestureRef.current = null
      const next = gesture.armed && gesture.to !== gesture.from
        ? reordered(items || [], gesture.from, gesture.to)
        : null
      setDrag(null)
      if (next) onDrop?.(next)
    }

    // Abandoned gestures commit nothing. On touch the row is scrollable, so the
    // browser often cancels the pointer once it decides you meant to scroll —
    // committing there would reorder the list as a side effect of scrolling.
    const abandon = (event: PointerEvent) => {
      const gesture = gestureRef.current
      if (!gesture || gesture.pointerId !== event.pointerId) return
      window.clearTimeout(gesture.timer)
      gestureRef.current = null
      setDrag(null)
    }

    // Once the row is lifted the list must hold still under it: the browser
    // would otherwise take the vertical movement as a scroll and cancel the
    // drag, because touch-action allows panning.
    const onTouchMove = (event: TouchEvent) => {
      if (!gestureRef.current?.holding) return
      if (event.cancelable) event.preventDefault()
    }

    const onPointerDownCapture = (event: PointerEvent) => {
      // Multi-touch: a second finger landing mid-drag must not hijack the row.
      const gesture = gestureRef.current
      if (gesture && gesture.pointerId !== event.pointerId) {
        window.clearTimeout(gesture.timer)
        gestureRef.current = null
      }
    }

    window.addEventListener("pointerdown", onPointerDownCapture, true)
    // Capture phase: the row swipe stops propagation once it claims a drag, so a
    // bubble listener never sees the move and the long-press timer would fire
    // mid-swipe, lifting the row and hiding its action strip.
    window.addEventListener("pointermove", onPointerMove, true)
    window.addEventListener("pointerup", commit)
    window.addEventListener("pointercancel", abandon)
    window.addEventListener("touchmove", onTouchMove, { passive: false })
    return () => {
      window.removeEventListener("pointerdown", onPointerDownCapture, true)
      window.removeEventListener("pointermove", onPointerMove, true)
      window.removeEventListener("pointerup", commit)
      window.removeEventListener("pointercancel", abandon)
      window.removeEventListener("touchmove", onTouchMove)
    }
  }, [disabled, items, last, longPressMs, onDrop])

  // Offset (px) a row at `index` should be translated by during a drag.
  // Empty when idle, so rows render with no transform at rest.
  const offsetFor = useCallback(
    (index: number): number => {
      if (!drag) return 0
      if (drag.from === drag.to) return index === drag.from ? drag.dy : 0
      const goingDown = drag.to > drag.from
      // The lifted row alone, following the pointer.
      if (index === drag.from) return drag.dy
      // Rows between the origin and destination slide out of the way by
      // exactly one row height, away from the direction of travel.
      const between = goingDown ? index > drag.from && index <= drag.to : index >= drag.to && index < drag.from
      return between ? (goingDown ? -drag.rowHeight : drag.rowHeight) : 0
    },
    [drag],
  )

  return {
    drag,
    isDragging: drag !== null,
    liftedIndex: drag ? drag.from : null,
    offsetFor,
    handleProps: disabled ? {} : { onPointerDown },
    move,
  }
}

// Same splice-and-reinsert as `move`, for the pointer path's committed order.
const reordered = <T,>(source: readonly T[], from: number, to: number): T[] => {
  const next = source.slice()
  const [row] = next.splice(from, 1)
  next.splice(to, 0, row)
  return next
}
