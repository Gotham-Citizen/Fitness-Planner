// React
import type { ComponentPropsWithoutRef, ElementType } from "react"

// Styles
import { applyCssStyle } from "../../../utils/index"

// Styles
import "./StaggeredEntry.css"

/* Delay between two adjacent items; the full run stays under ~500ms. */
const DEFAULT_STEP_MS = 100

/** Tags this wrapper is used with (it must keep the row's semantics). */
type StaggeredTag = "div" | "section" | "article" | "li" | "ul" | "ol" | "span" | "header" | "footer"

type StaggeredEntryProps = {
  as?: StaggeredTag
  /** Item's position in the stagger. */
  index?: number
  /** Delay between adjacent items, in ms. */
  step?: number
} & ComponentPropsWithoutRef<"div">

/**
 * Fades one content item in, slightly after the one before it.
 *
 * The wrapper renders immediately (only opacity/transform animate), so the
 * page shell and background paint on the first frame while the content
 * arrives item by item. With `prefers-reduced-motion: reduce` the animation is
 * skipped entirely and everything is visible at once.
 *
 * `index` is the item's position in the stagger; pass `as` to keep the
 * element's semantics (for example `as="section"`).
 */
export const StaggeredEntry = ({
  as = "div",
  index = 0,
  step = DEFAULT_STEP_MS,
  className = "",
  style,
  children,
  ...rest
}: StaggeredEntryProps) => {
  const Tag = as as ElementType
  return (
    <Tag
      ref={(el: HTMLElement | null) => applyCssStyle(el, { "--stagger-index": index, "--stagger-step": `${step}ms`, ...style })}
      className={`staggered-entry${className ? ` ${className}` : ""}`}
      {...rest}
    >
      {children}
    </Tag>
  )
}
