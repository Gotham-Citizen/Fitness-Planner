// React
import { useEffect, useMemo, useRef, useState } from "react"

// Libraries
import { useTranslation } from "react-i18next"

// Components
import { Button, CrossFade, SwipeSwitch } from "../../atoms/index"
import { MuscleBodyMap, RangeTabs } from "../../molecules/index"
import { createBalanceFormatters } from "./balanceFormat"
import type { BalanceMode } from "./balanceModel"
import { balanceRanking, MODES, recoveryStallFor, slugsForSide,WINDOWS } from "./balanceModel"
import { BalanceModeTabs } from "./BalanceModeTabs"
import { BalanceMuscleList } from "./BalanceMuscleList"

// Utils
import { profileBodyweightKg } from "../../../lib/bodyweight"
import type { MuscleLevels } from "../../../lib/muscleMap"
import { loadOfSessions, muscleBalanceWindow, MUSCLES } from "../../../lib/muscleMap"
import { FATIGUE_HALF_LIFE_MS, fatigueOf, fatigueStateOf, strengthMetaOf } from "../../../lib/recovery"

import type { Exercise } from "../../../types/exercise"
import type { User } from "../../../types/user"
import type { Session } from "../../../types/workout"

// Styles
import "./MuscleBalanceView.css"

/** What the stats page hands the muscle-balance view. */
export type MuscleBalanceViewProps = {
  sessions: Session[]
  exercises: Exercise[]
  user: User | null
  onOpenStructural: () => void
  gender?: string | null
}

