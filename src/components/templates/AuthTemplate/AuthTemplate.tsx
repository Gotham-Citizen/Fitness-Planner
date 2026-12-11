import type { ReactNode } from "react"

// Components
import { BackToTop, ScrollArea } from "../../atoms/index"

/**
 * Single-column layout (template): centered content + pending-add banner, no
 * sidebar.
 * Used for auth, home, session, summary, history, balance, account, timer.
 * Slots only — no data fetching.
 */
export const AuthTemplate = ({
  banner,
  pageTitle,
  children,
}: {
  banner?: ReactNode
  pageTitle?: ReactNode
  children: ReactNode
}) => {
  return (
    <div className="app-body">
      <ScrollArea id="main-content">
        {pageTitle ? <h1 className="visually-hidden">{pageTitle}</h1> : null}
        {children}
        {banner}
      </ScrollArea>
      <BackToTop />
    </div>
  )
}
