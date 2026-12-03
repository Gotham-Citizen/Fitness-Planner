import { useTranslation } from "react-i18next"

import { PointsShopView } from "../../components/organisms/index.js"
import { AuthTemplate } from "../../components/templates/index.js"

/**
 * Points shop page. Thin composition around PointsShopView.
 */
export const PointsShopPage = ({ banner, points, items, costs, today, redeeming, onRedeem, onBack }) => {
  const { t } = useTranslation()

  return (
    <AuthTemplate banner={banner} pageTitle={t("shop.title")}>
      <PointsShopView
        points={points}
        items={items}
        costs={costs}
        today={today}
        redeeming={redeeming}
        onRedeem={onRedeem}
        onBack={onBack}
      />
    </AuthTemplate>
  )
}
