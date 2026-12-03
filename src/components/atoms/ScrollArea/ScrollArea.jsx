// Hooks
import { useOverscrollBounce } from "../../../hooks/index.js"

/**
 * The app's page scroll container. Content sits in an inner wrapper so the
 * overscroll bounce can translate it without moving the scrolling element.
 */
export const ScrollArea = ({ id, children }) => {
  const contentRef = useOverscrollBounce()
  return (
    <main className="app-main" id={id}>
      <div className="app-main-inner" ref={contentRef}>
        {children}
      </div>
    </main>
  )
}
