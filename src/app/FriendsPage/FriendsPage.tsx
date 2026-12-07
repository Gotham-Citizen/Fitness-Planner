// Libraries
import { useTranslation } from "react-i18next"

// Components
import { AuthTemplate, FriendsView } from "../../components/index"
import type { AppViewProps } from "../appViewProps"

/** Exactly the shell fields the friends screen reads. */
export type FriendsPageProps = Pick<
  AppViewProps,
  | "banner"
  | "user"
  | "friends"
  | "friendsLoading"
  | "friendsBusy"
  | "throwBusy"
  | "throwCounts"
  | "handleAddFriend"
  | "handleAcceptFriend"
  | "handleCancelFriendRequest"
  | "handleRemoveFriend"
  | "goHome"
  | "openAddFriend"
  | "pkMatches"
  | "pkRequestBusy"
  | "handleStartPk"
  | "handleCancelPk"
  | "handleThrowTo"
  | "handleOpenPk"
  | "handleAcceptPk"
  | "handleDeclinePk"
  | "handleOpenPkHistory"
>

/**
 * Friends page. Thin route composition around the FriendsView organism.
 */
export const FriendsPage = (props: FriendsPageProps) => {
  const { t } = useTranslation()

  return (
    <AuthTemplate banner={props.banner} pageTitle={t("friends.title")}>
      <FriendsView
        friends={props.friends.friends}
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
