// Libraries
import { useTranslation } from "react-i18next"

// Components
import { AuthTemplate, FriendsView } from "../../components/index.js"

/**
 * Friends page. Thin route composition around the FriendsView organism.
 */
export const FriendsPage = (props) => {
  const { t } = useTranslation()

  return (
    <AuthTemplate banner={props.banner} pageTitle={t("friends.title")}>
      <FriendsView
        friends={props.friends}
        loading={props.friendsLoading}
        busy={props.friendsBusy}
        throwBusy={props.throwBusy}
        throwCounts={props.throwCounts}
        onAccept={props.handleAcceptFriend}
        onDecline={props.handleCancelFriendRequest}
        onCancel={props.handleCancelFriendRequest}
        onRemove={props.handleRemoveFriend}
        onBack={props.goHome}
        onOpenAddFriend={props.openAddFriend}
        userId={props.user?.id}
        matches={props.pkMatches}
        pkBusy={props.pkRequestBusy}
        onPk={props.handleStartPk}
        onThrow={props.handleThrowTo}
        onCancelPk={props.handleCancelPk}
        onOpenMatch={props.handleOpenPk}
        onAcceptPk={props.handleAcceptPk}
        onDeclinePk={props.handleDeclinePk}
        onOpenPkHistory={props.handleOpenPkHistory}
      />
    </AuthTemplate>
  )
}
