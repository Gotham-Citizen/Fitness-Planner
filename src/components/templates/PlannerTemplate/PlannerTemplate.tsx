import type { ReactNode } from "react"

// Components
import { BackToTop, ScrollArea } from "../../atoms/index"

/**
 * Planner layout (template): main content + library sidebar + pending-add
 * banner.
 * Slots only — no data fetching.
 */
export const PlannerTemplate = ({
  banner,
  pageTitle,
  main,
  sidebar,
}: {
  banner?: ReactNode
  pageTitle?: ReactNode
  sidebar?: ReactNode
  main: ReactNode
}) => {
  return (
    <div className={sidebar ? "app-body has-panel is-planner" : "app-body"}>
      <ScrollArea id="main-content">
        {pageTitle ? <h1 className="visually-hidden">{pageTitle}</h1> : null}
        {main}
        {banner}
      </ScrollArea>
      {sidebar}
      <BackToTop />
    </div>
  )
}
