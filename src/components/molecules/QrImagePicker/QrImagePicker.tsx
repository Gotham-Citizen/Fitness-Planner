// React
import { useEffect, useRef, useState } from "react"

// Libraries
import { useTranslation } from "react-i18next"
import type { ChangeEvent } from "react"

// Components
import { Button } from "../../atoms/index"

// Utils
import { decodeFriendCodeFromImage } from "../../../utils/index"

// Styles
import "./QrImagePicker.css"

/**
 * Picks a photo from the device gallery and decodes its invite QR code. No
 * camera stream is opened, so this works on browsers without getUserMedia.
 */
export type QrImagePickerProps = {
  onDetect?: (code: string) => void
  onCancel?: () => void
}

export const QrImagePicker = ({ onDetect, onCancel }: QrImagePickerProps) => {
  const { t } = useTranslation()
  const inputRef = useRef<HTMLInputElement | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // The native file dialog is an external system: open it once when mounted.
  useEffect(() => {
    inputRef.current?.click()
  }, [])

  const openPicker = () => {
    setError(null)
    inputRef.current?.click()
  }

  const handleChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ""
    if (!file) return
    setBusy(true)
    setError(null)
    try {
      const { detected, code } = await decodeFriendCodeFromImage(file)
      if (!detected || !code) {
        setError(t("friends.invalidQr"))
        return
      }
      onDetect?.(code)
    } catch {
      setError(t("friends.imageReadError"))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="qr-image-picker">
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="qr-image-input"
        aria-label={t("friends.scanAlbum")}
        onChange={handleChange}
      />
      <div className="qr-image-frame">
        <svg className="qr-image-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <rect x="3" y="4" width="18" height="16" rx="2" />
          <circle cx="8.5" cy="9" r="1.6" />
          <path d="m4 17 5-5 3.5 3.5L16 12l4 4" />
        </svg>
        <p className="qr-image-hint">
          {busy ? t("friends.scanDecoding") : t("friends.scanAlbumHint")}
        </p>
        {error ? <p className="qr-image-error" role="alert">{error}</p> : null}
      </div>
      <div className="qr-image-actions">
        <Button variant="secondary" onClick={openPicker} disabled={busy}>
          {t("friends.chooseImage")}
        </Button>
        <Button variant="ghost" onClick={onCancel}>
          {t("friends.scanCancel")}
        </Button>
      </div>
    </div>
  )
}
