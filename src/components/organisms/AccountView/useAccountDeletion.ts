// React
import { useState } from "react"

// Libraries
import { useTranslation } from "react-i18next"

import type { User } from "../../../types/index"

// Two-step account deletion: confirm by typing the account email.
/** What the two-step deletion needs from the page. */
export type UseAccountDeletionArgs = {
  user: User
  onDeleteAccount?: () => unknown
}

export const useAccountDeletion = ({ user, onDeleteAccount }: UseAccountDeletionArgs) => {
  const { t } = useTranslation()
  const [deleting, setDeleting] = useState(false)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const [deleteDraft, setDeleteDraft] = useState("")
  const [deleteError, setDeleteError] = useState<string | null>(null)

  const startDelete = () => {
    setDeleteDraft("")
    setDeleteError(null)
    setConfirmingDelete(true)
  }

  const cancelDelete = () => {
    if (deleting) return
    setConfirmingDelete(false)
    setDeleteDraft("")
    setDeleteError(null)
  }

  const confirmDelete = async () => {
    if (deleting) return false
    if (String(deleteDraft || "").trim().toLowerCase() !== String(user?.email || "").trim().toLowerCase()) {
      setDeleteError(t("account.emailMismatch"))
      return false
    }
    try {
      setDeleting(true)
      setDeleteError(null)
      await onDeleteAccount?.()
      // Success unmounts this view via logout -> main page; do not reset state.
      return true
    } catch (err) {
      setDeleteError((err as { message?: string }).message || t("account.failedDelete"))
      setDeleting(false)
      return false
    }
  }

  return {
    deleting,
    confirmingDelete,
    deleteDraft,
    setDeleteDraft,
    deleteError,
    setDeleteError,
    startDelete,
    cancelDelete,
    confirmDelete,
  }
}
