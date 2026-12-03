// Libraries
import { useTranslation } from "react-i18next"

// Components
import { Button, Card } from "../../atoms/index.js"
import { FriendRow } from "../../molecules/index.js"

// Styles
import "./FriendsView.css"

const ignoreFailure = (action) => (...args) => {
  Promise.resolve(action?.(...args)).catch(() => {})
}

const MATCH_STATUS_KEYS = {
  inviting: "pk.statusInviting",
  planning: "pk.statusPlanning",
  active: "pk.statusActive",
  waiting: "pk.statusWaiting",
  finished: "pk.statusFinished",
  declined: "pk.statusDeclined",
  cancelled: "pk.statusCancelled",
}

const OPEN_MATCH_STATUSES = ["planning", "active", "waiting"]

const ListSection = ({ title, items, emptyLabel, busy, throwBusy = false, throwCounts = {}, renderActions }) => (
  <Card className="friends-card">
    <h3 className="account-section-title">{title}</h3>
    {items.length === 0 ? (
      <p className="friends-empty">{emptyLabel}</p>
    ) : (
      <ul className="friends-list">
        {items.map((item) => (
          <FriendRow
            key={item.id}
            item={item}
            busy={busy}
            throwBusy={throwBusy}
            throwCounts={throwCounts}
            {...renderActions(item)}
          />
        ))}
      </ul>
    )}
  </Card>
)

/**
 * One PK match. An invitation addressed to this player is answered inline, so
 * accepting never requires opening the match screen first.
 */
const PkMatchRow = ({ item, userId, busy, onOpen, onCancel, onAccept, onDecline }) => {
  const { t } = useTranslation()
  const opponent = item.opponent || {}
  const name = opponent.name || opponent.email || "?"
  const isIncomingInvite = item.status === "inviting" && item.creatorId !== userId
  const isOwnInvite = item.status === "inviting" && item.creatorId === userId

  return (
    <li className="friend-row pk-match-row">
      <span className="friend-row-avatar" aria-hidden="true">{name.charAt(0).toUpperCase()}</span>
      <span className="friend-row-identity">
        <span className="friend-row-name">{t("pk.versus", { name })}</span>
        <span className="friend-row-email">{t(MATCH_STATUS_KEYS[item.status] || "pk.statusPlanning")}</span>
      </span>
      <span className="friend-row-actions">
        <span className="friend-row-action-row">
          {isIncomingInvite ? (
            <>
              <Button className="friend-row-action" disabled={busy} onClick={() => onAccept?.(item.id)}>
                {t("friends.accept")}
              </Button>
              <Button variant="ghost" className="friend-row-action" disabled={busy} onClick={() => onDecline?.(item.id)}>
                {t("friends.decline")}
              </Button>
            </>
          ) : null}
          {isOwnInvite ? (
            <Button variant="ghost" className="friend-row-action" disabled={busy} onClick={() => onCancel?.(item.id)}>
              {t("pk.cancelRequest")}
            </Button>
          ) : null}
          {OPEN_MATCH_STATUSES.includes(item.status) ? (
            <Button variant="secondary" className="friend-row-action" onClick={() => onOpen?.(item.id)}>
              {t("pk.open")}
            </Button>
          ) : null}
        </span>
      </span>
    </li>
  )
}

/**
 * Friends screen: requests (sent and received in one list), PK matches, the
 * friend list, and the entry into PK history.
 */
export const FriendsView = ({
  friends,
  loading,
  busy,
  throwBusy = false,
  throwCounts = {},
  onAccept,
  onDecline,
  onCancel,
  onRemove,
  onBack,
  onOpenAddFriend,
  userId,
  matches = [],
  pkBusy = false,
  onPk,
  onThrow,
  onCancelPk,
  onOpenMatch,
  onAcceptPk,
  onDeclinePk,
  onOpenPkHistory,
}) => {
  const { t } = useTranslation()
  const list = friends || { friends: [], incoming: [], outgoing: [] }
  const requests = [...list.incoming, ...list.outgoing]
  // Finished matches live behind the history entry, never inline.
  const activeMatches = matches.filter((item) => item.status !== "finished")
  const finishedCount = matches.filter((item) => item.status === "finished").length

  return (
    <section className="friends-view" aria-label={t("friends.title")}>
      <div className="friends-top-row">
        <Button className="balance-back" onClick={onBack}>
          {t("common.back")}
        </Button>
        <Button className="friends-add-button" onClick={onOpenAddFriend}>
          {t("friends.addTitle")}
        </Button>
      </div>

      {loading ? (
        <div className="loading">
          <span className="spinner" aria-hidden="true"></span> {t("nav.loading")}
        </div>
      ) : (
        <>
          <ListSection
            title={t("friends.requests")}
            items={requests}
            emptyLabel={t("friends.emptyRequests")}
            busy={busy}
            renderActions={(item) => (item.direction === "incoming"
              ? {
                onAccept: ignoreFailure(onAccept),
                onDecline: ignoreFailure(onDecline),
              }
              : { onCancel: ignoreFailure(onCancel) })}
          />

          <Card className="friends-card">
            <h3 className="account-section-title">{t("pk.matchesTitle")}</h3>
            {activeMatches.length === 0 ? (
              <p className="friends-empty">{t("pk.matchesEmpty")}</p>
            ) : (
              <ul className="friends-list">
                {activeMatches.map((item) => (
                  <PkMatchRow
                    key={item.id}
                    item={item}
                    userId={userId}
                    busy={busy || pkBusy}
                    onOpen={onOpenMatch}
                    onCancel={onCancelPk}
                    onAccept={onAcceptPk}
                    onDecline={onDeclinePk}
                  />
                ))}
              </ul>
            )}
          </Card>

          <Card className="friends-history-card">
            <span className="friends-history-main">
              <span className="friends-history-title">{t("pk.history")}</span>
              <span className="friends-history-sub">
                {finishedCount > 0 ? t("pk.historySub", { count: finishedCount }) : t("pk.historyEmpty")}
              </span>
            </span>
            <Button size="detail-small" className="friends-history-open" onClick={onOpenPkHistory}>
              {t("pk.viewMore")}
            </Button>
          </Card>

          <ListSection
            title={t("friends.list")}
            items={list.friends}
            emptyLabel={t("friends.empty")}
            busy={busy}
            throwBusy={throwBusy}
            throwCounts={throwCounts}
            renderActions={() => ({
              onRemove: ignoreFailure(onRemove),
              onPk: ignoreFailure(onPk),
              onThrow: ignoreFailure(onThrow),
            })}
          />
        </>
      )}
    </section>
  )
}
