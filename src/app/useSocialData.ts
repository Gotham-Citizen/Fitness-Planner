// Hooks
import { useFriends, usePkList, usePoints, useThrowInbox } from "../hooks/index"
import type { AppView, ShowError, ShowToast, Translate } from "../hooks/types"

import type { User } from "../types/user"

/** Everything the social data hooks read from the shell. */
export type SocialDataArgs = {
  authenticated: boolean
  view: AppView
  friendInviteCode: string | null
  user: User | null
  showError: ShowError
  showToast: ShowToast
  translate: Translate
  activeMatchId: string | null
}

/**
 * Social read models: friends, PK matches, the throw inbox and the points
 * shop. PK needs the friends refresher for live updates, so they are wired
 * together here rather than one by one at the call site.
 */
export const useSocialData = ({
  authenticated,
  view,
  friendInviteCode,
  user,
  showError,
  showToast,
  translate,
  activeMatchId,
}: SocialDataArgs) => {
  const friends = useFriends({
    authenticated,
    view,
    inviteCode: friendInviteCode,
    selfCode: user?.friendCode,
    showError,
    translate,
  })

  const pk = usePkList({
    authenticated,
    userId: user?.id,
    activeMatchId,
    onUserEvent: friends.refresh,
    showError,
    translate,
  })

  const throwInbox = useThrowInbox({
    authenticated,
    userId: user?.id,
    userName: user?.name || user?.email,
    showError,
    translate,
  })

  const shop = usePoints({
    authenticated,
    userId: user?.id,
    showToast,
    translate,
  })

  return { friends, pk, throwInbox, shop }
}
