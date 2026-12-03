// Libraries
import { useTranslation } from "react-i18next"

// Components
import { Button, MemeMedia } from "../../atoms/index.js"

// Styles
import "./InactiveMemeNudge.css"

// Inline inactivity nudge shown under the Home page's "Today" card.
export const InactiveMemeNudge = ({ reaction, onStart, starting = false }) => {
  const { t } = useTranslation()

  if (!reaction) return null

  const caption = t(reaction.captionKey, reaction.captionParams)

  return (
    <section className="inactive-meme-nudge" aria-labelledby="inactive-meme-title" aria-describedby="inactive-meme-caption">
      <h3 id="inactive-meme-title" className="inactive-meme-nudge-title">
        {t(reaction.titleKey)}
      </h3>
      <MemeMedia src={reaction.media} alt={caption} className="inactive-meme-nudge-media" />
      <p id="inactive-meme-caption" className="inactive-meme-nudge-caption">
        {caption}
      </p>
      <Button className="inactive-meme-nudge-start" onClick={onStart} disabled={starting}>
        {starting ? t("lists.starting") : t("home.startToday")}
      </Button>
    </section>
  )
}
