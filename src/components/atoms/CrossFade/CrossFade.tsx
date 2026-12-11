import { useEffect, useRef, useState } from "react"

import type { ReactNode } from "react"

import "./CrossFade.css"

const EXIT_MS = 180
const ENTER_MS = 240
const TOTAL_MS = Math.max(EXIT_MS, ENTER_MS)

export type CrossFadeProps = {
  activeKey: string | number
  children: ReactNode
  className?: string
}

export const CrossFade = ({ activeKey, children, className = "" }: CrossFadeProps) => {
  // 每一层：{ key, node, state: "in" | "out" }
  const [layers, setLayers] = useState(() => [
    { key: activeKey, node: children, state: "in" },
  ])
  const prevKeyRef = useRef(activeKey)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // 同 key 下 children 更新（数据刷新）：原地替换，不触发动画
  useEffect(() => {
    if (activeKey === prevKeyRef.current) {
      setLayers((ls) =>
        ls.map((l) => (l.key === activeKey ? { ...l, node: children } : l)),
      )
    }
  }, [children, activeKey])

  // key 变化：旧层转 out，新层 in
  useEffect(() => {
    if (activeKey === prevKeyRef.current) return
    prevKeyRef.current = activeKey

    if (timerRef.current) clearTimeout(timerRef.current)

    setLayers((ls) => {
      const live = ls.filter((l) => l.state === "in")
      return [
        ...live.map((l) => ({ ...l, state: "out" })),
        { key: activeKey, node: children, state: "in" },
      ]
    })

    timerRef.current = setTimeout(() => {
      setLayers((ls) => ls.filter((l) => l.state === "in"))
      timerRef.current = null
    }, TOTAL_MS)

    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current)
        timerRef.current = null
      }
    }
  }, [activeKey, children])

  return (
    <div className={`crossfade ${className}`} aria-live="polite">
      {layers.map((l) => (
        <div
          key={l.key}
          className={`crossfade-layer is-${l.state}`}
          aria-hidden={l.state === "out"}
        >
          {l.node}
        </div>
      ))}
    </div>
  )
}