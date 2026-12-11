import { useTranslation } from "react-i18next"

import { Button, HoldToDeleteButton } from "../../atoms/index"
import { ModalShell } from "../ModalShell/ModalShell"

import type { WeightPoint } from "../../../lib/bodyweightChart"
import { deltaColor, formatWeighInDate } from "../../../lib/bodyweightChart"
import { localeFromI18n } from "../../../utils/locale"

import type { WeighIn, WeightUnit } from "../../../types/workout"

/** One week's weigh-ins, as `weeklyGroups` groups them (newest first). */
type WeighInWeek = {
  key: string
  avg: number
  n: number
  delta: number | null
  entries: (WeighIn & WeightPoint)[]
}

/** The history sheet behind the bodyweight card. */
export type WeighInsModalProps = {
  groups: WeighInWeek[]
  /** Unit every weight in `groups` is already shown in. */
  unit: WeightUnit
  /** The entry whose delete is in flight. */
  deletingId?: string | null
  onDeleteWeighIn: (id: string) => unknown
  onClose: () => void
}

export const WeighInsModal = ({ groups, unit, deletingId, onDeleteWeighIn, onClose }: WeighInsModalProps) => {
  const { t, i18n } = useTranslation()
  const locale = localeFromI18n(i18n)
  const total = groups.reduce((n: number, week: WeighInWeek) => n + week.n, 0)
  const fmt = (iso: string | null | undefined) => formatWeighInDate(iso, locale)
  return (
    <ModalShell
      dialogClassName="weigh-ins-modal"
      label={t("weighins.title")}
      title={t("weighins.count", { n: total })}
      titleAs="h3"
      onClose={onClose}
      closeLabel={t("weighins.close")}
      footer={(close) => (
        <Button onClick={close}>
          {t("weighins.done")}
        </Button>
      )}
    >
      {groups.length === 0 ? (
            <p className="balance-hint">{t("weighins.empty")}</p>
          ) : (
            <div className="bw-history-weeks">
              {groups.map((week: WeighInWeek) => (
                <section key={week.key} data-week={week.key} aria-label={t("weighins.weekOf", { date: fmt(`${week.key}T12:00:00`) })}>
                  <div className="bw-week-head">
                    <span className="bw-week-title">{t("weighins.weekOf", { date: fmt(`${week.key}T12:00:00`) })}</span>
                    <span className="bw-week-average">{t("weighins.average", { v: week.avg, u: unit })}</span>
                    {week.delta !== null && (
                      <span className="bw-week-delta" style={{ color: deltaColor(week.delta) }}>
                        {week.delta > 0 ? "+" : ""}{week.delta} {unit}
                      </span>
                    )}
                  </div>
                  <ul className="bw-history-list">
                    {week.entries.map((w: WeighIn & WeightPoint) => (
                      <li key={w.id} className="bw-history-row">
                        <span className="bw-history-date">{fmt(w.loggedAt)}</span>
                        <span className="bw-history-value">{w.weight} {w.unit}</span>
                        <HoldToDeleteButton
                          variant="ghost"
                          size="detail-small"
                          tone="danger-text"
                          onConfirm={() => { void onDeleteWeighIn(w.id) }}
                          disabled={deletingId != null && deletingId !== w.id}
                          busy={deletingId === w.id}
                          ariaLabel={t("weighins.deleteAria", { date: fmt(w.loggedAt) })}
                        >
                          {deletingId === w.id ? t("weighins.deleting") : t("weighins.delete")}
                        </HoldToDeleteButton>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          )}
    </ModalShell>
  )
}
