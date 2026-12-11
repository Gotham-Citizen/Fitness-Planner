import type { ReactNode } from "react"

// Components
import { BackToTop, ScrollArea } from "../../atoms/index"

// Styles
import "./JournalTemplate.css"

/**
 * Journal layout (template): journal view + stat cards + pending-add banner,
 * no sidebar.
 * Slots only — no data fetching.
 */
export const JournalTemplate = ({
  banner,
  pageTitle,
  journal,
  cards,
}: {
  banner?: ReactNode
  pageTitle?: ReactNode
  cards?: ReactNode
  journal: ReactNode
}) => {
  return (
    <div className="app-body">
      <ScrollArea id="main-content">
        {pageTitle ? <h1 className="visually-hidden">{pageTitle}</h1> : null}
        {journal}
        {cards}
        {banner}
      </ScrollArea>
      <BackToTop />
    </div>
  )
}
