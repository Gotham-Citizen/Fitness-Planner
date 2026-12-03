// Components
import { BackToTop, ScrollArea } from "../../atoms/index.js"

/**
 * Single-column layout (template): banner + centered content, no sidebar.
 * Used for auth, home, session, summary, history, balance, account, timer.
 * Slots only — no data fetching.
 */
export const AuthTemplate = ({ banner, pageTitle, children }) => {
  return (
    <div className="app-body">
      <ScrollArea id="main-content">
        {pageTitle ? <h1 className="visually-hidden">{pageTitle}</h1> : null}
        {banner}
        {children}
      </ScrollArea>
      <BackToTop />
    </div>
  )
}
