// Libraries
import { useTranslation } from "react-i18next"

// Components
import { AddFriendView, AuthTemplate } from "../../components/index"
import type { AppViewProps } from "../appViewProps"

/** Exactly the shell fields the add-friend screen reads. */
export type AddFriendPageProps = Pick<
  AppViewProps,
  | "banner"
  | "user"
  | "friendProfile"
  | "friendsBusy"
  | "friendsSearching"
  | "handleSearchFriend"
  | "handleAddFriend"
  | "handleBackFromAddFriend"
  | "clearFriendProfile"
>

/**
 * Add-friend route. Thin composition around the AddFriendView organism.
 */
export const AddFriendPage = (props: AddFriendPageProps) => {
  const { t } = useTranslation()

  return (
    <AuthTemplate banner={props.banner} pageTitle={t("friends.addTitle")}>
      <AddFriendView
        user={props.user}
        profile={props.friendProfile}
        busy={props.friendsBusy}
        searching={props.friendsSearching}
        onSearch={props.handleSearchFriend}
        onAdd={props.handleAddFriend}
        onBack={props.handleBackFromAddFriend}
        onClearProfile={props.clearFriendProfile}
      />
    </AuthTemplate>
  )
}
