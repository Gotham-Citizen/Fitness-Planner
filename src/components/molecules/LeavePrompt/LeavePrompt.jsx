// React
import { useEffect, useRef } from "react"
import { createPortal } from "react-dom"

// Libraries
import { useTranslation } from "react-i18next"

// Components
import { Button, MemeMedia } from "../../atoms/index.js"

// Styles
import "./LeavePrompt.css"

export const LeavePrompt = ({ open, onStay, onLeave, reaction = null, postFinish = false }) => {
  // Params
  const { t } = useTranslation()
  const caption = reaction ? t(reaction.captionKey, reaction.captionParams) : ""
  const copy = postFinish
    ? { title: "session.finishLeaveTitle", message: "session.finishLeaveMessage", stay: "session.finishStay", leave: "session.finishLeave" }
    : { title: "session.leavePromptTitle", message: "session.leavePromptMessage", stay: "session.stay", leave: "session.leave" }

  // State / refs
  const dialogRef = useRef(null)
  const stayButtonRef = useRef(null)
  const previousActiveElement = useRef(null)
  const focusTimeoutRef = useRef(null)
  const onStayRef = useRef(onStay)

  // Hooks
  useEffect(() => {
    onStayRef.current = onStay
  }, [onStay])

  // Effects — external focus/DOM sync only.
  useEffect(() => {
    if (!open) return

    const backgroundElements = [
      document.getElementById("root"),
      document.querySelector(".skip-link"),
    ].filter(Boolean)
    const previousInert = backgroundElements.map((el) => el.inert)
    backgroundElements.forEach((el) => { el.inert = true })

    previousActiveElement.current = document.activeElement

    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        e.preventDefault()
        onStayRef.current()
      }
    }

    const trapFocus = (e) => {
      if (e.key !== "Tab" || !dialogRef.current) return

      const focusableElements = dialogRef.current.querySelectorAll(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
      )
      const firstElement = focusableElements[0]
      const lastElement = focusableElements[focusableElements.length - 1]

      if (e.shiftKey && document.activeElement === firstElement) {
        e.preventDefault()
        lastElement.focus()
      } else if (!e.shiftKey && document.activeElement === lastElement) {
        e.preventDefault()
        firstElement.focus()
      }
    }

    document.addEventListener("keydown", handleKeyDown)
    document.addEventListener("keydown", trapFocus)

    focusTimeoutRef.current = setTimeout(() => stayButtonRef.current?.focus(), 0)

    return () => {
      if (focusTimeoutRef.current) clearTimeout(focusTimeoutRef.current)
      document.removeEventListener("keydown", handleKeyDown)
      document.removeEventListener("keydown", trapFocus)
      backgroundElements.forEach((el, i) => { el.inert = previousInert[i] })
      previousActiveElement.current?.focus?.()
    }
  }, [open])

  if (!open) return null

  return createPortal(
    <div
      className="leave-prompt-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="leave-prompt-title"
      aria-describedby={reaction ? "leave-prompt-message leave-prompt-meme-caption" : "leave-prompt-message"}
    >
      <div className="leave-prompt-content" ref={dialogRef} tabIndex={-1}>
        <h3 id="leave-prompt-title" className="leave-prompt-title">
          {t(copy.title)}
        </h3>
        <p id="leave-prompt-message" className="leave-prompt-message">
          {t(copy.message)}
        </p>
        {reaction && (
          <div className="leave-prompt-meme">
            <MemeMedia src={reaction.media} alt={t("meme.mediaAlt", { caption })} />
            <p id="leave-prompt-meme-caption" className="leave-prompt-meme-caption">{caption}</p>
          </div>
        )}
        <div className="leave-prompt-actions">
          <Button ref={stayButtonRef} variant="primary" onClick={onStay}>
            {t(copy.stay)}
          </Button>
          <Button variant="ghost" onClick={onLeave}>
            {t(copy.leave)}
          </Button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
