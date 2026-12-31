import { type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, useRef } from "react";

import { useTranslation } from "react-i18next"

import { applyCssStyle } from "../../../utils/index"

import "./MobileTabBar.css"

const TABS = [
  { id: "home", key: "tabs.home", icon: "home" },
  { id: "planner", key: "tabs.search", icon: "search" },
  { id: "workouts", key: "tabs.workouts", icon: "workouts" },
  { id: "journal", key: "tabs.journal", icon: "journal" },
  { id: "balance", key: "tabs.stats", icon: "stats" },
] as const

// 24x24 tab icons tinted via currentColor, matching the TileIcon aesthetic
// in WorkoutJournalView.jsx. Most are outline strokes, while the home tab is
// a filled house icon authored in 24x24 space. The workouts tab is a filled
// rotated dumbbell authored in 500x500 space (scaled 24/500), and the journal
// tab is a filled bookmark icon authored in 16x16 space. Each glyph is scaled
// around the 24x24 centre so all tabs match the journal bookmark's footprint.
const TAB_ICONS = {
  home: (
    <g transform="translate(12 12) scale(1.2) translate(-12 -12)">
      <path
        fill="currentColor"
        stroke="none"
        d="M 12.023438 2 A 0.750075 0.750075 0 0 0 11.619141 2.1035156 L 2.1191406 7.6914062 A 0.75033057 0.75033057 0 1 0 2.8808594 8.984375 L 3 8.9140625 L 3 20.25 A 0.750075 0.750075 0 0 0 3.75 21 L 20.25 21 A 0.750075 0.750075 0 0 0 21 20.25 L 21 8.9140625 L 21.119141 8.984375 A 0.75033037 0.75033037 0 1 0 21.880859 7.6914062 L 12.380859 2.1035156 A 0.750075 0.750075 0 0 0 12.023438 2 z M 12 3.6210938 L 19.5 8.03125 L 19.5 19.5 L 16 19.5 L 16 11.75 A 0.750075 0.750075 0 0 0 15.25 11 L 8.75 11 A 0.750075 0.750075 0 0 0 8 11.75 L 8 19.5 L 4.5 19.5 L 4.5 8.03125 L 12 3.6210938 z M 9.5 12.5 L 14.5 12.5 L 14.5 19.5 L 9.5 19.5 L 9.5 12.5 z"
      />
    </g>
  ),
  search: (
    <g transform="translate(12 12) scale(1.2) translate(-12 -12)">
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="M15.3 15.3 21 21" />
    </g>
  ),
  workouts: (
    <g
      fill="currentColor"
      stroke="none"
      transform="scale(0.066) rotate(-45 250 250)"
    >
      {/* Center bar / handle */}
      <rect x="163.0" y="235" width="174.0" height="30" rx="15" ry="15" />
      {/* Inner plates */}
      <rect x="163.0" y="160" width="36" height="180" rx="18" ry="18" />
      <rect x="301.0" y="160" width="36" height="180" rx="18" ry="18" />
      {/* Outer plates */}
      <rect x="118.0" y="185" width="40" height="130" rx="18" ry="18" />
      <rect x="342.0" y="185" width="40" height="130" rx="18" ry="18" />
      {/* End caps */}
      <rect x="93.0" y="225" width="20" height="50" rx="10" ry="10" />
      <rect x="387.0" y="225" width="20" height="50" rx="10" ry="10" />
    </g>
  ),
  journal: (
    // Journal bookmark by Bootstrap (https://github.com/twbs/icons), MIT, via SVG Repo.
    <g fill="currentColor" stroke="none" transform="scale(1.5)">
      <path
        fillRule="evenodd"
        d="M6 8V1h1v6.117L8.743 6.07a.5.5 0 0 1 .514 0L11 7.117V1h1v7a.5.5 0 0 1-.757.429L9 7.083 6.757 8.43A.5.5 0 0 1 6 8z"
      />
      <path d="M3 0h10a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2v-1h1v1a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1V2a1 1 0 0 0-1-1H3a1 1 0 0 0-1 1v1H1V2a2 2 0 0 1 2-2z" />
      <path d="M1 5v-.5a.5.5 0 0 1 1 0V5h.5a.5.5 0 0 1 0 1h-2a.5.5 0 0 1 0-1H1zm0 3v-.5a.5.5 0 0 1 1 0V8h.5a.5.5 0 0 1 0 1h-2a.5.5 0 0 1 0-1H1zm0 3v-.5a.5.5 0 0 1 1 0v.5h.5a.5.5 0 0 1 0 1h-2a.5.5 0 0 1 0-1H1z" />
    </g>
  ),
  stats: (
    <g transform="translate(12 12) scale(1.25) translate(-12 -12)">
      <path d="M4 4v15.5h16" />
      <path d="M8.5 15.5v-4M12.5 15.5V8M16.5 15.5v-6.5" />
    </g>
  ),
}

const TabIcon = ({ name }: { name: keyof typeof TAB_ICONS }) => {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {TAB_ICONS[name]}
    </svg>
  )
}

