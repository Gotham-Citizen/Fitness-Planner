// React
import { type ReactNode, useEffect, useRef } from "react";

// Libraries
import { useTranslation } from "react-i18next"

// Hooks
import { type ShowError, type Translate, usePkMatch } from "../../hooks/index"

import { AuthTemplate, PkMatchView } from "../../components/index"
// Components
import type { PkSessionOpen } from "../usePkFlow"

import type { PkMatch, User } from "../../types/index"

/** What the shell hands the PK match page. */
export type PkPageProps = {
  banner: ReactNode
  matchId: string | null
  user: User | null
  showError: ShowError
  translate: Translate
  onOpenExercisePicker: (matchId: string, addedIds?: string[]) => void
  onStartSession: (open: PkSessionOpen) => void
  onResumeSession: (match: PkMatch) => void
  onOpenResult: (matchId: string) => void
  onBack: () => void
}

/**
 * PK match route: invite, exercise votes, live session and result hand-off.
 *
 * Both players must confirm ready before anyone trains. Ready only builds the
 * caller's session; entering happens when the server flips the match to
 * `active`, so both clients start from the same authoritative timestamp.
 */
export const PkPage = ({
  banner,
  matchId,
  user,
  showError,
  translate,
  onOpenExercisePicker,
  onStartSession,
  onResumeSession,
  onOpenResult,
  onBack,
}: PkPageProps) => {
  const { t } = useTranslation()
  const { match, closedReason, busy, refresh, respond, respondProposal, ready, cancel } = usePkMatch({
    matchId,
    selfId: user?.id,
    showError,
    translate,
  })

  // Entering is one-way per match: a poll (or a double click) that reports
  // `active` again must not restart the session.
  const enteredMatchRef = useRef<string | null>(null)
  const enterRef = useRef(onStartSession)
  useEffect(() => {
    enterRef.current = onStartSession
  }, [onStartSession])

  const enterSession = (data: PkSessionOpen | null | undefined) => {
    // Only a match the server has marked active (both players ready) may be
    // entered; a waiting match keeps this screen visible.
    const activeMatch = data?.match
    if (activeMatch?.status !== "active") return false
    const open = data as PkSessionOpen
    if (!open.session?.id || !open.list?.id) return false
    const id = activeMatch.id || matchId
    if (enteredMatchRef.current === id) return false
    enteredMatchRef.current = id
    enterRef.current?.({ match: activeMatch, session: open.session, list: open.list })
    return true
  }

  const handleRespond = async (accept: boolean) => {
    const next = await respond(accept)
    if (!accept && !next) onBack?.()
  }

  const handleReady = async () => {
    const data = await ready()
    // Waiting: stay on this screen until the opponent also confirms.
    if (!enterSession(data)) refresh()
  }

  // The opponent confirmed: the poll / realtime notify turn the match active,
  // and this client pulls its own session (idempotent ready) and enters once.
  const status = match?.status
  const selfFinished = Boolean(match?.self?.finishedAt)
  useEffect(() => {
    if (!matchId || status !== "active" || selfFinished) return undefined
    if (enteredMatchRef.current === matchId) return undefined
    let cancelled = false
    Promise.resolve()
      .then(() => ready())
      .then((data) => {
        if (cancelled) return
        if (!enterSession(data)) refresh()
      })
      .catch(() => {})
    return () => { cancelled = true }
    // Ready is stable per match; re-running is guarded by enteredMatchRef.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matchId, status, selfFinished])

  // Exercises already proposed or approved in this match show as Added in the
  // picker, so the same movement cannot be added twice.
  const pickedIds = match
    ? [...new Set([
        ...(match.exercises ?? []).map((item) => String(item.exerciseId)),
        ...(match.proposals ?? [])
          .filter((item) => item.status === "pending" || item.status === "approved")
          .map((item) => String(item.exerciseId)),
      ])]
    : []

  return (
    <AuthTemplate banner={banner} pageTitle={t("pk.title")}>
      <PkMatchView
        match={match}
        userId={user?.id}
        closedReason={closedReason}
        busy={busy}
        loading={!match && !closedReason}
        onRespond={(accept: boolean) => { handleRespond(accept).catch(() => {}) }}
        onOpenExercisePicker={() => {
          if (!matchId) return
          if (pickedIds.length) onOpenExercisePicker(matchId, pickedIds)
          else onOpenExercisePicker(matchId)
        }}
        onRespondProposal={(proposalId: string, approve: boolean) => { respondProposal(proposalId, approve).catch(() => {}) }}
        onReady={() => { handleReady().catch(() => {}) }}
        onCancel={() => { cancel().then(() => { onBack?.() }).catch(() => {}) }}
        onResume={onResumeSession}
        onOpenResult={onOpenResult}
        onBack={onBack}
      />
    </AuthTemplate>
  )
}
