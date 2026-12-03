import { useTranslation } from "react-i18next"

import { Button, HoldToDeleteButton } from "../../atoms/index.js"
import { ModalShell } from "../ModalShell/ModalShell.jsx"

import { deltaColor, formatWeighInDate } from "../../../lib/bodyweightChart.js"
import { localeFromI18n } from "../../../utils/locale.js"

export const WeighInsModal = ({ groups, unit, deletingId, onDeleteWeighIn, onClose }) => {
  const { t, i18n } = useTranslation()
  const locale = localeFromI18n(i18n)
  const total = groups.reduce((n, week) => n + week.n, 0)
  const fmt = (iso) => formatWeighInDate(iso, locale)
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
              {groups.map((week) => (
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
                    {week.entries.map((w) => (
                      <li key={w.id} className="bw-history-row">
                        <span className="bw-history-date">{fmt(w.loggedAt)}</span>
                        <span className="bw-history-value">{w.weight} {w.unit}</span>
                        <HoldToDeleteButton
                          variant="ghost"
                          size="detail-small"
                          tone="danger-text"
                          onConfirm={() => onDeleteWeighIn(w.id)}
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
