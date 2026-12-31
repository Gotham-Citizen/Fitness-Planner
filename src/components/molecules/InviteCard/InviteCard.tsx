// React
import { useEffect, useState } from "react"

// Libraries
import { useTranslation } from "react-i18next"

// Components
import { Button, Card } from "../../atoms"

// Styles
import "./InviteCard.css"

const buildInviteUrl = (code: string) => {
  const url = new URL(import.meta.env.BASE_URL, window.location.origin)
  url.searchParams.set("friendCode", code)
  return url.toString()
}

// The Clipboard API only works in a secure context (https or localhost), so a
// plain-http page falls back to the old textarea copy instead of failing.
const copyText = async (text: string) => {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text)
    return
  }
  const area = document.createElement("textarea")
  area.value = text
  area.setAttribute("readonly", "")
  area.style.position = "fixed"
  area.style.opacity = "0"
  document.body.appendChild(area)
  area.select()
  const ok = document.execCommand("copy")
  document.body.removeChild(area)
  if (!ok) throw new Error("copy failed")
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
    try {
      await copyText(code ?? "")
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
      {/* aria-live: the label swaps to "Copied", and screen readers only hear
          that change inside a live region. */}
      <Button variant="secondary" onClick={copyCode} disabled={!code} aria-live="polite">
        {copied ? t("friends.copied") : t("friends.copyCode")}
      </Button>
    </Card>
  )
}
