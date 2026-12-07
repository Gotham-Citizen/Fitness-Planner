// React
import { useState } from "react"

import type { MutableRefObject } from "react"

import type { AppView, Setter, ShowError, Translate, ViewSetter, WorkoutListsSetter } from "./types"

import type { AuthMode } from "../app/useAppUiState"

// Utils
import {
  createWorkoutListWithExercises,
  deleteAccount,
  fetchExercises,
  fetchWorkoutLists,
  saveQuestionnaire,
  updateProfile,
} from "../lib/index"
import { generatePlan } from "../lib/planGenerator"
import { toPlanAnswers } from "../lib/presets"
import { nextOccurrenceISO } from "../lib/schedule"

import type { Exercise } from "../types/exercise"
import type { User, UserQuestionnaire } from "../types/user"
import type { WorkoutList } from "../types/workout"

/** Everything the account/auth flows read from the app shell. */
export type AccountActionsArgs = {
  setUser: Setter<User | null>
  exercises: Exercise[] | null
  language: string
  setView: ViewSetter
  setSelectedExercise: Setter<Exercise | null>
  listsGenerationRef: MutableRefObject<number>
  setWorkoutLists: WorkoutListsSetter
  showError: ShowError
  translate: Translate
  backfillWeighInHistory: (user: User) => Promise<unknown>
  handleLogout: () => void
  authMode: AuthMode
  setAuthMode: Setter<AuthMode>
}

/** One generated list paired with the weekday it was meant for. */
type ScheduledList = { weekday: number; id: string; list: WorkoutList }

/** The questionnaire payload, plus the UI-only "generate a plan" switch. */
type QuestionnaireAnswers = UserQuestionnaire & { generatePlan?: boolean }

// Constants
// Profile saves always send exactly one changed field. Map that field to its
// own error copy so a failed save can't fall through to a different setting's
// message (e.g. meme mode reporting a gender error).
const PROFILE_ERROR_KEYS: Record<string, string> = {
  email: "account.failedEmail",
  gender: "account.failedGender",
  name: "account.failedName",
  bodyweight: "account.failedBodyweight",
  bodyweightUnit: "account.failedBodyweight",
  unit: "account.failedUnit",
  effortScale: "account.failedEffort",
  timerSound: "timer.failed",
  timerPlaySound: "timer.failed",
  timerVibrate: "timer.failed",
  timerFlash: "timer.failed",
  showMuscleBubbles: "account.failedMuscleBubbles",
  memeMode: "account.failedMemeMode",
  language: "account.failedLanguage",
  schedule: "schedule.failed",
}

/**
 * Auth hand-off, signup plan generation, profile saves, questionnaire saves
 * and account deletion. Plan generation preserves each list's weekday slot.
 */
