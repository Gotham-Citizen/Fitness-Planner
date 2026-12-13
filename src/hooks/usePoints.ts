// React
import { useCallback, useEffect, useRef, useState } from "react"

import type { ShowToast, Translate } from "./types"

// Utils
import { fetchPoints, redeemShopItem } from "../lib/index"

import type { PointsToday } from "../types/points"

/** Everything the points/shop page reads from the app shell. */
export type PointsArgs = {
  authenticated: boolean
  userId?: string | null
  showToast?: ShowToast
  translate?: Translate
}

/**
 * Points balance, shop inventory and the daily earning state. The server owns
 * the rules (first session of the day, ranking bonuses, daily visit), so this
 * hook only mirrors what it returns and refreshes around mutations.
 *
 * The cached payload is tagged with the user it belongs to, so switching
 * accounts never shows the previous user's balance.
 */
export const usePoints = ({ authenticated, userId, showToast, translate }: PointsArgs) => {
  // State
  const [cache, setCache] = useState<{
    userId: string
    balance: number
    items: Record<string, number>
    costs: Record<string, number>
    today: PointsToday | null
  } | null>(null)
  // The item type being redeemed (null when idle). Tracked per item so the
  // shop only touches the card the user tapped: the others — and the tapped
  // card's own press effect — are left exactly as they were.
  const [redeeming, setRedeeming] = useState<string | null>(null)
  const translateRef = useRef(translate)
  const toastRef = useRef(showToast)

  useEffect(() => {
    translateRef.current = translate
    toastRef.current = showToast
  }, [translate, showToast])

  const refresh = useCallback(async () => {
    if (!authenticated || !userId) return null
    try {
      const next = await fetchPoints()
      setCache({ ...next, userId })
      return next
    } catch {
      return null
    }
  }, [authenticated, userId])

  useEffect(() => {
    // Deferred a microtask so the fetch is not a synchronous setState in the
    // effect body (React warns, and it would render twice on mount).
    void Promise.resolve().then(() => refresh())
  }, [refresh])

  const redeem = useCallback(async (type: string) => {
    if (redeeming) return null
    setRedeeming(type)
    try {
      const next = await redeemShopItem(type)
      if (userId) setCache({ ...next, userId })
      const name = translateRef.current?.(`throw.items.${type}`) || type
      toastRef.current?.(translateRef.current?.("shop.redeemed", { item: name }) || "Redeemed")
      return next
    } catch (err) {
      const message = err?.code === "SHOP_NOT_ENOUGH_POINTS"
        ? translateRef.current?.("shop.notEnoughPoints")
        : translateRef.current?.("shop.redeemError")
      toastRef.current?.(message || "Could not redeem")
      return null
    } finally {
      setRedeeming(null)
    }
  }, [redeeming, userId])

  const canThrow = useCallback((type: string, count = 1) => {
    if (!cache || cache.userId !== userId) {
      // Before the first load the server is still authoritative.
      return true
    }
    return (Number(cache.items?.[type]) || 0) >= count
  }, [cache, userId])

  const spend = useCallback((type: string, count = 1) => {
    setCache((current) => {
      if (!current) return current
      const owned = Number(current.items?.[type]) || 0
      return { ...current, items: { ...current.items, [type]: Math.max(0, owned - count) } }
    })
  }, [])

  const state = cache && cache.userId === userId ? cache : null

  return {
    points: Number(state?.balance) || 0,
    items: state?.items || {},
    costs: state?.costs || {},
    today: state?.today || null,
    busy: redeeming != null,
    redeeming,
    refresh,
    redeem,
    canThrow,
    spend,
  }
}
