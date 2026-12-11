// React
import { useEffect, useRef, useState } from "react"

// Libraries
import { useTranslation } from "react-i18next"

import "./MemeMedia.css"

// One meme asset. GIF/JPG/PNG/WEBP render as images, MP4 as looping video.
// Broken assets hide themselves so the caption still stands alone.
//
// Videos stay silent unless `sound` is set: the full-page meme opens with
// audio, while the background nudge and the leave prompt stay quiet. Browsers
// only allow unmuted playback after a gesture, so a refused attempt falls back
// to the silent loop plus a tap-to-hear control. A copy rendered inside
// PagePush's inert exit layer never asks for sound, so closing the page stops
// the audio instead of leaving it behind.
type MemeMediaProps = {
  /** Media URL: GIF/JPG/PNG/WEBP render as an image, MP4 as video. */
  src?: string
  alt?: string
  className?: string
  /** Ask for audio (used by the full-page meme); refused playback stays silent. */
  sound?: boolean
}

export const MemeMedia = ({ src, alt = "", className = "", sound = false }: MemeMediaProps) => {
  const { t } = useTranslation()
  const [failed, setFailed] = useState(false)
  const [audioBlocked, setAudioBlocked] = useState(false)
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const isVideo = /\.mp4(?:\?|$)/i.test(src || "")
  const audible = isVideo && sound

  useEffect(() => {
    if (!audible) return undefined
    const video = videoRef.current
    if (!video) return undefined
    // PagePush re-mounts the leaving page for one exit animation; that copy is
    // inert and must stay silent.
    if (video.closest("[inert]")) return undefined
    let cancelled = false
    video.muted = false
    video.play()?.catch?.(() => {
      if (cancelled) return
      // Refused by the autoplay policy (iOS): loop silently, offer the tap.
      video.muted = true
      setAudioBlocked(true)
      video.play()?.catch?.(() => {})
    })
    return () => {
      cancelled = true
      video.pause()
    }
  }, [audible, src])

  if (!src || failed) return null

  const classes = ["meme-media", className].filter(Boolean).join(" ")
  const shellClasses = ["meme-media-shell", className].filter(Boolean).join(" ")

  const enableSound = () => {
    const video = videoRef.current
    if (!video) return
    video.muted = false
    setAudioBlocked(false)
    video.play()?.catch?.(() => setAudioBlocked(true))
  }

  if (isVideo) {
    const video = (
      <video
        ref={videoRef}
        className={audible ? "meme-media" : classes}
        src={src}
        autoPlay={!audible}
        loop
        muted={!audible}
        playsInline
        preload="auto"
        role="img"
        aria-label={alt}
        onError={() => setFailed(true)}
      />
    )
    if (!audible) return video
    return (
      <span className={shellClasses}>
        {video}
        {audioBlocked ? (
          <button type="button" className="meme-sound-toggle" onClick={enableSound}>
            {t("meme.soundOn")}
          </button>
        ) : null}
      </span>
    )
  }

  return (
    <img
      className={classes}
      src={src}
      alt={alt}
      loading="eager"
      onError={() => setFailed(true)}
    />
  )
}
