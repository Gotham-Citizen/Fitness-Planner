// React
import { useEffect, useRef } from "react"

// Libraries
import { useTranslation } from "react-i18next"

// Types
import type { MemeReaction } from "../../../hooks/useMemeQueue"

// Components
import { Button, MemeMedia } from "../../atoms/index"

// Styles
import "./MemeView.css"

// Full-page reaction shown between workout events. It is a normal page, not a
// modal: the app header stays visible and the Nice button advances the queue.
export type MemeViewProps = {
  reaction?: MemeReaction | null
  onDone?: () => void
}

export const MemeView = ({ reaction, onDone }: MemeViewProps) => {
  const { t } = useTranslation()
  const viewRef = useRef<HTMLElement | null>(null)

  useEffect(() => {
    if (!reaction) return undefined
    const focusTimer = setTimeout(() => {
      viewRef.current?.querySelector("button")?.focus()
    }, 0)
    return () => clearTimeout(focusTimer)
  }, [reaction])

  if (!reaction) return null

  const caption = String(t(reaction.captionKey, reaction.captionParams))

  return (
    <section
      ref={viewRef}
      className="meme-page"
      aria-labelledby="meme-reaction-title"
      aria-describedby="meme-reaction-caption"
    >
      <div className="meme-card">
        <h1 id="meme-reaction-title" className="meme-title">
          {t(reaction.titleKey)}
        </h1>
        <div className="meme-media-frame" key={reaction.id}>
          <MemeMedia src={reaction.media} alt={String(t("meme.mediaAlt", { caption }))} />
        </div>
        <p id="meme-reaction-caption" className="meme-caption">{caption}</p>
        <Button className="meme-done" onClick={onDone}>
          {t("meme.done")}
        </Button>
      </div>
    </section>
  )
}
