import { useEffect, useRef, useState } from "react"

import { applyCssStyle } from "../../../utils/index"

// 缓存:同一个 GIF 只提取一次第一帧
const frameCache = new Map<string, string>()
const CANVAS_FLAG = "__canvas__"

// blob:/data: 和同源地址不需要 CORS
const needsCors = (url: string) => {
  if (/^(blob:|data:)/.test(url)) return false
  try {
    return new URL(url, window.location.href).origin !== window.location.origin
  } catch {
    return false
  }
}

const loadFirstFrame = async (url: string): Promise<string> => {
  const img = new Image()
  if (needsCors(url)) img.crossOrigin = "anonymous"
  img.src = url
  if (typeof img.decode === "function") {
    await img.decode()
  } else {
    await new Promise((resolve, reject) => {
      img.onload = resolve
      img.onerror = reject
    })
  }
  const canvas = document.createElement("canvas")
  canvas.width = img.naturalWidth || 100
  canvas.height = img.naturalHeight || 100
  const ctx = canvas.getContext("2d")
  if (!ctx) throw new Error("2d canvas context unavailable")
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
  // 跨域且没有 CORS 头时会在这里抛错
  return canvas.toDataURL("image/png")
}

type GifFrameProps = {
  /** Media URL; nothing renders without one. */
  src?: string
  alt?: string
}

const GifCanvas = ({ src, alt = "" }: GifFrameProps & { src: string }) => {
  const ref = useRef<HTMLCanvasElement | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let alive = true
    const img = new Image()
    img.src = src
    img
      .decode()
      .then(() => {
        if (!alive || !ref.current) return
        const canvas = ref.current
        canvas.width = img.naturalWidth || 100
        canvas.height = img.naturalHeight || 100
        const ctx = canvas.getContext("2d")
        if (ctx) ctx.drawImage(img, 0, 0)
      })
      .catch(() => alive && setFailed(true))
    return () => {
      alive = false
    }
  }, [src])

  if (failed) return <img className="gif-frame" src={src} alt={alt} loading="lazy" draggable={false} />

  return (
    <canvas
      ref={(el) => {
        ref.current = el
        applyCssStyle(el, {
          width: "100%",
          height: "100%",
          objectFit: "cover", // 如果你的 img 用的是 contain,这里改成 contain
          display: "block",
        })
      }}
      className="gif-frame"
      role="img"
      aria-label={alt}
    />
  )
}

export const GifFrame = ({ src, alt = "" }: GifFrameProps) => {
  const [state, setState] = useState<{ src?: string; frame: string | null }>({
    src,
    frame: src ? frameCache.get(src) ?? null : null,
  })

  if (state.src !== src) {
    setState({ src, frame: src ? frameCache.get(src) ?? null : null })
  }

  useEffect(() => {
    if (!src || frameCache.has(src) || state.frame) return undefined
    const url = src
    let alive = true
    loadFirstFrame(url)
      .then((dataUrl) => {
        frameCache.set(url, dataUrl)
        if (alive) setState({ src: url, frame: dataUrl })
      })
      .catch(() => {
        console.warn("GifFrame 提取失败,改用 canvas 显示")
        frameCache.set(url, CANVAS_FLAG)
        if (alive) setState({ src: url, frame: CANVAS_FLAG })
      })
    return () => {
      alive = false
    }
  }, [src, state.frame])

  if (!src) return null
  if (state.frame === CANVAS_FLAG) return <GifCanvas src={src} alt={alt} />
  if (state.frame) return <img className="gif-frame" src={state.frame} alt={alt} draggable={false} />
  return null
}