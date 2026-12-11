// Libraries
import { useTranslation } from "react-i18next"

// Hooks
import { useMagneticPointer } from "../../../hooks/index"

// Components
import { Button, MemeMedia } from "../../atoms/index"

// Types
import type { buildInactiveReaction } from "../../../lib/memes"

// Styles
import "./InactiveMemeNudge.css"
import "../../../styles/magnetic.css"

type InactiveReaction = NonNullable<ReturnType<typeof buildInactiveReaction>>

// Inline inactivity nudge shown under the Home page's "Today" card.
export type InactiveMemeNudgeProps = {
  reaction?: InactiveReaction | null
  onStart?: () => void
  starting?: boolean
}

export const InactiveMemeNudge = ({ reaction, onStart, starting = false }: InactiveMemeNudgeProps) => {
  const { t } = useTranslation()
  // The nudge's start button is the home page's other start button.
  const attachStartRef = useMagneticPointer<HTMLButtonElement>()

  if (!reaction) return null

  const caption = String(t(reaction.captionKey, reaction.captionParams))

  return (
    <section className="inactive-meme-nudge" aria-labelledby="inactive-meme-title" aria-describedby="inactive-meme-caption">
      <h3 id="inactive-meme-title" className="inactive-meme-nudge-title">
        {String(t(reaction.titleKey))}
      </h3>
      <MemeMedia src={reaction.media ?? undefined} alt={caption} className="inactive-meme-nudge-media" />
      <p id="inactive-meme-caption" className="inactive-meme-nudge-caption">
        {caption}
      </p>
      <Button
        ref={attachStartRef}
        className="inactive-meme-nudge-start magnetic-button"
        onClick={onStart}
        disabled={starting}
      >
        <span className="magnetic-inner">
          {starting ? t("lists.starting") : t("home.startToday")}
        </span>
      </Button>
    </section>
  )
}
