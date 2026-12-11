// React
import { useEffect, useRef, useState } from "react"

// Libraries
import { useTranslation } from "react-i18next"

// Components
import { Button } from "../../atoms/index"

// Utils
import { decodeFriendCode, loadQrDecoder } from "../../../utils/index"

// Styles
import "./QrScanner.css"

/** jsQR's default export: the decoder function itself. */
type QrDecoder = Awaited<ReturnType<typeof loadQrDecoder>>

type QrScannerProps = {
  /** Called with the friend code when a frame decodes to one. */
  onDetect?: (code: string) => void
  onClose?: () => void
}

/**
 * Camera scanner for invite QR codes. jsQR is loaded only while the scanner
 * is open, and every media track is released on unmount or successful scan.
 */
export const QrScanner = ({ onDetect, onClose }: QrScannerProps) => {
  const { t } = useTranslation()
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    let cancelled = false
    let animationId: number | null = null
    let stream: MediaStream | null = null
    let jsQR: QrDecoder | null = null

    const stopTracks = () => {
      if (stream) {
        stream.getTracks().forEach((track) => track.stop())
        stream = null
      }
    }

    const tick = () => {
      if (cancelled) return
      const video = videoRef.current
      const canvas = canvasRef.current
      if (video && canvas && video.readyState >= 2 && video.videoWidth && video.videoHeight) {
        const context = canvas.getContext("2d", { willReadFrequently: true })
        if (context) {
          canvas.width = video.videoWidth
          canvas.height = video.videoHeight
          context.drawImage(video, 0, 0, canvas.width, canvas.height)
          const image = context.getImageData(0, 0, canvas.width, canvas.height)
          const decoded = jsQR ? decodeFriendCode(image, jsQR) : null
          const code = decoded?.code ?? null
          if (code) {
            cancelled = true
            stopTracks()
            onDetect?.(code)
            return
          }
        }
      }
      animationId = requestAnimationFrame(tick)
    }

    const start = async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setError(t("friends.cameraUnavailable"))
        return
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment" },
          audio: false,
        })
        if (cancelled) {
          stopTracks()
          return
        }
        const video = videoRef.current
        if (!video) {
          stopTracks()
          return
        }
        video.srcObject = stream
        await video.play()
        const decoder = await loadQrDecoder()
        if (cancelled) {
          stopTracks()
          return
        }
        jsQR = decoder
        setReady(true)
        animationId = requestAnimationFrame(tick)
      } catch (err) {
        if (cancelled) return
        stopTracks()
        const denied = ["NotAllowedError", "PermissionDeniedError", "SecurityError"].includes(err?.name)
        setError(denied ? t("friends.cameraDenied") : t("friends.cameraUnavailable"))
      }
    }

    start()
    return () => {
      cancelled = true
      if (animationId) cancelAnimationFrame(animationId)
      stopTracks()
    }
  }, [onDetect, t, attempt])

  const retry = () => {
    setError(null)
    setReady(false)
    setAttempt((value) => value + 1)
  }

  return (
    <div className="qr-scanner">
      <div className="qr-scanner-frame">
        <video
          ref={videoRef}
          className="qr-scanner-video"
          playsInline
          muted
          autoPlay
          aria-label={t("friends.scanHint")}
        />
        <canvas ref={canvasRef} className="qr-scanner-canvas" aria-hidden="true" />
        {!ready && !error ? <p className="qr-scanner-overlay">{t("friends.scanStarting")}</p> : null}
        {error ? <p className="qr-scanner-overlay qr-scanner-error" role="alert">{error}</p> : null}
      </div>
      <p className="qr-scanner-hint">{t("friends.scanHint")}</p>
      <div className="qr-scanner-actions">
        {error ? (
          <Button variant="secondary" onClick={retry}>{t("friends.scanRetry")}</Button>
        ) : null}
        <Button variant="ghost" onClick={onClose}>{t("friends.scanCancel")}</Button>
      </div>
    </div>
  )
}
