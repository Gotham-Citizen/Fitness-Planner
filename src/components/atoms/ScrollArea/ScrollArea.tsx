// React
import type { ReactNode } from "react"

// Hooks
import { useOverscrollBounce } from "../../../hooks/index"

/**
 * The app's page scroll container. Content sits in an inner wrapper so the
 * overscroll bounce can translate it without moving the scrolling element.
 */
type ScrollAreaProps = {
  /** Landmark id, e.g. "main-content" for skip links. */
  id?: string
  children?: ReactNode
}

export const ScrollArea = ({ id, children }: ScrollAreaProps) => {
  const contentRef = useOverscrollBounce()
  return (
    <main className="app-main" id={id} tabIndex={-1}>
      <div className="app-main-inner" ref={contentRef}>
        {children}
      </div>
    </main>
  )
}
