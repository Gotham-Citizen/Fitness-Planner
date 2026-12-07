import { Trans, useTranslation } from "react-i18next"
import type { MouseEvent } from "react"

import { BrandLogo, Button } from "../../atoms/index"
import { ProfileDropdown } from "../../molecules/index"

import "./AppHeader.css"

/** The nav destinations the header itself links to. */
export type AppHeaderNav = "home" | "planner" | "workouts" | "journal" | "balance"

/** What the header renders; it only navigates, it never fetches. */
export type AppHeaderProps = {
  /** The App view id; compared against the nav highlights below. */
  view: string
  /** The view a history summary returns to, so Journal stays lit. */
  historyReturnView?: string | null
  authenticated: boolean
  userName?: string
  onGoHome: () => void
  onNavigate: (view: AppHeaderNav) => void
  onLogin: () => void
  onOpenAccount: () => void
  onOpenFriends: () => void
  onOpenShop: () => void
  hasAlert?: boolean
}

/**
 * Top app header (organism). Pure navigation shell — no data fetching.
 * `view` is the App view id; `onNavigate(view)` switches views.
 */
export const AppHeader = ({
  view,
  historyReturnView,
  authenticated,
  userName,
  onGoHome,
  onNavigate,
  onLogin,
  onOpenAccount,
  onOpenFriends,
  onOpenShop,
  hasAlert = false,
}: AppHeaderProps) => {
  const { t } = useTranslation()
  const isJournalActive = view === "journal" || view === "workout-history" || (view === "history-summary" && ["journal", "workout-history"].includes(historyReturnView ?? ""))
  const isBalanceActive = view === "balance" || view === "structural-balance"
  const isAccountActive = ["account", "timer-alerts", "friends", "pk-history", "questionnaire", "plan-schedule", "points-shop"].includes(view)

  return (
    <header className="app-header">
      <a href="/" className="brand" onClick={(e: MouseEvent<HTMLAnchorElement>) => { e.preventDefault(); onGoHome(); }}>
        <span className="brand-mark" aria-hidden="true"><BrandLogo /></span> Fitness Planner
      </a>
      <nav className="header-nav">
        <Button variant="nav" active={view === "home"} onClick={() => onNavigate("home")}>
          {t("nav.home")}
        </Button>
        <Button variant="nav" active={view === "planner"} onClick={() => onNavigate("planner")}>
          {t("nav.buildPlan")}
        </Button>
        <Button variant="nav" active={view === "workouts"} onClick={() => onNavigate("workouts")}>
          {t("nav.myWorkouts")}
        </Button>
        <Button variant="nav" active={isJournalActive} onClick={() => onNavigate("journal")}>
          {t("nav.journal")}
        </Button>
        <Button variant="nav" active={isBalanceActive} onClick={() => onNavigate("balance")}>
          {t("nav.stats")}
        </Button>
      </nav>
      <div className="header-actions">
        {authenticated ? (
          <ProfileDropdown
            triggerClassName={`header-user${isAccountActive ? " is-active" : ""}`}
            hasAlert={hasAlert}
            onFriends={onOpenFriends}
            onShop={onOpenShop}
            onAccount={onOpenAccount}
          >
            <span className="header-user-greeting">
              <Trans
                i18nKey="nav.hi"
                values={{ name: userName }}
                components={[<span className="header-user-name" />]}
              />
            </span>
          </ProfileDropdown>
        ) : (
          <Button className="nav-login" onClick={onLogin}>
            {t("nav.getStarted")}
          </Button>
        )}
      </div>
    </header>
  )
}
