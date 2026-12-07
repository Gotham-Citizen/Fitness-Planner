// React
import { useCallback, useMemo } from "react"

import type { MutableRefObject } from "react"

import type { Setter, ShowError, ShowToast, Translate, ViewSetter } from "../hooks/types"
import type { useFriends } from "../hooks/useFriends"
import type { usePoints } from "../hooks/usePoints"
import type { useThrowInbox } from "../hooks/useThrowInbox"

import { THROW_ERROR_KEYS } from "./appViews"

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
  throwCounts: Record<string, number>
  setThrowCounts: Setter<Record<string, number>>
  throwInFlightRef: MutableRefObject<boolean>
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
  throwCounts,
  setThrowCounts,
  throwInFlightRef,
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

  const throwCountsByFriend = useMemo(() => {
    if (!user?.id) return {}
    const prefix = `${user.id}:`
    return Object.fromEntries(Object.entries(throwCounts)
      .filter(([key]) => key.startsWith(prefix))
      .map(([key, count]) => [key.slice(prefix.length), count]))
  }, [throwCounts, user?.id])

  // One tap sends one item. The sender watches a local projectile fly from the
  // tapped button to the real avatar; the full-screen overlay is receiver-only.
  const handleThrowTo = async ({
    toUser,
    type,
    source = "friend",
    matchId = null,
    fromEl,
    toEl,
  }: ThrowRequest) => {
    if (throwInFlightRef.current) return
    if (!toUser?.id) {
      showError(translate("throw.noTarget"))
      return
    }
    // Only redeemed stock can be thrown; the toast names the missing item.
    if (!shop.canThrow(type)) {
      showToast(translate(`shop.insufficient.${type}`))
      return
    }
    throwInFlightRef.current = true
    setThrowBusy(true)
    try {
      if (toEl) {
        flyThrow({
          fromEl,
          toEl,
          type,
          onHit: (avatar) => stickToAvatar({ avatarEl: avatar, type }),
        })
      }
      await sendThrow({ toUser, type, source, matchId })
      shop.spend(type)
      const countKey = `${user?.id || "guest"}:${toUser.id}`
      setThrowCounts((prev) => ({
        ...prev,
        [countKey]: Math.min(10, (prev[countKey] || 0) + 1),
      }))
    } catch (err) {
      console.error(err)
      if (err?.code === "INSUFFICIENT_ITEMS") {
        showToast(translate(`shop.insufficient.${type}`))
        void shop.refresh()
      } else {
        showError(translate((THROW_ERROR_KEYS as Record<string, string>)[err?.code] || "throw.sendError"))
      }
    } finally {
      throwInFlightRef.current = false
      setThrowBusy(false)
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
    throwCountsByFriend,
    handleThrowTo,
  }
}
