import { useTranslation } from "react-i18next"
import type { ReactNode } from "react"

import { PointsShopView } from "../../components/organisms/index"
import { AuthTemplate } from "../../components/templates/index"

import type { PointsToday } from "../../types/points"

/** What the shell hands the points shop page. */
export type PointsShopPageProps = {
  banner: ReactNode
  points: number
  items: Record<string, number>
  costs: Record<string, number>
  today: PointsToday | null
  redeeming: string | null
  onRedeem: (type: string) => Promise<unknown>
  onBack: () => void
}

/**
 * Points shop page. Thin composition around PointsShopView.
 */
export const PointsShopPage = ({
  banner,
  points,
  items,
  costs,
  today,
  redeeming,
  onRedeem,
  onBack,
}: PointsShopPageProps) => {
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
