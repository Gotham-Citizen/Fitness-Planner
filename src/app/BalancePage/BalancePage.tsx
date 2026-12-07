import { useTranslation } from "react-i18next"
import type { ReactNode } from "react"

import { Button } from "../../components/atoms/index"
import { MuscleBalanceView, StructuralBalance } from "../../components/organisms/index"
import { AuthTemplate } from "../../components/templates/index"

import type { Exercise } from "../../types/exercise"
import type { User } from "../../types/user"
import type { Session } from "../../types/workout"

/** Which stats screen a render is: muscle balance, or its structural detail. */
export type BalanceMode = "balance" | "structural"

/** What the shell hands the stats page. */
export type BalancePageProps = {
  banner: ReactNode
  mode?: BalanceMode
  sessions: Session[]
  exercises: Exercise[]
  user: User | null
  bodyweightKg: number
  gender: string | null | undefined
  onOpenStructural: () => void
  onBackToBalance: () => void
}

/**
 * Stats page: covers both `balance` and `structural-balance` views.
 * Thin composition.
 */
export const BalancePage = ({
  banner,
  mode = "balance",
  sessions,
  exercises,
  user,
  bodyweightKg,
  gender,
  onOpenStructural,
  onBackToBalance,
}: BalancePageProps) => {
  const { t } = useTranslation()
  return (
    <AuthTemplate banner={banner} pageTitle={mode === "structural" ? t("structural.title") : t("balance.title")}>
      {mode === "structural" ? (
        <section className="balance-view" aria-label={t("structural.detailLabel")}>
          <Button className="balance-back" onClick={onBackToBalance}>
            {t("balance.backToStats")}
          </Button>
          <StructuralBalance
            sessions={(sessions || []).filter((s) => s?.completedAt)}
            exercises={exercises || []}
            bodyweightKg={bodyweightKg}
            gender={gender}
          />
        </section>
      ) : (
        <MuscleBalanceView
          sessions={sessions}
          exercises={exercises || []}
          user={user}
          gender={gender}
          onOpenStructural={onOpenStructural}
        />
      )}
    </AuthTemplate>
  )
}
