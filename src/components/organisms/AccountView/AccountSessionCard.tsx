// Libraries
import { useTranslation } from "react-i18next"
import type { ChangeEvent, KeyboardEvent } from "react"

import type { AccountEditor } from "./accountTypes"
// Components
import { Button, HoldToDeleteButton, TextInput } from "../../atoms"

import type { User } from "../../../types/index"

/** What the session card receives. */
export type AccountSessionCardProps = {
  user: User
  editor: AccountEditor
  onLogout: () => void
}

export const AccountSessionCard = ({ user, editor, onLogout }: AccountSessionCardProps) => {
  const { t } = useTranslation()

  return (
    <div className="account-card">
      <h3 className="account-section-title">{t("account.session")}</h3>
      <div className="account-actions">
        <Button variant="ghost" onClick={onLogout}>
          {t("account.logout")}
        </Button>
        {!editor.confirmingDelete && (
          <Button variant="ghost" tone="danger" className="delete-button" onClick={editor.startDelete}>
            {t("account.deleteAccount")}
          </Button>
        )}
      </div>
      {editor.confirmingDelete && (
        <div className="account-edit">
          <p className="account-hint">{t("account.deleteHint")}</p>
          <label className="auth-label">
            {t("account.typeEmailConfirm", { email: user.email || "" })}
            <TextInput
              type="email"
              value={editor.deleteDraft}
              onChange={(e: ChangeEvent<HTMLInputElement>) => { editor.setDeleteDraft(e.target.value); editor.setDeleteError(null) }}
              onKeyDown={(e: KeyboardEvent<HTMLInputElement>) => {
                if (e.key !== "Enter" || e.nativeEvent?.isComposing || e.nativeEvent?.keyCode === 229) return
                e.preventDefault()
                editor.confirmDelete()
              }}
              placeholder={user.email || t("auth.emailPh")}
              aria-label={t("auth.email")}
              autoFocus
            />
          </label>
          {editor.deleteError && <p className="account-inline-error">{editor.deleteError}</p>}
          <div className="account-edit-row">
            <HoldToDeleteButton
              variant="ghost"
              tone="danger-text"
              size="detail-small"
              onConfirm={editor.confirmDelete}
              disabled={editor.deleting}
              busy={editor.deleting}
              ariaLabel={t("account.confirmDelete")}
            >
              {editor.deleting ? t("account.deleting") : t("account.confirmDelete")}
            </HoldToDeleteButton>
            <Button variant="ghost" size="detail-small" onClick={editor.cancelDelete} disabled={editor.deleting}>
              {t("account.cancel")}
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
