// React
import { useEffect, useState } from "react"

// Libraries
import { useTranslation } from "react-i18next"

// Components
import { Button, Card } from "../../atoms/index"

// Styles
import "./InviteCard.css"

const buildInviteUrl = (code: string) => {
  const origin = typeof window === "undefined" ? "http://localhost" : window.location.origin
  const url = new URL(import.meta.env.BASE_URL || "/", origin)
  url.searchParams.set("friendCode", code)
  return url.toString()
}

/**
 * Shows the user's friend code and a QR invite. Scanning opens the app with
 * ?friendCode=…; the recipient confirms the name before sending a request.
 */
export type InviteCardProps = {
  code?: string | null
}

export const InviteCard = ({ code }: InviteCardProps) => {
  const { t } = useTranslation()
  const [qrDataUrl, setQrDataUrl] = useState("")
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!code) return undefined
    let cancelled = false
    // Loaded only when the Friends page actually shows the invite card.
    import("qrcode")
      .then(({ default: QRCode }) => QRCode.toDataURL(buildInviteUrl(code), {
        width: 192,
        // 4 modules of white all round, as the QR spec asks for.
        margin: 4,
        color: { dark: "#141824", light: "#ffffff" },
      }))
      .then((url) => { if (!cancelled) setQrDataUrl(url) })
      .catch(() => { if (!cancelled) setQrDataUrl("") })
    return () => { cancelled = true }
  }, [code])

  const copyCode = async () => {
    if (!code || !navigator.clipboard?.writeText) return
    try {
      await navigator.clipboard.writeText(code)
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }

  return (
    <Card className="invite-card">
      <h3 className="account-section-title">{t("friends.myInvite")}</h3>
      <p className="invite-hint">{t("friends.myInviteHint")}</p>
      <div className="invite-qr">
        {qrDataUrl
          ? <img src={qrDataUrl} alt={t("friends.qrAlt")} />
          : <span className="invite-qr-placeholder" aria-hidden="true">QR</span>}
      </div>
      <code className="invite-code">{code || "—"}</code>
      <Button variant="secondary" onClick={copyCode} disabled={!code}>
        {copied ? t("friends.copied") : t("friends.copyCode")}
      </Button>
    </Card>
  )
}
