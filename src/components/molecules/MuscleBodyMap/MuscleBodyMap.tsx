// Body map rendered exactly like openGym's BodyMap (AGPL-3.0, by DuarteSantos8):
// div.bodymap.tappable > svg.bm-v (front + back) > path.bm-sil (silhouette) +
// path.bm-m.l0-l4 (muscles, heat-shaded). Geometry is vendored in
// ../lib/body-paths.js (MuscleMap by Melih Colpan, MIT — see file header) and
// lazy-loaded so it stays out of the main bundle.

import { useEffect, useState } from "react"

import type { KeyboardEvent, MouseEvent } from "react"

import { localizedMuscleLabel,MUSCLES } from "../../../lib/muscleMap"

import "./MuscleBodyMap.css"

/** One silhouette: a viewBox and, per muscle slug, its path data. */
type BodyView = { vb: string; p: Record<string, string[]> }

/** What the lazily imported geometry module exports. */
type BodyPaths = { male: { front: BodyView; back: BodyView }; female: { front: BodyView; back: BodyView } }

const INERT = ["head", "hair", "neck", "hands", "feet", "knees", "ankles"]

let CACHE: BodyPaths | null = null
let PENDING: Promise<BodyPaths> | null = null

const useBodyPaths = () => {
  const [paths, setPaths] = useState<BodyPaths | null>(CACHE)
  useEffect(() => {
    if (CACHE) return
    let alive = true
    if (!PENDING) {
      PENDING = import("../../../lib/body-paths.js").then((m) => {
        CACHE = m.default as BodyPaths
        return CACHE
      })
    }
    const pending = PENDING
    pending.then((p) => { if (alive) setPaths(p) }).catch(() => {})
    return () => { alive = false }
  }, [])
  return paths
}

const STATES = new Set(["ready", "recovering", "fatigued"])

type ViewProps = {
  view: BodyView
  levels: Record<string, number>
  states: Record<string, string>
  onSelect?: (slug: string) => void
  selected: string | null
}

const View = ({ view, levels, states, onSelect, selected }: ViewProps) => {
  const activate = (event: KeyboardEvent<SVGPathElement>, slug: string) => {
    if (event.key !== "Enter" && event.key !== " ") return
    if (event.key === " ") event.preventDefault()
    onSelect?.(slug)
  }
  return (
    <svg className="bm-v" viewBox={view.vb} role={onSelect ? "group" : "img"}>
      {INERT.map((slug) => (view.p[slug] || []).map((d, i) => (
        <path key={slug + i} className="bm-sil" d={d} />
      )))}
      {MUSCLES.map((slug) => (view.p[slug] || []).map((d, i) => (
        <path
          key={slug + i}
          className={"bm-m l" + (levels[slug] || 0) + (STATES.has(states[slug]) ? " st-" + states[slug] : "") + (selected === slug ? " sel" : "")}
          d={d}
          onClick={onSelect ? () => onSelect(slug) : undefined}
          onMouseDown={onSelect ? (e: MouseEvent<SVGPathElement>) => e.preventDefault() : undefined}
          onKeyDown={onSelect ? (event: KeyboardEvent<SVGPathElement>) => activate(event, slug) : undefined}
          role={onSelect ? "button" : undefined}
          tabIndex={onSelect ? 0 : undefined}
          aria-label={onSelect ? localizedMuscleLabel(slug) : undefined}
          aria-pressed={onSelect ? selected === slug : undefined}
        >
          <title>{localizedMuscleLabel(slug)}</title>
        </path>
      )))}
    </svg>
  )
}

/**
 * <MuscleBodyMap levels={{ chest: 3, … }} side="front" />
 * `levels` are shade steps 0-4 per muscle slug. `states` optionally carries
 * exact fatigue states ('ready' | 'recovering' | 'fatigued') rendered as
 * green / amber / red via `st-*` classes. `side` shows one view at a
 * time ('front' | 'back'). `modeClass` switches the heat scale: '' (volume,
 * blue), 'hm-fatigue' (fatigue views, red/amber with green ready states).
 * `gender` selects the silhouette ('female' shows the female body; others use male).
 */
/** What the body map draws and reports. */
export type MuscleBodyMapProps = {
  /** Shade step 0-4 per muscle slug. */
  levels?: Record<string, number>
  /** Exact fatigue state per slug, rendered as green/amber/red. */
  states?: Record<string, string>
  selected?: string | null
  onSelect?: (slug: string) => void
  /** Switches the heat scale: '' (volume), 'hm-strength' or 'hm-fatigue'. */
  modeClass?: string
  side?: "front" | "back"
  gender?: string | null
}

export const MuscleBodyMap = ({
  levels = {},
  states = {},
  selected = null,
  onSelect,
  modeClass = "",
  side = "front",
  gender = "male",
}: MuscleBodyMapProps) => {
  const paths = useBodyPaths()
  const gVal = String(gender || "").toLowerCase()
  const bodyGender = gVal === "female" || gVal === "other" ? "female" : "male"
  const g = paths && paths[bodyGender]
  const view = g ? (side === "back" ? g.back : g.front) : null
  return (
    <div className={`bodymap tappable ${modeClass}`.trim()}>
      {view ? (
        <View view={view} levels={levels} states={states} onSelect={onSelect} selected={selected} />
      ) : (
        <div className="bm-ph" aria-hidden="true" />
      )}
    </div>
  )
}