export const MuscleBalanceView = ({
  sessions,
  exercises,
  user,
  onOpenStructural,
  gender,
}: MuscleBalanceViewProps) => {
  const { t } = useTranslation()
  const [mode, setMode] = useState<BalanceMode>("volume")
  const [win, setWin] = useState(30)
  const [preferredSide, setPreferredSide] = useState<"front" | "back" | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const listRef = useRef<HTMLUListElement | null>(null)

  // When selection comes from the body map, the matching row may be
  // off-screen in a long list — bring it into view so the accent outline
  // (recovery-row.is-selected) is actually seen.
  useEffect(() => {
    if (!selected || !listRef.current) return
    listRef.current.querySelector(".recovery-row.is-selected")?.scrollIntoView({ block: "nearest", behavior: "smooth" })
  }, [selected])

  const bodyweightKg = profileBodyweightKg(user)
  const completed = useMemo(() => (sessions || []).filter((s: Session) => s?.completedAt), [sessions])
  // Time window filters Volume only. Fatigue (Ready / Recovering / Fatigued)
  // always uses all completed sessions — fatigueOf() applies its own 30-day
  // scan cutoff internally, so this is numerically identical to "Last 30d"
  // without jumping when the Volume window changes.
  const volumeWindowed = useMemo(() => muscleBalanceWindow(completed, win), [completed, win])

  const volume = useMemo(() => loadOfSessions(volumeWindowed, exercises), [volumeWindowed, exercises])
  const fatigue = useMemo(
    () => fatigueOf({ sessions: completed, exercises, bodyweightKg: bodyweightKg || 0 }),
    [completed, exercises, bodyweightKg],
  )
  const strengthData = useMemo(
    () => strengthMetaOf({ sessions: completed, exercises }),
    [completed, exercises],
  )
  const strength = strengthData.values
  const strengthTrained = strengthData.trained
  // Exact fatigue states per muscle (ready / recovering / fatigued) — drives the
  // green / amber / red map coloring, independent of the finer L0-L4 buckets.
  const fatigueStates = useMemo(() => {
    const states: Record<string, string> = {}
    MUSCLES.forEach((m: string) => { states[m] = fatigueStateOf(fatigue[m] || 0) })
    return states
  }, [fatigue])

  // State-exclusive tabs: Ready shows only ready muscles (green), Recovering
  // only recovering ones (amber), Fatigue only fatigued ones (red). Volume
  // shows everything (null = no filter).
  const activeState = mode === "ready" ? "ready" : mode === "recovery" ? "recovering" : mode === "fatigue" ? "fatigued" : null
  const stateSet = useMemo(() => (
    activeState ? new Set(MUSCLES.filter((m: string) => fatigueStates[m] === activeState)) : null
  ), [fatigueStates, activeState])

  const { levels, ranked } = useMemo(
    () => balanceRanking(mode, { volume, fatigue, strength, muscles: MUSCLES }),
    [mode, volume, fatigue, strength],
  )

  const formatters = createBalanceFormatters({ mode, levels, volume, fatigue, strength, strengthTrained, t })

  const flipSide = (): void => {
    setPreferredSide(side === "back" ? "front" : "back")
    setSelected(null)
  }

  const toggleSelect = (slug: string) => {
    setSelected((prev) => (prev === slug ? null : slug))
  }

  // The right-hand list mirrors the current illustration: only muscles drawn
  // in this side's view (musclesForSide), preserving each mode's ordering.
  // State-exclusive tabs further narrow to the active fatigue state.
  // Ready is ordered most-ready first, so untrained (100%) come before
  // lightly fatigued ones; other modes keep their ranked order.
  const orderedSlugs = useMemo(() => (
    mode === "ready" ? [...ranked.missed, ...ranked.worked] : [...ranked.worked, ...ranked.missed]
  ), [mode, ranked])
  const frontSlugs = useMemo(() => slugsForSide(orderedSlugs, stateSet, "front"), [orderedSlugs, stateSet])
  const backSlugs = useMemo(() => slugsForSide(orderedSlugs, stateSet, "back"), [orderedSlugs, stateSet])

  // Default to the side that has matching muscles; only a manual flip pins the
  // choice, so e.g. "Recovering" opens on Back when Front is empty.
  const side = preferredSide ?? (frontSlugs.length === 0 && backSlugs.length > 0 ? "back" : "front")
  const visibleSlugs = side === "back" ? backSlugs : frontSlugs
  const otherSideCount = side === "back" ? frontSlugs.length : backSlugs.length

  const recoveryStall = useMemo(() => {
    if (mode !== "recovery" || visibleSlugs.length > 0 || otherSideCount > 0) return null
    return recoveryStallFor(fatigue, MUSCLES, FATIGUE_HALF_LIFE_MS)
  }, [mode, visibleSlugs.length, otherSideCount, fatigue])

  // Map inputs gated to the active state: members keep their level/state fill,
  // everything else renders uncolored (level 0 + no st-* class = gray base).
  // Selection passes through only for a visible muscle (no stray outline).
  const mapLevels = useMemo(() => {
    if (!stateSet) return levels
    const gated: MuscleLevels = {}
    MUSCLES.forEach((m: string) => { gated[m] = stateSet.has(m) ? levels[m] : 0 })
    return gated
  }, [levels, stateSet])
  const mapStates = useMemo(() => {
    if (!stateSet) return fatigueStates
    const gated: Record<string, string> = {}
    stateSet.forEach((m: string) => { gated[m] = fatigueStates[m] })
    return gated
  }, [fatigueStates, stateSet])
  const mapSelected = stateSet && selected != null && !stateSet.has(selected) ? null : selected

  const modeIndex = Math.max(0, MODES.findIndex((m) => m.id === mode))

  return (
    <section className="balance-view" aria-label={t("balance.title")}>
      <h2 className="workouts-title">{t("balance.title")}</h2>
      <p className="movement-list-subtitle">{t("balance.subtitle")}</p>

      <SwipeSwitch
        index={modeIndex}
        count={MODES.length}
        claim="panel"
        onCommit={(next: number) => setMode(MODES[next].id)}
        className="balance-mode-switch"
      >
        <BalanceModeTabs mode={mode} modeIndex={modeIndex} onChange={setMode} />

        <CrossFade activeKey={mode} className="balance-crossfade">
          {mode === "volume" && (
            <RangeTabs
              options={WINDOWS}
              value={win}
              onChange={setWin}
              ariaLabel={t("balance.window")}
              renderLabel={(w) => t(w.key)}
            />
          )}
          <div className="balance-grid">
            <div className="balance-map-wrap">
              <MuscleBodyMap
                levels={mapLevels}
                states={mapStates}
                selected={mapSelected}
                onSelect={toggleSelect}
                modeClass={mode === "volume" ? "" : mode === "strength" ? "hm-strength" : "hm-fatigue"}
                side={side}
                gender={gender ?? user?.gender}
              />
              {mode === "volume" && (
                <div className="hm-legend hm-volume" aria-label={t("balance.volume")}>
                  <span>{t("balance.less")}</span><div className="hm-c l1" />
                  <span>{t("balance.more")}</span><div className="hm-c l4" />
                </div>
              )}
              {mode === "strength" && (
                <div className="hm-legend hm-strength" aria-label={t("balance.strength")}>
                  <span>{t("balance.notTrained")}</span><div className="hm-c l0" />
                  <span>{t("balance.weak")}</span><div className="hm-c l1" />
                  <span>{t("balance.strong")}</span><div className="hm-c l4" />
                </div>
              )}
              <Button
                variant="ghost"
                size="detail-small"
                className="balance-flip"
                onClick={flipSide}
                aria-label={side === "back" ? t("balance.frontView") : t("balance.backView")}
              >
                {side === "back" ? t("balance.showFront") : t("balance.showBack")}
              </Button>
            </div>
            <BalanceMuscleList
              mode={mode}
              side={side}
              visibleSlugs={visibleSlugs}
              otherSideCount={otherSideCount}
              recoveryStall={recoveryStall}
              selected={selected}
              onToggle={toggleSelect}
              formatters={formatters}
              strengthTrained={strengthTrained}
              listRef={listRef}
            />
          </div>
        </CrossFade>
      </SwipeSwitch>

      <div className="balance-card balance-open-card">
        <div className="balance-open-text">
          <h3>{t("balance.structural")}</h3>
          <p className="panel-subtitle">{t("balance.structuralSub")}</p>
        </div>
        <Button variant="primary" size="detail-small" onClick={onOpenStructural}>
          {t("balance.open")}
        </Button>
      </div>
    </section>
  )
}
