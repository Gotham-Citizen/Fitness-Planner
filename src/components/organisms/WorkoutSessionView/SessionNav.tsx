// Libraries
import { useTranslation } from "react-i18next"

// Components
import { Button } from "../../atoms/index"

// Narrow screens swap the Previous / Next labels for a bold chevron so the
// movement counter in the middle keeps its room.
type SessionNavProps = {
  activeIndex: number
  lastIndex: number
  total: number
  onPrevious: () => void
  onNext: () => void
  onFinish: () => void
}

const NavArrow = ({ direction }: { direction: "prev" | "next" }) => (
  <svg className="session-nav-arrow" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <path
      d={direction === "prev" ? "M14.5 4.5 7 12l7.5 7.5" : "M9.5 4.5 17 12l-7.5 7.5"}
      fill="none"
      stroke="currentColor"
      strokeWidth="3.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
)

/** Movement stepper: previous / counter / next-or-finish. */
export const SessionNav = ({
  activeIndex,
  lastIndex,
  total,
  onPrevious,
  onNext,
  onFinish,
}: SessionNavProps) => {
  const { t } = useTranslation()

  return (
    <div className="session-nav">
      <Button
        variant="ghost"
        className="session-nav-step"
        onClick={onPrevious}
        disabled={activeIndex <= 0}
        aria-label={t("session.previous")}
      >
        <NavArrow direction="prev" />
        <span className="session-nav-label">{t("session.previous")}</span>
      </Button>
      <span className="session-nav-count">{t("session.movementOf", { n: activeIndex + 1, total })}</span>
      {activeIndex < lastIndex ? (
        <Button
          variant="ghost"
          className="session-nav-step"
          onClick={onNext}
          aria-label={t("session.next")}
        >
          <NavArrow direction="next" />
          <span className="session-nav-label">{t("session.next")}</span>
        </Button>
      ) : (
        <Button className="finish-session-button" onClick={onFinish}>
          <span className="finish-full-label">{t("session.finish")}</span>
          <span className="finish-short-label">{t("session.finishShort")}</span>
        </Button>
      )}
    </div>
  )
}
