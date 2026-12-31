// React
import { useEffect, useRef } from "react"

import { FLY_MS, rnd, THROW_ITEMS } from "./throwEffects"

// Utils
import { applyCssStyle } from "../../../utils/index"
import { prefersReducedMotion } from "../../../utils/motion"

import type { ThrowType } from "../../../types/index"

// Constants
const PROJECTILE_SIZE = 64

/** One flying item: where it lands, when it starts, and what it is. */
export type ThrowProjectile = {
  x: number
  y: number
  delay: number
  type: string
}

/** What the flight layer draws. */
export type ThrowProjectilesProps = {
  specs: readonly ThrowProjectile[]
  width: number
  height: number
}

const edgeStart = (index: number, width: number, height: number) => {
  const edge = index % 4
  if (edge === 0) return { x: -80, y: height * (0.15 + rnd(index, 21) * 0.7) }
  if (edge === 1) return { x: width + 80, y: height * (0.15 + rnd(index, 22) * 0.7) }
  if (edge === 2) return { x: width * (0.1 + rnd(index, 23) * 0.8), y: -80 }
  return { x: width * (0.1 + rnd(index, 24) * 0.8), y: height + 80 }
}

/** Receiver-side flight: each emoji enters from a different edge, then lands. */
export const ThrowProjectiles = ({ specs, width, height }: ThrowProjectilesProps) => {
  // One span per projectile, in spec order; the flight animations read them.
  const nodesRef = useRef<(HTMLSpanElement | null)[]>([])

  useEffect(() => {
    const reduceMotion = prefersReducedMotion()
    const animations: Animation[] = []

    specs.forEach((spec, index) => {
      const node = nodesRef.current[index] as HTMLSpanElement
      if (reduceMotion) {
        node.style.opacity = "0"
        return
      }

      const start = edgeStart(index, width, height)
      const end = { x: spec.x, y: spec.y }
      const control = {
        x: (start.x + end.x) / 2 + (rnd(index, 31) - 0.5) * width * 0.25,
        y: Math.min(start.y, end.y) - height * (0.18 + rnd(index, 32) * 0.1),
      }
      const point = (u: number): [number, number] => {
        const a = (1 - u) * (1 - u)
        const b = 2 * u * (1 - u)
        const c = u * u
        return [
          a * start.x + b * control.x + c * end.x - PROJECTILE_SIZE / 2,
          a * start.y + b * control.y + c * end.y - PROJECTILE_SIZE / 2,
        ]
      }
      const frames = [0, 0.25, 0.5, 0.75, 1].map((u: number) => {
        const [x, y] = point(u)
        const rotation = u * (index % 2 ? -720 : 720)
        return {
          transform: `translate(${x}px,${y}px) rotate(${rotation}deg) scale(${0.8 + Math.sin(u * Math.PI) * 0.5})`,
          opacity: u === 1 ? 0 : 1,
          offset: u,
        }
      })
      const animation = node.animate?.(frames, {
        duration: FLY_MS,
        delay: spec.delay,
        easing: "linear",
        fill: "forwards",
      })
      if (animation) animations.push(animation)
    })

    return () => animations.forEach((animation) => animation.cancel?.())
  }, [specs, width, height])

  return (
    <span className="throw-projectiles" aria-hidden="true">
      {specs.map((spec, index) => (
        <span
          key={`projectile-${index}`}
          ref={(node: HTMLSpanElement | null) => {
            nodesRef.current[index] = node
            applyCssStyle(node, { fontSize: `${PROJECTILE_SIZE}px` })
          }}
          className="throw-projectile"
        >
          {(THROW_ITEMS[spec.type as ThrowType] || THROW_ITEMS.egg).emoji}
        </span>
      ))}
    </span>
  )
}
