// Components
import { ScrollArea } from "../components/index"

// Bare shell shown until the auth bootstrap answers, so the document keeps the
// app's background and its skip-link target exists on first paint.
export const LoadingScreen = ({ label }: { label: string }) => (
  <ScrollArea id="main-content">
    <section className="loading">
      <span className="spinner" aria-hidden="true"></span> {label}
    </section>
  </ScrollArea>
)
