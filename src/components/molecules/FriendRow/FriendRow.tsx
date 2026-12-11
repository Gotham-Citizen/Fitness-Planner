// React
import { useRef } from "react"

// Libraries
import { useTranslation } from "react-i18next"

// Components
import { Button, HoldToDeleteButton } from "../../atoms/index"
import { ThrowItemButtons } from "../ThrowItemButtons/ThrowItemButtons"

import type { FriendRequestItem, SocialProfile } from "../../../types/social"
import type { ThrowRequest } from "../../../types/throw"

// Styles
import "./FriendRow.css"

/**
 * One friendship or pending request. The status of the row decides which
 * actions are available; the single `busy` flag disables them all.
 */
/** One friendship or pending request row. */
export type FriendRowProps = {
  item: FriendRequestItem
  busy?: boolean
  throwBusy?: boolean
  /** Throws already sent to each user, so the row can hit the daily cap. */
  throwCounts?: Record<string, number>
  onAccept?: (id: string) => unknown
  onDecline?: (id: string) => unknown
  onCancel?: (id: string) => unknown
  onRemove?: (id: string) => unknown
  onPk?: (user: SocialProfile) => unknown
  onThrow?: (request: ThrowRequest) => unknown
}

export const FriendRow = ({
  item,
  busy = false,
  throwBusy = false,
  throwCounts = {},
  onAccept,
  onDecline,
  onCancel,
  onRemove,
  onPk,
  onThrow,
}: FriendRowProps) => {
  const { t } = useTranslation()
  const avatarRef = useRef<HTMLSpanElement | null>(null)
  const user: SocialProfile = item?.user ?? { id: "" }
  const name = user.name || user.email || "?"
  const throwLimitReached = (throwCounts[user.id] || 0) >= 10
  const actions = item?.status === "accepted"
    ? (
      <>
        <ThrowItemButtons
          className="friend-row-throws"
          disabled={busy || throwBusy || throwLimitReached}
          onThrow={(type, buttonEl) => onThrow?.({
            toUser: user,
            type,
            source: "friend",
            fromEl: buttonEl,
            toEl: avatarRef.current,
          })}
        />
        <span className="friend-row-action-row">
          <Button variant="secondary" className="friend-row-action" disabled={busy} onClick={() => onPk?.(user)}>
            {t("pk.button")}
          </Button>
          <HoldToDeleteButton
            className="friend-row-action"
            disabled={busy}
            onConfirm={() => { onRemove?.(item.id) }}
          >
            {t("friends.remove")}
          </HoldToDeleteButton>
        </span>
      </>
    )
    : item?.direction === "incoming"
      ? (
        <span className="friend-row-action-row">
          <Button variant="secondary" className="friend-row-action" disabled={busy} onClick={() => onAccept?.(item.id)}>
            {t("friends.accept")}
          </Button>
          <Button variant="ghost" className="friend-row-action" disabled={busy} onClick={() => onDecline?.(item.id)}>
            {t("friends.decline")}
          </Button>
        </span>
      )
      : (
        <span className="friend-row-action-row">
          <Button variant="ghost" className="friend-row-action" disabled={busy} onClick={() => onCancel?.(item.id)}>
            {t("friends.cancel")}
          </Button>
        </span>
      )

  return (
    <li className="friend-row">
      <span className="friend-row-avatar" ref={avatarRef} aria-hidden="true">{name.charAt(0).toUpperCase()}</span>
      <span className="friend-row-identity">
        <span className="friend-row-name">{name}</span>
        {user.email && user.name ? <span className="friend-row-email">{user.email}</span> : null}
      </span>
      <span className="friend-row-actions">{actions}</span>
    </li>
  )
}
