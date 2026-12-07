// React
import { useEffect, useRef } from "react"

// Libraries
import { useTranslation } from "react-i18next"
import type { ReactNode } from "react"

// Hooks
import { usePkMatch } from "../../hooks/index"
import type { ShowError, Translate } from "../../hooks/types"

// Components
import { AuthTemplate, PkMatchView } from "../../components/index"
import type { PkSessionOpen } from "../usePkFlow"

import type { PkMatch } from "../../types/pk"
import type { User } from "../../types/user"

/** What the shell hands the PK match page. */
export type PkPageProps = {
  banner: ReactNode
  matchId: string | null
  user: User | null
  showError: ShowError
  translate: Translate
  onOpenExercisePicker: (matchId: string) => void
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
    if (data?.match?.status !== "active") return false
    if (!data?.session?.id || !data?.list?.id) return false
    const id = data.match?.id || matchId
    if (enteredMatchRef.current === id) return false
    enteredMatchRef.current = id
    enterRef.current?.({ match: data.match || match, session: data.session, list: data.list })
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

  return (
    <AuthTemplate banner={banner} pageTitle={t("pk.title")}>
      <PkMatchView
        match={match}
        userId={user?.id}
        closedReason={closedReason}
        busy={busy}
        loading={!match && !closedReason}
        onRespond={(accept: boolean) => { handleRespond(accept).catch(() => {}) }}
        onOpenExercisePicker={() => { if (matchId) onOpenExercisePicker(matchId) }}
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
