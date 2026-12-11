import { useState } from "react"

import type { ReactNode } from "react"

import { Button } from "../../atoms/index"

type SaveCancelRowProps = {
  saving?: boolean
  saveDisabled?: boolean
  onSave?: () => void | Promise<void>
  onCancel?: () => void
  savingLabel?: ReactNode
  saveLabel?: ReactNode
  cancelLabel?: ReactNode
  /** Label the save button wears after a failed submit. */
  retryLabel?: ReactNode
}

/**
 * Paired Save/Cancel row (`.account-edit-row`) shared by inline editors.
 * `saving` swaps the save label and locks both buttons; `saveDisabled`
 * adds extra save gating (e.g. invalid input).
 *
 * `onSave` may reject: the save button then turns red, keeps the
 * "failed — tap to retry" label, and clicking it re-runs `onSave`.
 */
export const SaveCancelRow = ({
  saving = false,
  saveDisabled = false,
  onSave,
  onCancel,
  savingLabel,
  saveLabel,
  cancelLabel,
  retryLabel,
}: SaveCancelRowProps) => {
  const [failed, setFailed] = useState(false)

  const handleSave = async () => {
    // Clearing before the retry lets the shake restart if this attempt fails too.
    setFailed(false)
    try {
      await onSave?.()
    } catch {
      setFailed(true)
    }
  }

  return (
    <div className="account-edit-row">
      <Button
        size="detail-small"
        onClick={handleSave}
        disabled={saving || saveDisabled}
        failed={failed}
        retryLabel={retryLabel}
      >
        {saving ? savingLabel : saveLabel}
      </Button>
      <Button variant="ghost" size="detail-small" onClick={onCancel} disabled={saving}>
        {cancelLabel}
      </Button>
    </div>
  )
}
