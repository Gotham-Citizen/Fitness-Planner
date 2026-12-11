// Libraries
import { useTranslation } from "react-i18next"

import type { AccountEditor } from "./accountTypes"

import type { User } from "../../../types/user"

/** What the preferences card receives. */
export type AccountPrefsCardProps = {
  user: User
  editor: AccountEditor
  onOpenTimerAlerts?: () => void
  onOpenPlanSchedule?: () => void
}

export const AccountPrefsCard = ({
  user,
  editor,
  onOpenTimerAlerts,
  onOpenPlanSchedule,
}: AccountPrefsCardProps) => {
  const { t } = useTranslation()

  return (
    <div className="account-card">
      <h3 className="account-section-title">{t("account.prefs")}</h3>

      {/* General weight unit — default for exercise/set weights */}
      <div className="account-row">
        <button
          type="button"
          className="account-row-expand"
          onClick={() => editor.setPicker("generalUnit")}
          disabled={editor.rowDisabled}
          aria-label={t("account.weightUnit")}
        >
          <span className="account-label">{t("account.weightUnit")}</span>
          <span className="account-value">{editor.currentGeneralUnit}</span>
          <span className="history-expand-icon" aria-hidden="true">&rsaquo;</span>
        </button>
      </div>
      <p className="account-hint" role="status" aria-live="polite">
        {editor.savingField === "generalUnit" ? t("account.saving") : t("account.weightUnitHint")}
      </p>
      {editor.generalUnitError && <p className="account-inline-error">{editor.generalUnitError}</p>}

      {/* Effort — opens a RIR/RPE bottom picker */}
      <div className="account-row">
        <button
          type="button"
          className="account-row-expand"
          onClick={() => editor.setPicker("effort")}
          disabled={editor.rowDisabled}
          aria-label={t("account.effortPerSet")}
        >
          <span className="account-label">{t("account.effortPerSet")}</span>
          <span className="account-value">{editor.currentEffort === "off" ? t("common.off") : editor.currentEffort.toUpperCase()}</span>
          <span className="history-expand-icon" aria-hidden="true">&rsaquo;</span>
        </button>
      </div>
      <p className="account-hint" role="status" aria-live="polite">
        {editor.savingField === "effort" ? t("account.saving") : t("account.effortHint")}
      </p>
      {editor.effortError && <p className="account-inline-error">{editor.effortError}</p>}

      {/* Language — expand row + bottom picker, matching Theme/Unit/Effort */}
      <div className="account-row">
        <button
          type="button"
          className="account-row-expand"
          onClick={() => editor.setPicker("language")}
          disabled={editor.rowDisabled}
          aria-label={t("account.language")}
        >
          <span className="account-label">{t("account.language")}</span>
          <span className="account-value">{editor.currentLanguageLabel}</span>
          <span className="history-expand-icon" aria-hidden="true">&rsaquo;</span>
        </button>
      </div>
      {editor.savingField === "language" && (
        <p className="account-hint" role="status" aria-live="polite">{t("account.saving")}</p>
      )}
      {editor.languageError && <p className="account-inline-error">{editor.languageError}</p>}

      {/* Theme — opens a bottom picker where each row is painted in that theme's colors */}
      <div className="account-row account-row--theme">
        <button
          type="button"
          className="account-row-expand"
          onClick={() => editor.setPicker("theme")}
          disabled={editor.rowDisabled}
          aria-label={t("account.theme")}
        >
          <span className="account-label">{t("account.theme")}</span>
          <span className="account-value">{editor.themeLabel}</span>
          <span className="history-expand-icon" aria-hidden="true">&rsaquo;</span>
        </button>
      </div>

      <div className="account-row">
        <button
          type="button"
          className="account-row-expand"
          onClick={() => onOpenTimerAlerts?.()}
          aria-label={t("account.timerAlertsAria", { summary: editor.timerSummary })}
        >
          <span className="account-label">{t("account.timerAlerts")}</span>
          <span className="account-value">{editor.timerSummary}</span>
          <span className="history-expand-icon" aria-hidden="true">&rsaquo;</span>
        </button>
      </div>

      <div className="account-row">
        <button
          type="button"
          className="account-row-expand"
          onClick={() => editor.openPicker("muscleBubbles")}
          disabled={editor.rowDisabled}
          aria-label={t("account.muscleBubbles")}
        >
          <span className="account-label">{t("account.muscleBubbles")}</span>
          <span className="account-value">{(user?.showMuscleBubbles ?? 1) ? t("common.on") : t("common.off")}</span>
          <span className="history-expand-icon" aria-hidden="true">&rsaquo;</span>
        </button>
      </div>
      <p className="account-hint" role="status" aria-live="polite">
        {editor.savingField === "muscleBubbles" ? t("account.saving") : t("account.muscleBubblesHint")}
      </p>
      {editor.muscleBubbleError && <p className="account-inline-error">{editor.muscleBubbleError}</p>}

      {/* Meme mode — Off / Cat / Dog / Cats & Dogs */}
      <div className="account-row">
        <button
          type="button"
          className="account-row-expand"
          onClick={() => editor.openPicker("memeMode")}
          disabled={editor.rowDisabled}
          aria-label={t("account.memeModeAria", { summary: editor.currentMemeModeLabel })}
        >
          <span className="account-label">{t("account.memeMode")}</span>
          <span className="account-value">{editor.currentMemeModeLabel}</span>
          <span className="history-expand-icon" aria-hidden="true">&rsaquo;</span>
        </button>
      </div>
      <p className="account-hint" role="status" aria-live="polite">
        {editor.savingField === "memeMode" ? t("account.saving") : t("account.memeModeHint")}
      </p>
      {editor.memeModeError && <p className="account-inline-error">{editor.memeModeError}</p>}

      <div className="account-row">
        <button
          type="button"
          className="account-row-expand"
          onClick={() => onOpenPlanSchedule?.()}
          aria-label={t("account.planScheduleAria", { summary: editor.planScheduleSummary })}
        >
          <span className="account-label">{t("account.planSchedule")}</span>
          <span className="account-value">{editor.planScheduleSummary}</span>
          <span className="history-expand-icon" aria-hidden="true">&rsaquo;</span>
        </button>
      </div>
    </div>
  )
}
