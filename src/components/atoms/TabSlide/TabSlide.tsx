import { useLayoutEffect, useRef, useState } from "react"

import type { ReactNode } from "react"

import "./TabSlide.css"

// Keep in step with --tab-slide-ms in TabSlide.css.
const SLIDE_MS = 340

/**
 * Directional horizontal slide transition for tabbed content panels.
 * Slides outgoing and incoming layers synchronously in the direction of
 * the tab index change using the shared `--tab-spring` curve.
 */
type SlideLayer = {
  uid: number
  key: string
  node: ReactNode
  state: "idle" | "exit" | "enter"
  /** Direction of the tab change: 1 forward, -1 back. */
  dir: 1 | -1
}

type TabSlideProps = {
  /** Identity of the visible panel; a change slides the old panel out. */
  activeKey: string
  /** Index of the visible tab, used to pick the slide direction. */
  activeIndex: number
  children?: ReactNode
  className?: string
}

export const TabSlide = ({ activeKey, activeIndex, children, className = "" }: TabSlideProps) => {
  const [layers, setLayers] = useState<SlideLayer[]>(() => [
    { uid: 0, key: activeKey, node: children, state: "idle", dir: 1 },
  ])
  const prevRef = useRef({ key: activeKey, index: activeIndex, node: children })
  const uidRef = useRef(1)
  const timerRef = useRef<number | null>(null)

  useLayoutEffect(() => {
    if (activeKey === prevRef.current.key) {
      prevRef.current = { key: activeKey, index: activeIndex, node: children }
      return undefined
    }

    const dir = activeIndex >= prevRef.current.index ? 1 : -1
    const exitingNode = prevRef.current.node
    const exitingKey = prevRef.current.key
    prevRef.current = { key: activeKey, index: activeIndex, node: children }

    if (timerRef.current) {
      window.clearTimeout(timerRef.current)
      timerRef.current = null
    }

    const exitUid = uidRef.current++
    const enterUid = uidRef.current++
    setLayers([
      { uid: exitUid, key: exitingKey, node: exitingNode, state: "exit", dir },
      { uid: enterUid, key: activeKey, node: null, state: "enter", dir },
    ])

    timerRef.current = window.setTimeout(() => {
      timerRef.current = null
      setLayers((ls) =>
        ls
          .filter((l) => l.state !== "exit")
          .map((l) => (l.state === "enter" ? { ...l, state: "idle" } : l)),
      )
    }, SLIDE_MS)

    return undefined
  }, [activeIndex, activeKey, children])

  useLayoutEffect(() => {
    return () => {
      if (timerRef.current) {
        window.clearTimeout(timerRef.current)
        timerRef.current = null
      }
    }
  }, [])

  return (
    <div className={`tab-slide ${className}`.trim()} aria-live="polite">
      {layers.map((l) => (
        <div
          key={l.uid}
          className={`tab-slide-layer is-${l.state}`}
          data-dir={l.dir}
          aria-hidden={l.state === "exit" ? true : undefined}
        >
          {l.state === "exit" ? l.node : l.key === activeKey ? children : null}
        </div>
      ))}
    </div>
  )
}
