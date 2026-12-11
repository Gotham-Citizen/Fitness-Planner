import { useTranslation } from "react-i18next"
import type { ReactNode } from "react"

import { useMagneticPointer, useScrollMemory } from "../../hooks/index"

import { InactiveMemeNudge, SearchBar } from "../../components/molecules/index"
import { AuthTemplate } from "../../components/templates/index"

import type { buildInactiveReaction } from "../../lib/memes"
import type { Schedule } from "../../lib/schedule"
import { todayEntry, weekdayName } from "../../lib/schedule"
import { appLocale } from "../../utils/locale"

import type { WorkoutList } from "../../types/workout"

import "./HomePage.css"
import "../../styles/magnetic.css"

/** An inactivity reaction as the nudge card renders it. */
type NudgeReaction = NonNullable<ReturnType<typeof buildInactiveReaction>>

/** What the shell hands the home page. */
export type HomePageProps = {
  banner: ReactNode
  searchQuery: string
  searching: boolean
  onSearchChange: (value: string) => void
  onClearSearch: () => void
  schedule: Schedule | null | undefined
  workoutLists: WorkoutList[]
  startingSession: boolean
  onStartSession: (list: WorkoutList) => void
  inactiveReaction: NudgeReaction | null
  onStartFirstWorkout: () => void
}

/**
 * Home / welcome page. "Today" plan card (when a schedule is set) + search
 * entry — thin composition, no data fetching. (Preset workouts moved to the
 * planner's Programs tab.)
 */
export const HomePage = ({
  banner,
  searchQuery,
  searching,
  onSearchChange,
  onClearSearch,
  schedule,
  workoutLists,
  startingSession,
  onStartSession,
  inactiveReaction,
  onStartFirstWorkout,
}: HomePageProps) => {
  const { t, i18n } = useTranslation()
  const locale = appLocale(i18n.language)
  useScrollMemory("home")
  // Only this start button is magnetic.
  const attachStartRef = useMagneticPointer<HTMLButtonElement>()

  // Resolve today's planned entry; a routine that was deleted after
  // scheduling falls back to the rest state.
  const entry = todayEntry(schedule)
  const plannedList = entry?.type === "workout"
    ? (workoutLists || []).find((l) => l.id === entry.listId) ?? null
    : null
  // The inactivity nudge replaces the Today card entirely when it is shown.
  const showTodayCard = Boolean(schedule) && !inactiveReaction
  const isWorkoutDay = Boolean(plannedList)

  return (
    <AuthTemplate banner={banner} pageTitle={t("home.title")}>
      <section className="welcome">
        {showTodayCard && (
          <section className={`home-today${isWorkoutDay ? " has-workout" : ""}`} aria-label={t("home.todayAria")}>
            <p className="home-today-label">{t("home.today", { day: weekdayName(new Date().getDay(), locale) })}</p>
            {plannedList ? (
              <>
                {/* h2: one level under the page h1. The card comes before the
                    page title on purpose (the task leads), but the outline must
                    never jump from h1 straight to h3. */}
                <h2 className="home-today-name">{plannedList.name}</h2>
                <p className="home-today-meta">{t("lists.exerciseCount", { count: plannedList.exercises?.length ?? 0 })}</p>
                <button
                  ref={attachStartRef}
                  type="button"
                  className="home-today-start magnetic-button"
                  onClick={() => onStartSession?.(plannedList)}
                  disabled={startingSession}
                >
                  <span className="magnetic-inner">
                    {startingSession ? t("lists.starting") : t("home.startToday")}
                  </span>
                </button>
              </>
            ) : (
              <>
                <h2 className="home-today-name">{t("home.restDay")}</h2>
                <p className="home-today-meta">{t("home.restHint")}</p>
              </>
            )}
          </section>
        )}
        <InactiveMemeNudge
          reaction={inactiveReaction}
          onStart={onStartFirstWorkout}
          starting={startingSession}
        />
        <h2>{t("home.title")}</h2>
        <p>
          {t("home.browseLead")} <strong>{t("home.exerciseCount")}</strong> {t("home.browseRest")}
        </p>
        <p>{t("home.saveHint")}</p>
        <SearchBar
          value={searchQuery}
          onChange={onSearchChange}
          placeholder={t("home.searchPh")}
          ariaLabel={t("home.searchLabel")}
          onClear={onClearSearch}
          clearLabel={t("home.clear")}
          showClear={searching}
          barClassName="planner-search-welcome"
        />
      </section>
    </AuthTemplate>
  )
}
