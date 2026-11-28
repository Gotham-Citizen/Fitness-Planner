import { BackToTop } from "../../atoms/index.js"

/**
 * Planner layout (template): banner + main content + library sidebar.
 * Slots only — no data fetching.
 */
export const PlannerTemplate = ({ banner, pageTitle, main, sidebar }) => {
  return (
    <div className={sidebar ? "app-body has-panel is-planner" : "app-body"}>
      <main className="app-main" id="main-content">
        {pageTitle ? <h1 className="visually-hidden">{pageTitle}</h1> : null}
        {banner}
        {main}
      </main>
      {sidebar}
      <BackToTop />
    </div>
  )
}