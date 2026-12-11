// React
import { useEffect, useRef } from "react"
import { createPortal } from "react-dom"

// Libraries
import { useTranslation } from "react-i18next"

// Hooks
import { useDialogFocus, useDialogMotion } from "../../../hooks/index"

// Components
import { Button, MemeMedia } from "../../atoms/index"

// Styles
import "./LeavePrompt.css"

/** The meme shown on the prompt, if the current view has one. */
type LeaveReaction = {
  captionKey: string
  captionParams?: Record<string, unknown>
  media: string
}

type LeavePromptProps = {
  open: boolean
  onStay: () => void
  onLeave: () => void
  reaction?: LeaveReaction | null
  postFinish?: boolean
  /** The exercise picker is open; leaving it drops the pending add. */
  addFlow?: boolean
}

export const LeavePrompt = ({ open, onStay, onLeave, reaction = null, postFinish = false, addFlow = false }: LeavePromptProps) => {
  // Params
  const { t } = useTranslation()
  const caption = reaction ? String(t(reaction.captionKey, reaction.captionParams)) : ""
  const copy = addFlow
    ? { title: "pick.leaveTitle", message: "pick.leaveMessage", stay: "pick.leaveStay", leave: "pick.leaveLeave" }
    : postFinish
      ? { title: "session.finishLeaveTitle", message: "session.finishLeaveMessage", stay: "session.finishStay", leave: "session.finishLeave" }
      : { title: "session.leavePromptTitle", message: "session.leavePromptMessage", stay: "session.stay", leave: "session.leave" }

  // State / refs
  const dialogRef = useRef<HTMLDivElement | null>(null)
  const stayButtonRef = useRef<HTMLButtonElement | null>(null)
  const onStayRef = useRef(onStay)
  const { closing, closeWith } = useDialogMotion()

  // Hooks
  useDialogFocus(dialogRef, { enabled: open, initialFocusRef: stayButtonRef })

  // Effects
  useEffect(() => {
    onStayRef.current = onStay
  }, [onStay])

  // Escape stays on the prompt itself: it must resolve to "stay", not just close.
  useEffect(() => {
    if (!open) return undefined
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return
      event.preventDefault()
      closeWith(() => onStayRef.current())
    }
    document.addEventListener("keydown", handleKeyDown)
    return () => document.removeEventListener("keydown", handleKeyDown)
  }, [open, closeWith])

  if (!open) return null

  return createPortal(
    <div
      className="leave-prompt-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="leave-prompt-title"
      aria-describedby={reaction ? "leave-prompt-message leave-prompt-meme-caption" : "leave-prompt-message"}
    >
      <div className={closing ? "leave-prompt-overlay-bg is-closing" : "leave-prompt-overlay-bg"} aria-hidden="true" />
      <div className={closing ? "leave-prompt-content is-closing" : "leave-prompt-content"} ref={dialogRef}>
        <h3 id="leave-prompt-title" className="leave-prompt-title">
          {t(copy.title)}
        </h3>
        <p id="leave-prompt-message" className="leave-prompt-message">
          {String(t(copy.message))}
        </p>
        {reaction && (
          <div className="leave-prompt-meme">
            <MemeMedia src={reaction.media} alt={String(t("meme.mediaAlt", { caption }))} />
            <p id="leave-prompt-meme-caption" className="leave-prompt-meme-caption">{caption}</p>
          </div>
        )}
        <div className="leave-prompt-actions">
          <Button ref={stayButtonRef} variant="primary" onClick={() => closeWith(onStay)}>
            {String(t(copy.stay))}
          </Button>
          <Button variant="ghost" onClick={() => closeWith(onLeave)}>
            {String(t(copy.leave))}
          </Button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
