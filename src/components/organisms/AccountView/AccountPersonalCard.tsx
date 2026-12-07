// Libraries
import { useTranslation } from "react-i18next"
import type { ChangeEvent } from "react"

// Components
import { FieldError, TextInput } from "../../atoms/index"
import { SaveCancelRow } from "../../molecules/index"
import { formatAccountDate, genderLabel } from "./accountOptions"
import type { AccountEditor } from "./accountTypes"

// Utils
import { localeFromI18n } from "../../../utils/locale"
import { isValidEmail } from "../../../utils/validation"

import type { User } from "../../../types/user"

/** What the personal-info card receives. */
export type AccountPersonalCardProps = {
  user: User
  editor: AccountEditor
}

export const AccountPersonalCard = ({ user, editor }: AccountPersonalCardProps) => {
  const { t, i18n } = useTranslation()
  const locale = localeFromI18n(i18n)

  return (
    <div className="account-card">
      <h3 className="account-section-title">{t("account.personalInfo")}</h3>

      <div className={`account-row ${editor.editing === "email" ? "is-editing" : ""}`}>
        <span className="account-label">{t("account.email")}</span>
        {editor.editing === "email" ? (
          <div className="account-edit">
            <TextInput
              type="email"
              value={editor.emailDraft}
              onChange={(e: ChangeEvent<HTMLInputElement>) => { editor.setEmailDraft(e.target.value); editor.setFieldError(null) }}
              placeholder={t("auth.emailPh")}
              aria-label={t("account.emailAddr")}
              autoFocus
            />
            <SaveCancelRow
              saving={editor.savingField === "email"}
              saveDisabled={!isValidEmail(editor.emailDraft)}
              onSave={editor.saveEmail}
              onCancel={editor.cancelEdit}
              savingLabel={t("account.saving")}
              saveLabel={t("account.save")}
              cancelLabel={t("account.cancel")}
              retryLabel={t("common.retryFailed")}
            />
            <FieldError error={editor.fieldError} />
          </div>
        ) : (
          <>
            <span className="account-value">{user.email || "—"}</span>
            <button type="button" className="account-row-edit-btn" onClick={() => editor.startEdit("email")} disabled={editor.editing !== null}>
              {t("common.edit")}
            </button>
          </>
        )}
      </div>

      <div className="account-row">
        <button
          type="button"
          className="account-row-expand"
          onClick={() => editor.openPicker("gender")}
          disabled={editor.rowDisabled}
          aria-label={t("account.gender")}
        >
          <span className="account-label">{t("account.gender")}</span>
          <span className="account-value">{genderLabel(t, user.gender)}</span>
          <span className="history-expand-icon" aria-hidden="true">&rsaquo;</span>
        </button>
      </div>
      <p className="account-hint" role="status" aria-live="polite">
        {editor.savingField === "gender" ? t("account.saving") : t("account.genderHint")}
      </p>
      {editor.genderError && <p className="account-inline-error">{editor.genderError}</p>}

      <div className="account-row">
        <span className="account-label">{t("account.memberSinceRow")}</span>
        <span className="account-value">{formatAccountDate(user.createdAt, locale)}</span>
      </div>
      <div className={`account-row ${editor.editing === "bodyweight" ? "is-editing" : ""}`}>
        <span className="account-label">{t("account.bodyweight")}</span>
        {editor.editing === "bodyweight" ? (
          <div className="account-edit">
            <div className="account-edit-row">
              <TextInput
                type="number"
                min="20"
                max="1500"
                step="0.1"
                value={editor.bwDraft}
                onChange={(e: ChangeEvent<HTMLInputElement>) => { editor.setBwDraft(e.target.value); editor.setFieldError(null) }}
                placeholder={t("account.bodyweightPh")}
                aria-label={t("account.bodyweight")}
                autoFocus
              />
              <select
                className="text-input text-input--unit"
                value={editor.bwUnitDraft}
                onChange={(e: ChangeEvent<HTMLSelectElement>) => editor.handleBodyweightUnitChange(e.target.value)}
                aria-label={t("account.bodyweightUnit")}
              >
                <option value="kg">kg</option>
                <option value="lbs">lbs</option>
              </select>
            </div>
            <p className="account-hint">{t("account.bodyweightHint")}</p>
            <SaveCancelRow
              saving={editor.savingField === "bodyweight"}
              onSave={editor.saveBodyweight}
              onCancel={editor.cancelEdit}
              savingLabel={t("account.saving")}
              saveLabel={t("account.save")}
              cancelLabel={t("account.cancel")}
              retryLabel={t("common.retryFailed")}
            />
            <FieldError error={editor.fieldError} />
          </div>
        ) : (
          <>
            <span className="account-value">{user.bodyweight != null ? `${user.bodyweight} ${user.bodyweightUnit || "kg"}` : t("common.notSet")}</span>
            <button type="button" className="account-row-edit-btn" onClick={() => editor.startEdit("bodyweight")} disabled={editor.editing !== null}>
              {t("common.edit")}
            </button>
          </>
        )}
      </div>
      <div className="account-row">
        <span className="account-label">{t("account.userId")}</span>
        <span className="account-value account-mono">{user.id || "—"}</span>
      </div>
    </div>
  )
}