export const useAccountActions = ({
  setUser,
  exercises,
  language,
  setView,
  setSelectedExercise,
  listsGenerationRef,
  setWorkoutLists,
  showError,
  translate,
  backfillWeighInHistory,
  handleLogout,
  authMode,
  setAuthMode,
}: AccountActionsArgs) => {
  // State — authMode is owned by the shell so navigation can switch to the
  // login form before this hook is wired.
  const [questionnaireReturnView, setQuestionnaireReturnView] = useState<AppView>("account")
  const [savingQuestionnaire, setSavingQuestionnaire] = useState(false)

  // Actions
  // Build workout lists from questionnaire answers and make the chosen
  // schedule (fixed week or repeating rotation) active. Shared by signup and
  // by the questionnaire retake. Existing lists stay in the library.
  const createStarterPlan = async (answers: Parameters<typeof generatePlan>[0]) => {
    try {
      const isRotation = answers?.scheduleMode === "rotation"
      const restDays = Math.min(6, Math.max(1, Number(answers?.restDays) || 1))
      // The catalog loads for guests too; refetch when it is missing so a
      // failed or in-flight initial load cannot produce an empty plan.
      const catalog = exercises?.length ? exercises : await fetchExercises()
      const plan = generatePlan(
        isRotation ? { ...answers, daysPerWeek: answers.workoutDays } : answers,
        catalog,
        language,
      )
      // Keep each created list paired with its intended weekday so a failed
      // list never shifts the remaining days onto the wrong schedule slots.
      const scheduled: ScheduledList[] = []
      for (const [index, list] of plan.lists.entries()) {
        try {
          const created = await createWorkoutListWithExercises(list.name, list.exercises)
          scheduled.push({ weekday: plan.weekdays[index], id: created.id, list: created })
        } catch (err) {
          console.error("generatePlan: create list failed", list.name, err)
        }
      }
      if (scheduled.length > 0) {
        // Rotation stores one full cycle (workouts then rest) and repeats it
        // from today; fixed keeps the generated weekday slots.
        const schedule = isRotation
          ? {
              mode: "rotation",
              weekStartsOn: 0,
              rotation: [
                ...scheduled.map(({ id }) => ({ type: "workout", listId: id })),
                ...Array.from({ length: restDays }, () => ({ type: "rest" })),
              ],
              rotationStartedAt: nextOccurrenceISO(new Date().getDay()),
            }
          : {
              mode: "fixed",
              weekStartsOn: 0,
              fixed: Object.fromEntries(scheduled.map(({ weekday, id }) => [String(weekday), id])),
            }
        try {
          const { user: updated } = await updateProfile({ schedule })
          if (updated) setUser(updated)
        } catch (err) {
          console.error("generatePlan: save schedule failed", err)
        }
        // Seed immediately: an in-flight refetch may otherwise paint a stale
        // empty list before the new POSTs land.
        const fresh = scheduled.map(({ list }) => list)
        setWorkoutLists((prev) => [
          ...fresh,
          ...(prev || []).filter((l) => !fresh.some((f) => f.id === l.id)),
        ])
      }
    } catch (err) {
      console.error("generatePlan failed", err)
    }
  }

  // M7 — accept the signup mode and its options; generate starter lists
  // when the signup wizard asked for a plan.
  const handleAuth = async (
    authedUser: User,
    mode = "login",
    options: { generatePlan?: boolean; answers?: Parameters<typeof generatePlan>[0] } = {},
  ) => {
    setUser(authedUser)
    setView("home")
    setSelectedExercise(null)
    await backfillWeighInHistory(authedUser)

    if (mode === "signup" && options?.generatePlan && options?.answers) {
      listsGenerationRef.current += 1
      await createStarterPlan(options.answers)
    }

    try {
      const generation = ++listsGenerationRef.current
      const fresh = await fetchWorkoutLists()
      if (generation === listsGenerationRef.current) setWorkoutLists(fresh)
    } catch (err) {
      console.error("Failed to refresh lists", err)
    }
  }

  const handleUpdateProfile = async (payload: Parameters<typeof updateProfile>[0] = {}) => {
    try {
      const { user: updated } = await updateProfile(payload)
      if (updated) setUser(updated)
      return updated
    } catch (err) {
      console.error(err)
      const field = Object.keys(payload || {})[0]
      const fallbackKey = PROFILE_ERROR_KEYS[field] || "account.failedProfile"
      const message = field === "email" && err?.status === 409 ? translate("errors.emailTaken") : err?.message || translate(fallbackKey)
      showError(message)
      throw err
    }
  }

  const handleUpdateQuestionnaire = async (answers: QuestionnaireAnswers) => {
    setSavingQuestionnaire(true)
    try {
      // `generatePlan` is a UI-only choice — the server stores answers only.
      const { generatePlan: shouldGeneratePlan, ...savedAnswers } = answers || {}
      const { user: updated } = await saveQuestionnaire(savedAnswers)
      if (updated) setUser(updated)
      const planAnswers = toPlanAnswers(savedAnswers)
      if (shouldGeneratePlan && planAnswers) {
        await createStarterPlan(planAnswers)
        try {
          const fresh = await fetchWorkoutLists()
          setWorkoutLists(fresh)
        } catch (err) {
          console.error("Failed to refresh lists", err)
        }
      }
      // Return to whichever view opened the questionnaire once everything is saved.
      setView(questionnaireReturnView)
      return updated
    } catch (err) {
      console.error(err)
      showError(err?.message || translate("account.failedQuestionnaire"))
      throw err
    } finally {
      setSavingQuestionnaire(false)
    }
  }

  const handleDeleteAccount = async () => {
    try {
      await deleteAccount()
    } catch (err) {
      console.error(err)
      showError(err?.message || translate("errors.deleteAccount"))
      throw err
    }
    handleLogout()
  }

  return {
    authMode,
    setAuthMode,
    questionnaireReturnView,
    setQuestionnaireReturnView,
    savingQuestionnaire,
    handleAuth,
    handleUpdateProfile,
    handleUpdateQuestionnaire,
    handleDeleteAccount,
  }
}
