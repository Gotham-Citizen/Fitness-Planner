// React
import { useCallback, useEffect, useRef, useState } from "react"

// Utils
import {
  acceptFriendRequest,
  addFriend,
  fetchFriends,
  lookupFriend,
  removeFriend,
  removeFriendRequest,
} from "../lib/index.js"

// Constants
const EMPTY_LIST = { friends: [], incoming: [], outgoing: [] }
const FRIEND_ERROR_KEYS = {
  FRIEND_SELF: "friends.selfError",
  FRIEND_NOT_FOUND: "friends.notFound",
  FRIEND_EXISTS: "friends.exists",
}

const asArray = (value) => (Array.isArray(value) ? value : [])

const normalizeFriends = (value) => ({
  friends: asArray(value?.friends),
  incoming: asArray(value?.incoming),
  outgoing: asArray(value?.outgoing),
})

/**
 * Friends list + request actions. Data loads only while the Friends page is
 * open; a QR invite code is looked up as soon as the user is authenticated so
 * the landing prompt survives the login redirect.
 */
export const useFriends = ({ authenticated, view, inviteCode, selfCode, showError, translate }) => {
  // State
  const [friends, setFriends] = useState(null)
  const [busy, setBusy] = useState(false)
  const [invite, setInvite] = useState(null)
  const [searchResult, setSearchResult] = useState(null)
  const [searching, setSearching] = useState(false)
  const inviteLookupRef = useRef(null)

  // Hooks
  const loading = authenticated && view === "friends" && friends === null

  const applyFriends = useCallback((next) => {
    if (next) setFriends(normalizeFriends(next))
  }, [])

  const showFriendError = useCallback((err, fallbackKey) => {
    const translatedKey = err?.code ? FRIEND_ERROR_KEYS[err.code] : null
    showError(translatedKey ? translate(translatedKey) : err?.message || translate(fallbackKey))
  }, [showError, translate])

  // Actions
  const runAction = useCallback(async (action, fallbackKey) => {
    setBusy(true)
    try {
      const next = await action()
      applyFriends(next)
      return next
    } catch (err) {
      showFriendError(err, fallbackKey)
      throw err
    } finally {
      setBusy(false)
    }
  }, [applyFriends, showFriendError])

  const addFriendByEmail = useCallback((email) =>
    runAction(() => addFriend({ email }), "friends.addError"), [runAction])

  const addFriendByCode = useCallback((code) =>
    runAction(() => addFriend({ code }), "friends.addError"), [runAction])

  // Look up a public profile first so the UI can show a card with an explicit
  // Add action. Both email search and QR scans land here.
  const searchFriend = useCallback(async ({ email, code } = {}) => {
    setSearching(true)
    setSearchResult(null)
    try {
      const normalizedCode = typeof code === "string" ? code.trim() : ""
      if (!email && normalizedCode && selfCode && normalizedCode.toLowerCase() === selfCode.toLowerCase()) {
        showError(translate("friends.selfError"))
        return null
      }
      const data = await lookupFriend(email ? { email } : { code: normalizedCode })
      const user = data?.user || null
      setSearchResult(user)
      if (!user) showError(translate("friends.notFound"))
      return user
    } catch (err) {
      showFriendError(err, "friends.notFound")
      throw err
    } finally {
      setSearching(false)
    }
  }, [selfCode, showError, showFriendError, translate])

  const clearSearch = useCallback(() => setSearchResult(null), [])

  const acceptRequest = useCallback((id) =>
    runAction(() => acceptFriendRequest(id), "friends.requestError"), [runAction])

  const cancelRequest = useCallback((id) =>
    runAction(() => removeFriendRequest(id), "friends.requestError"), [runAction])

  const remove = useCallback((id) =>
    runAction(() => removeFriend(id), "friends.removeError"), [runAction])

  const clearFriends = useCallback(() => {
    setFriends(EMPTY_LIST)
    setInvite(null)
    setSearchResult(null)
    inviteLookupRef.current = null
  }, [])

  const clearInvite = useCallback(() => {
    setInvite(null)
    inviteLookupRef.current = null
  }, [])

  // Load once after sign-in so the header badge can show incoming requests on
  // any screen, then refresh every time the Friends page opens.
  const loadedRef = useRef(false)
  useEffect(() => {
    if (!authenticated) {
      loadedRef.current = false
      return undefined
    }
    if (view !== "friends" && loadedRef.current) return undefined
    loadedRef.current = true
    let cancelled = false
    fetchFriends()
      .then((next) => { if (!cancelled) applyFriends(next) })
      .catch((err) => {
        if (cancelled) return
        // Settle the state even on failure: `friends === null` drives the
        // loading flag, so leaving it null would spin forever.
        setFriends(EMPTY_LIST)
        if (err?.status !== 401) showFriendError(err, "friends.loadError")
      })
    return () => { cancelled = true }
  }, [authenticated, view, applyFriends, showFriendError])

  // Background refresh (realtime events, returning to the page). Never touches
  // the busy flag so list actions stay independent.
  const refresh = useCallback(async () => {
    if (!authenticated) return null
    try {
      const next = await fetchFriends()
      applyFriends(next)
      return next
    } catch (err) {
      if (err?.status !== 401) showFriendError(err, "friends.loadError")
      return null
    }
  }, [authenticated, applyFriends, showFriendError])

  useEffect(() => {
    if (!authenticated || !inviteCode || inviteLookupRef.current === inviteCode) return undefined
    inviteLookupRef.current = inviteCode
    let cancelled = false
    setInvite({ status: "loading", code: inviteCode })
    lookupFriend(inviteCode)
      .then((data) => {
        if (cancelled) return
        const user = data?.user
        setInvite(user ? { status: "found", code: inviteCode, user } : { status: "missing", code: inviteCode })
        if (!user) showError(translate("friends.inviteMissing"))
      })
      .catch(() => {
        if (cancelled) return
        setInvite({ status: "missing", code: inviteCode })
        showError(translate("friends.inviteMissing"))
      })
    return () => { cancelled = true }
  }, [authenticated, inviteCode, showError, translate])

  return {
    friends,
    loading,
    busy,
    invite,
    searchResult,
    searching,
    addFriendByEmail,
    addFriendByCode,
    refresh,
    searchFriend,
    clearSearch,
    acceptRequest,
    cancelRequest,
    remove,
    clearFriends,
    clearInvite,
  }
}
