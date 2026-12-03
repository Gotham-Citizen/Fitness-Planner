// Components
import { BackToTop, ScrollArea } from "../../atoms/index.js"

// Styles
import "./JournalTemplate.css"

/**
 * Journal layout (template): banner + journal view + stat cards, no sidebar.
 * Slots only — no data fetching.
 */
export const JournalTemplate = ({ banner, pageTitle, journal, cards }) => {
  return (
    <div className="app-body">
      <ScrollArea id="main-content">
        {pageTitle ? <h1 className="visually-hidden">{pageTitle}</h1> : null}
        {banner}
        {journal}
        {cards}
      </ScrollArea>
      <BackToTop />
    </div>
  )
}
