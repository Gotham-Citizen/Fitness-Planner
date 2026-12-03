// Components
import { AddFriendPage } from "../../AddFriendPage/AddFriendPage.jsx"
import { FriendsPage } from "../../FriendsPage/FriendsPage.jsx"

export const friendRenderers = {
  friends: (p) => (
    <FriendsPage
      key={p.user?.id ?? "friends"}
      banner={p.banner}
      user={p.user}
      friends={p.friends}
      friendsLoading={p.friendsLoading}
      friendsBusy={p.friendsBusy}
      throwBusy={p.throwBusy}
      throwCounts={p.throwCounts}
      handleAddFriend={p.handleAddFriend}
      handleAcceptFriend={p.handleAcceptFriend}
      handleCancelFriendRequest={p.handleCancelFriendRequest}
      handleRemoveFriend={p.handleRemoveFriend}
      goHome={p.goHome}
      openAddFriend={p.openAddFriend}
      pkMatches={p.pkMatches}
      pkRequestBusy={p.pkRequestBusy}
      handleStartPk={p.handleStartPk}
      handleCancelPk={p.handleCancelPk}
      handleThrowTo={p.handleThrowTo}
      handleOpenPk={p.handleOpenPk}
      handleAcceptPk={p.handleAcceptPk}
      handleDeclinePk={p.handleDeclinePk}
      handleOpenPkHistory={p.handleOpenPkHistory}
    />
  ),
  "add-friend": (p) => (
    <AddFriendPage
      key={p.user?.id ?? "add-friend"}
      banner={p.banner}
      user={p.user}
      friendProfile={p.friendProfile}
      friendsBusy={p.friendsBusy}
      friendsSearching={p.friendsSearching}
      handleSearchFriend={p.handleSearchFriend}
      handleAddFriend={p.handleAddFriend}
      handleBackFromAddFriend={p.handleBackFromAddFriend}
      clearFriendProfile={p.clearFriendProfile}
    />
  ),
}
