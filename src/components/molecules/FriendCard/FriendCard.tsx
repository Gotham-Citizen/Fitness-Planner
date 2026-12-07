// Libraries
import { useTranslation } from "react-i18next"

// Components
import { Button, Card } from "../../atoms/index"

// Types
import type { SocialProfile } from "../../../types/social"

// Styles
import "./FriendCard.css"

/**
 * Public profile card shown after an email or QR lookup. The Add action sits
 * at the very bottom so sending a friend request is always explicit.
 */
export type FriendCardProps = {
  user?: SocialProfile | null
  busy?: boolean
  onAdd?: (user: SocialProfile) => unknown
  onClear?: () => void
}

export const FriendCard = ({ user, busy = false, onAdd, onClear }: FriendCardProps) => {
  const { t } = useTranslation()
  const name = user?.name || user?.friendCode || "?"
  const add = () => {
    if (user?.friendCode) Promise.resolve(onAdd?.(user)).catch(() => {})
  }

  return (
    <Card className="friend-card">
      <p className="friend-card-hint">{t("friends.foundHint")}</p>
      <div className="friend-card-profile">
        <span className="friend-card-avatar" aria-hidden="true">{name.slice(0, 1).toUpperCase()}</span>
        <div className="friend-card-identity">
          <strong className="friend-card-name">{name}</strong>
          <code className="friend-card-code">{user?.friendCode || "—"}</code>
        </div>
      </div>
      <div className="friend-card-actions">
        <Button variant="ghost" disabled={busy} onClick={onClear}>
          {t("common.back")}
        </Button>
        <Button disabled={busy || !user?.friendCode} onClick={add}>
          {busy ? t("friends.adding") : t("friends.add")}
        </Button>
      </div>
    </Card>
  )
}
