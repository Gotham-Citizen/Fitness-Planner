import { useState } from "react"

import "./MemeMedia.css"

// One meme asset. GIF/JPG/PNG/WEBP render as images, MP4 as muted looping
// video. Broken assets hide themselves so the caption still stands alone.
export const MemeMedia = ({ src, alt = "", className = "" }) => {
  const [failed, setFailed] = useState(false)

  if (!src || failed) return null

  const classes = `meme-media${className ? ` ${className}` : ""}`

  if (/\.mp4(?:\?|$)/i.test(src)) {
    return (
      <video
        className={classes}
        src={src}
        autoPlay
        loop
        muted
        playsInline
        preload="auto"
        role="img"
        aria-label={alt}
        onError={() => setFailed(true)}
      />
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
