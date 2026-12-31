// React
import { useEffect, useMemo, useRef, useState } from "react"

// Libraries
import { useTranslation } from "react-i18next"

import { type ThrowItem, useDialogFocus } from "../../../hooks/index"

// Components
import { buildBurstSpec, clampThrowCount, FLY_MS, stepMs } from "./throwEffects"
import { ThrowParticles, ThrowSplat } from "./ThrowParticles"
import { ThrowProjectiles } from "./ThrowProjectiles"

import { throwItem } from "../../../lib/index"
import type { BurstSpec } from "../../../utils/index"

// Styles
import "./ThrowHitOverlay.css"

/** One sender's batch of received throws. */
export type ThrowBatch = {
  key: string
  fromName?: string
  items: ThrowItem[]
}

/** What the receiver overlay receives. */
export type ThrowHitOverlayProps = {
  batch: ThrowBatch | null
  onDone: () => void
}

/** A placed burst: the shared spec plus the item and its stagger delay. */
type HitSpec = BurstSpec & { type: string; delay: number }

const EMPTY_ITEMS: ThrowItem[] = []

const stageSize = () => ({
  width: typeof window === "undefined" ? 390 : window.innerWidth,
  height: typeof window === "undefined" ? 700 : window.innerHeight,
})

/**
 * Receiver-side animation. Everything from one sender plays as a single batch:
 * the sender card is revealed only after the last item lands, and the next
 * sender starts after the current batch is dismissed.
 */
export const ThrowHitOverlay = ({ batch, onDone }: ThrowHitOverlayProps) => {
  const { t } = useTranslation()
  const overlayRef = useRef<HTMLDivElement | null>(null)
  const stageRef = useRef<HTMLDivElement | null>(null)
  const doneRef = useRef<HTMLButtonElement | null>(null)
  const [dims, setDims] = useState(stageSize)
  const [hits, setHits] = useState(0)
  const [showWho, setShowWho] = useState(false)

  // Props
  const items: ThrowItem[] = batch?.items || EMPTY_ITEMS
  const fromName = batch?.fromName || "?"

  // Values
  // The inbox hands over at most MAX_THROW_COUNT items per show, so the hits
  // and the title always agree.
  const shown = items.reduce((sum, item) => sum + clampThrowCount(item.count), 0)

  const specs = useMemo<HitSpec[]>(() => {
    const counts = items.map((item) => clampThrowCount(item.count))
    const offsets = counts.reduce<number[]>(
      (acc, count) => [...acc, (acc[acc.length - 1] || 0) + count],
      [],
    )
    return items.flatMap((item, itemIndex) => Array.from(
      { length: counts[itemIndex] },
      (_, hitIndex) => {
        const index = offsets[itemIndex] + hitIndex
        return {
          ...buildBurstSpec({
            item: item.type,
            index,
            count: shown,
            width: dims.width,
            height: dims.height,
          }),
          type: item.type,
          delay: index * stepMs(shown),
        }
      },
    ))
  }, [items, shown, dims])

  const summary = useMemo(() => {
    const counts = new Map<string, number>()
    items.forEach((item) => {
      const type = item.type || "egg"
      counts.set(type, (counts.get(type) || 0) + clampThrowCount(item.count))
    })
    return Array.from(counts, ([type, amount]) => t("throw.summaryItem", {
      amount,
      unit: t(`throw.units.${type}`),
      name: t(amount > 1 ? `throw.itemsPlural.${type}` : `throw.items.${type}`),
    })).join(t("throw.summaryJoin"))
  }, [items, t])

  const hitTitle = t("throw.hitTitleSummary", { items: summary })

  // Hooks
  useDialogFocus(overlayRef, { enabled: Boolean(batch && specs.length > 0) })

  useEffect(() => {
    const node = stageRef.current
    if (!node) return
    if (typeof ResizeObserver !== "undefined") {
      const observer = new ResizeObserver(([entry]: ResizeObserverEntry[]) => {
        const width = entry.contentRect.width
        const height = entry.contentRect.height
        setDims((prev) => (prev.width === width && prev.height === height ? prev : { width, height }))
      })
      observer.observe(node)
      return () => observer.disconnect()
    }
    const onResize = () => setDims(stageSize())
    window.addEventListener("resize", onResize)
    return () => window.removeEventListener("resize", onResize)
  }, [])

  useEffect(() => {
    if (specs.length === 0) return
    const amplitude = Math.max(4, 12 - specs.length)
    const timers = specs.map((spec: HitSpec, index: number) => setTimeout(() => {
      setHits(index + 1)
      if (spec.type !== "rose") {
        stageRef.current?.animate?.([
          { transform: "translateX(0)" },
          { transform: `translateX(${amplitude}px)` },
          { transform: `translateX(${-amplitude}px)` },
          { transform: `translateX(${amplitude / 2}px)` },
          { transform: "translateX(0)" },
        ], { duration: 180, easing: "linear" })
      }
    }, spec.delay + FLY_MS))
    timers.push(setTimeout(
      () => setShowWho(true),
      (specs.length - 1) * stepMs(specs.length) + FLY_MS + 1300,
    ))
    return () => timers.forEach(clearTimeout)
  }, [specs])

  useEffect(() => {
    if (showWho) doneRef.current?.focus()
  }, [showWho])

  if (!batch || specs.length === 0) return null

  // Values
  const roseOnly = items.every((item) => item.type === "rose")

  return (
    <div ref={overlayRef} className="throw-overlay" role="dialog" aria-modal="true" aria-label={hitTitle}>
      <div className="throw-stage" ref={stageRef}>
        <ThrowProjectiles specs={specs} width={dims.width} height={dims.height} />

        {specs.map((spec: HitSpec, index: number) => {
          const cfg = throwItem(spec.type)
          return (
            <span key={`hit-${index}`} className="throw-hit-group">
              {!cfg.rose && !cfg.leaf && hits > index ? <ThrowSplat spec={spec} delay={0} /> : null}
              {(cfg.rose || cfg.leaf) && hits > index ? (
                <ThrowParticles spec={spec} delay={0} />
              ) : null}
            </span>
          )
        })}

        {hits > 0 ? <p className="throw-title" role="status">{hitTitle}</p> : null}

        <div className={`throw-bottom${showWho ? " is-visible" : ""}`}>
          <div className="throw-who">
            <span className="throw-who-small">
              {t(roseOnly ? "throw.roseFrom" : "throw.from")}
            </span>
            <strong className="throw-who-name">{fromName}</strong>
          </div>

          <div className="throw-footer">
            <button
              type="button"
              className="throw-done"
              ref={doneRef}
              onClick={onDone}
              disabled={!showWho}
            >
              {t(roseOnly ? "throw.acceptRose" : "throw.cleanUp")}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
