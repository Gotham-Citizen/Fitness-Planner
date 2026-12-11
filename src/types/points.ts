/** Today's points progress, as the shop endpoint reports it. */
export type PointsToday = {
  /** True once the daily visit points are already banked. */
  visitEarned?: boolean | null
  /** True once the daily session points are already banked. */
  sessionEarned?: boolean | null
}

/** The shop state both points endpoints return. */
export type PointsState = {
  balance: number
  /** Owned stock per throw item type. */
  items: Record<string, number>
  /** Point cost per throw item type. */
  costs: Record<string, number>
  today: PointsToday
}
