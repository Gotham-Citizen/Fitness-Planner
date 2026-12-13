// React
import { useCallback } from "react"

import type { MutableRefObject } from "react"

import type { Setter, ShowError, ShowToast, Translate, ViewSetter } from "../hooks/types"
import type { useFriends } from "../hooks/useFriends"
import type { usePoints } from "../hooks/usePoints"
import type { useThrowInbox } from "../hooks/useThrowInbox"

import { THROW_ERROR_KEYS } from "./appViews"
import type { ThrowLock } from "./useSocialState"

import { clampThrowCount, MAX_THROW_COUNT } from "../lib/index"
// Utils
import { flyThrow, stickToAvatar } from "../utils/index"

import type { PkMatch } from "../types/pk"
import type { ThrowRequest } from "../types/throw"
import type { User } from "../types/user"

export type { ThrowRequest }

/** Everything the friends/PK/throw flows read from the shell. */
export type SocialFlowArgs = {
  user: User | null
  friends: ReturnType<typeof useFriends>
  pkMatches: PkMatch[]
  addFriendByCode: ReturnType<typeof useFriends>["addFriendByCode"]
  searchFriend: ReturnType<typeof useFriends>["searchFriend"]
  clearInvite: ReturnType<typeof useFriends>["clearInvite"]
  clearSearch: ReturnType<typeof useFriends>["clearSearch"]
  acceptRequest: ReturnType<typeof useFriends>["acceptRequest"]
  cancelRequest: ReturnType<typeof useFriends>["cancelRequest"]
  removeFriend: ReturnType<typeof useFriends>["remove"]
  setView: ViewSetter
  setFriendInviteCode: Setter<string | null>
  shop: ReturnType<typeof usePoints>
  sendThrow: ReturnType<typeof useThrowInbox>["send"]
  throwBatchRef: MutableRefObject<ThrowLock>
  setThrowBusy: Setter<boolean>
  showToast: ShowToast
  showError: ShowError
  translate: Translate
}

/**
 * Friend requests, the friend profile card and throwing shop items. All of it
 * is user-triggered, so nothing here runs during render except the derived
 * alert flag and per-friend throw counts.
 */
export const useSocialFlow = ({
  user,
  friends,
  pkMatches,
  addFriendByCode,
  searchFriend,
  clearInvite,
  clearSearch,
  acceptRequest,
  cancelRequest,
  removeFriend,
  setView,
  setFriendInviteCode,
  shop,
  sendThrow,
  throwBatchRef,
  setThrowBusy,
  showToast,
  showError,
  translate,
}: SocialFlowArgs) => {
  const handleAddFriend = useCallback(async (profile: string | { friendCode?: string | null } | null | undefined) => {
    const code = typeof profile === "string" ? profile : profile?.friendCode
    if (!code) return
    await addFriendByCode(code)
    clearInvite()
    clearSearch()
    setFriendInviteCode(null)
    setView("friends")
  }, [addFriendByCode, clearInvite, clearSearch, setFriendInviteCode, setView])
  const clearFriendProfile = useCallback(() => {
    clearInvite()
    clearSearch()
  }, [clearInvite, clearSearch])
  const handleSearchFriend = useCallback((query?: { email?: string; code?: string }) => {
    clearInvite()
    return searchFriend(query)
  }, [clearInvite, searchFriend])

  const handleAcceptFriend = (id: string) => acceptRequest(id)
  const handleCancelFriendRequest = (id: string) => cancelRequest(id)
  const handleRemoveFriend = (id: string) => removeFriend(id)

  const invite = friends.invite
  const inviteFound = invite?.status === "found"
  const friendProfile = friends.searchResult || (inviteFound ? invite?.user ?? null : null)

  // Red dot on the Friends menu entry: an unanswered friend request or an
  // incoming PK invitation. Both lists load globally so any screen can show it.
  const hasSocialAlert = Boolean(user?.id) && (
    (friends.friends?.incoming?.length || 0) > 0
    || pkMatches.some((match) => match.status === "inviting" && match.creatorId !== user?.id)
  )

  // One tap sends one item. The sender watches a local projectile fly from the
  // tapped button to the real avatar; the full-screen overlay is receiver-only.
  const handleThrowTo = async ({
    toUser,
    type,
    count = 1,
    source = "friend",
    matchId = null,
    fromEl,
    toEl,
  }: ThrowRequest) => {
    const batch = throwBatchRef.current
    // Locked: MAX_THROW_COUNT throws are already claimed in this batch.
    if (batch.used >= MAX_THROW_COUNT) return
    if (!toUser?.id) {
      showError(translate("throw.noTarget"))
      return
    }
    // Only redeemed stock can be thrown; the toast names the missing item.
    const amount = clampThrowCount(count)
    if (!shop.canThrow(type, amount)) {
      showToast(translate(`shop.insufficient.${type}`))
      return
    }
    // A tap claims a throw at once, so a slow server cannot let a burst past MAX.
    // One rule: busy = used >= MAX. Nothing is claimed once no reply and no
    // flight is still out, so the batch starts over there; a throw that failed
    // gives its claim back, so it never counts.
    const sync = () => {
      if (batch.awaiting === 0 && batch.animating === 0) batch.used = 0
      setThrowBusy(batch.used >= MAX_THROW_COUNT)
    }
    batch.used += amount
    batch.awaiting += 1
    if (toEl) batch.animating += 1
    sync()
    try {
      if (toEl) {
        flyThrow({
          fromEl,
          toEl,
          type,
          onHit: (avatar) => stickToAvatar({ avatarEl: avatar, type }),
          onDone: () => {
            batch.animating -= 1
            sync()
          },
        })
      }
      await sendThrow({ toUser, type, count: amount, source, matchId })
      shop.spend(type, amount)
    } catch (err) {
      batch.used -= amount
      console.error(err)
      if (err?.code === "INSUFFICIENT_ITEMS") {
        showToast(translate(`shop.insufficient.${type}`))
        void shop.refresh()
      } else {
        showError(translate((THROW_ERROR_KEYS as Record<string, string>)[err?.code] || "throw.sendError"))
      }
    } finally {
      batch.awaiting -= 1
      sync()
    }
  }

  return {
    handleAddFriend,
    clearFriendProfile,
    handleSearchFriend,
    handleAcceptFriend,
    handleCancelFriendRequest,
    handleRemoveFriend,
    friendProfile,
    hasSocialAlert,
    handleThrowTo,
  }
}
