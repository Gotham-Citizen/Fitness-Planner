import { BackToTop } from "../../atoms/index.js"

/**
 * Workouts layout (template): banner + main content + recovery sidebar.
 * Slots only — no data fetching.
 */
export const WorkoutsTemplate = ({ banner, pageTitle, main, sidebar }) => {
  return (
    <div className={sidebar ? "app-body has-panel" : "app-body"}>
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
