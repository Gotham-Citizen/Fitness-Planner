// Libraries
import { useTranslation } from "react-i18next"

// Components
import { Button } from "../../atoms/index"

// Utils
import { THROW_ITEMS, THROW_TYPES } from "../../../lib/index"

import type { PointsToday } from "../../../types/points"

// Styles
import "./PointsShopView.css"

const RULES = ["visit", "session", "record"]

/**
 * Points shop: the balance, how points are earned, and the four throw items
 * that can be redeemed. Throwing only works with redeemed stock (enforced by
 * the server; the friends and PK screens show the "not enough" toast).
 */
type PointsShopViewProps = {
  points?: number
  /** Redeemed stock per throw type. */
  items?: Record<string, number>
  /** Point cost per throw type. */
  costs?: Record<string, number>
  today: PointsToday | null
  /** The throw type currently being redeemed, if any. */
  redeeming?: string | null
  onRedeem: (type: string) => Promise<unknown>
  onBack: () => void
}

export const PointsShopView = ({
  points = 0,
  items = {},
  costs = {},
  today,
  redeeming = null,
  onRedeem,
  onBack,
}: PointsShopViewProps) => {
  const { t } = useTranslation()

  return (
    <section className="points-shop" aria-label={t("shop.title")}>
      <Button className="balance-back" onClick={onBack}>
        {t("common.back")}
      </Button>

      <div className="points-balance-card">
        <span className="points-balance-label">{t("shop.balance")}</span>
        <span className="points-balance-value">{points}</span>
        <span className="points-balance-sub">
          {today?.sessionEarned ? t("shop.sessionEarned") : t("shop.sessionAvailable")}
        </span>
      </div>

      <div className="points-rules">
        <h3 className="points-rules-title">{t("shop.howToEarn")}</h3>
        <ul className="points-rule-list">
          {RULES.map((rule) => (
            <li key={rule} className="points-rule">
              <span className="points-rule-amount">{t(`shop.rule.${rule}.amount`)}</span>
              <span className="points-rule-text">{t(`shop.rule.${rule}.text`)}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="points-items">
        <h3 className="points-items-title">{t("shop.itemsTitle")}</h3>
        <ul className="points-item-grid">
          {THROW_TYPES.map((type) => {
            const cost = Number(costs[type]) || 0
            const owned = Number(items[type]) || 0
            const affordable = points >= cost
            return (
              <li key={type} className="points-item">
                <span className="points-item-emoji" aria-hidden="true">{THROW_ITEMS[type].emoji}</span>
                <span className="points-item-name">{t(`throw.items.${type}`)}</span>
                <span className="points-item-owned">{t("shop.owned", { count: owned })}</span>
                <span className="points-item-cost">{t("shop.cost", { points: cost })}</span>
                {/* Only the amount owned changes when a redeem lands. The
                    tapped card stays live so its press effect is not cut;
                    the other cards wait for the request to finish. */}
                <Button
                  size="detail-small"
                  className="points-item-redeem"
                  disabled={!affordable || (redeeming !== null && redeeming !== type)}
                  aria-busy={redeeming === type || undefined}
                  onClick={() => onRedeem?.(type)}
                >
                  {t("shop.redeem")}
                </Button>
              </li>
            )
          })}
        </ul>
      </div>
    </section>
  )
}
