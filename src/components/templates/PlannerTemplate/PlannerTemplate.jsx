// Components
import { BackToTop, ScrollArea } from "../../atoms/index.js"

/**
 * Planner layout (template): banner + main content + library sidebar.
 * Slots only — no data fetching.
 */
export const PlannerTemplate = ({ banner, pageTitle, main, sidebar }) => {
  return (
    <div className={sidebar ? "app-body has-panel is-planner" : "app-body"}>
      <ScrollArea id="main-content">
        {pageTitle ? <h1 className="visually-hidden">{pageTitle}</h1> : null}
        {banner}
        {main}
      </ScrollArea>
      {sidebar}
      <BackToTop />
    </div>
  )
}