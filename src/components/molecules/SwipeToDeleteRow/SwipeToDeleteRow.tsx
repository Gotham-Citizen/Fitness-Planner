import type { ComponentPropsWithoutRef, CSSProperties, ElementType, PointerEvent as ReactPointerEvent, ReactNode } from "react"

// Hooks
import { useMediaQuery } from "../../../hooks/index"

import { SWIPE_QUERY } from "./swipeToDeleteRowModel"
import { useRowSwipe } from "./useRowSwipe"
// Components
import { Button } from "../../atoms"

// Utils
import { applyCssStyle } from "../../../utils/index"

// Styles
import "./SwipeToDeleteRow.css"

/**
 * Row wrapper that adds the phone delete gesture to a list row: the content
 * slides over a danger action. The pull works from anywhere in
 * `.swipe-row-content` — its buttons and fields included, not just the gaps
 * between them — and in both directions: the content travels toward the action
 * by the distance the finger moves, whichever way the pull starts.
 *
 * A pull released past 10% of the row's width latches the row open; the delete
 * itself only runs when the revealed button is tapped. Pulling an open row a
 * short distance closes it again, and a tap anywhere else on it closes it too.
 * Above 1024px the gesture stays dormant so the caller's own delete affordance
 * is the only one.
 *
 * The wrapper is the row's box, so its own transform (long-press drag-to-
 * reorder) and the swipe on the inner content never fight over one transform.
 */
type SwipeRowTag = "div" | "li" | "ul" | "section" | "article"

export type SwipeToDeleteRowProps = {
  /** Return `false` to keep the row open (e.g. the delete call failed). */
  onDelete?: () => boolean | void | Promise<boolean | void>
  /** Accessible name for the revealed delete action. */
  deleteLabel: string
  disabled?: boolean
  /** Render as a list row when the parent is a `<ul>`. */
  as?: SwipeRowTag
  children?: ReactNode
  /** Styles written through the CSSOM, so no inline `style` attribute is rendered. */
  cssStyle?: CSSProperties
  /** Optional long-press drag-to-reorder handlers, spread in by the caller. */
  onPointerDown?: (event: ReactPointerEvent<HTMLElement>) => void
} & Omit<ComponentPropsWithoutRef<"div">, "onDelete" | "children" | "style">

export const SwipeToDeleteRow = ({
  onDelete,
  deleteLabel,
  disabled = false,
  className = "",
  cssStyle,
  children,
  as = "div",
  onPointerDown,
  ...rest
}: SwipeToDeleteRowProps) => {
  const Tag = as as ElementType
  const enabled = useMediaQuery(SWIPE_QUERY)
  const { rootRef, busy, open, swiping, commit, pointerHandlers } = useRowSwipe({ enabled, disabled, onDelete, onPointerDown })

  const cls = ["swipe-row", swiping ? "is-swiping" : "", open ? "is-open" : "", busy ? "is-busy" : "", className]
    .filter(Boolean)
    .join(" ")

  return (
    <Tag
      ref={(el: HTMLElement | null) => {
        rootRef.current = el
        applyCssStyle(el, cssStyle)
      }}
      className={cls}
      {...rest}
      {...pointerHandlers}
    >
      <div className="swipe-row-action">
        <Button
          variant="ghost"
          tone="danger-text"
          className="swipe-row-action__button"
          tabIndex={open ? 0 : -1}
          disabled={disabled || busy}
          onClick={() => {
            void commit()
          }}
        >
          {deleteLabel}
        </Button>
      </div>

      <div className="swipe-row-content">{children}</div>
    </Tag>
  )
}