/**
 * Bottom tab bar for small screens (≤1024px). Rendered always; CSS hides it
 * on larger viewports. `active` is one of the tab ids; `onNavigate` receives
 * the tab id and maps to the App's existing view navigation.
 */
// Horizontal travel (px) before a press on the bar turns into a drag.
const DRAG_START_PX = 6
// Vertical travel that means "this was a page scroll, not a tab drag".
const DRAG_CANCEL_PX = 24

/** A press-and-drag along the bar, from pointerdown to release. */
type TabDrag = {
  id: number
  startX: number
  startY: number
  /** Segment the press started on; null when the bar had no width yet. */
  index: number | null
  active: boolean
}

type MobileTabBarProps = {
  /** Id of the active tab, or a view id that is not one of the five. */
  active: string | null
  onNavigate: (tabId: string) => void
}

const clampIndex = (n: number, max: number) => Math.min(max, Math.max(0, n))

export const MobileTabBar = ({ active, onNavigate }: MobileTabBarProps) => {
  const { t } = useTranslation()
  // -1 when the current view is not one of the five tabs (friends, a drill-
  // down, the auth gate): no label is "near", so the gradient stays off.
  const activeIndex = TABS.findIndex((tab) => tab.id === active)
  const tabsRef = useRef<Array<HTMLButtonElement | null>>([])
  const barRef = useRef<HTMLElement | null>(null)
  const dragRef = useRef<TabDrag | null>(null)

  // Segment under the pointer: the buttons share the bar width equally, so the
  // index is just the horizontal position scaled by the tab count.
  const indexAt = (clientX: number) => {
    const rect = barRef.current?.getBoundingClientRect()
    if (!rect || rect.width <= 0) return null
    return clampIndex(Math.floor(((clientX - rect.left) / rect.width) * TABS.length), TABS.length - 1)
  }

  // Press and drag: the selection follows the pointer, crossing Home → Search →
  // Workouts (and back) without waiting for a release. Taps still navigate
  // through the button's own click handler.
  const handlePointerDown = (event: ReactPointerEvent<HTMLElement>) => {
    if (event.button != null && event.button > 0) return
    dragRef.current = {
      id: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      index: indexAt(event.clientX),
      active: false,
    }
  }

  const handlePointerMove = (event: ReactPointerEvent<HTMLElement>) => {
    const drag = dragRef.current
    if (!drag || event.pointerId !== drag.id) return
    const dx = event.clientX - drag.startX
    const dy = event.clientY - drag.startY
    if (!drag.active) {
      // Vertical movement keeps the page scroll; abandon the drag.
      if (Math.abs(dy) > DRAG_CANCEL_PX && Math.abs(dy) > Math.abs(dx)) {
        dragRef.current = null
        return
      }
      if (Math.abs(dx) < DRAG_START_PX || Math.abs(dx) <= Math.abs(dy)) return
      drag.active = true
      try {
        barRef.current?.setPointerCapture?.(event.pointerId)
      } catch {
        // Capture is optional: the drag keeps tracking without it.
      }
    }
    const next = indexAt(event.clientX)
    if (next == null || next === drag.index) return
    drag.index = next
    onNavigate(TABS[next].id)
  }

  const endDrag = (event?: ReactPointerEvent<HTMLElement>) => {
    const drag = dragRef.current
    if (!drag) return
    if (event && event.pointerId !== drag.id) return
    dragRef.current = null
    if (barRef.current?.hasPointerCapture?.(drag.id)) {
      barRef.current.releasePointerCapture(drag.id)
    }
  }

  const handleKeyDown = (e: ReactKeyboardEvent<HTMLButtonElement>, index: number) => {
    let newIndex
    if (e.key === "ArrowRight") {
      newIndex = (index + 1) % TABS.length
    } else if (e.key === "ArrowLeft") {
      newIndex = (index - 1 + TABS.length) % TABS.length
    } else if (e.key === "Home") {
      newIndex = 0
    } else if (e.key === "End") {
      newIndex = TABS.length - 1
    } else {
      return
    }
    e.preventDefault()
    tabsRef.current[newIndex]?.focus()
    onNavigate(TABS[newIndex].id)
  }

  return (
    <nav
      ref={barRef}
      className="mobile-tabbar"
      data-swipe-labels=""
      aria-label={t("common.primary")}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
    >
      {TABS.map((tab, index) => {
        const isSelected = active === tab.id
        return (
          <button
            ref={(el) => {
              tabsRef.current[index] = el
              applyCssStyle(el, { "--d": activeIndex < 0 ? 99 : index - activeIndex })
            }}
            key={tab.id}
            type="button"
            className={`tabbar-button${isSelected ? " is-active" : ""}`}
            data-swipe-label=""
            aria-current={isSelected ? "page" : undefined}
            id={`tab-${tab.id}`}
            tabIndex={isSelected ? 0 : -1}
            onClick={() => onNavigate(tab.id)}
            onKeyDown={(e) => handleKeyDown(e, index)}
          >
            <span className="tabbar-icon" aria-hidden="true"><TabIcon name={tab.icon} /></span>
            <span className="tabbar-label">{t(tab.key)}</span>
          </button>
        )
      })}
    </nav>
  )
}