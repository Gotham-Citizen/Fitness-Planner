// React
import { useState } from "react"

// Libraries
import { useTranslation } from "react-i18next"
import type { ChangeEvent, KeyboardEvent } from "react"

// Components
import { Button, TextInput } from "../../atoms/index"
import { ModalShell } from "../ModalShell/ModalShell"

import type { WorkoutList } from "../../../types/workout"

// Styles
import "./RenameDialog.css"

/**
 * Rename dialog for a workout list. Built on ModalShell so the mask/card use
 * the shared dialog motion (mask → 0.45, card springs 0.8 → 1, close fades
 * out and shrinks slightly). When the new name collides with another list
 * (case-insensitive), the conflict confirmation is shown inside this dialog
 * instead of stacking a second one.
 */
/** Rename knobs the list store understands. */
export type RenameOptions = { checkConflict?: boolean; ignoreId?: string | null }

/** A rename either lands, needs a conflict confirmation, or fails (null). */
export type RenameResult =
  | { status: string; proposed?: string }
  | WorkoutList
  | null
  | undefined

export type RenameDialogProps = {
  currentName: string
  onRename?: (name: string, options: RenameOptions) => Promise<RenameResult> | RenameResult
  onClose: () => void
}

export const RenameDialog = ({ currentName, onRename, onClose }: RenameDialogProps) => {
  const { t } = useTranslation()
  const [name, setName] = useState(currentName)
  const [busy, setBusy] = useState(false)
  const [conflict, setConflict] = useState<{ proposed: string } | null>(null)

  const commit = async (nextName: string, { force = false }: { force?: boolean } = {}) => {
    const trimmed = nextName.trim()
    if (!trimmed || !onRename || busy) return
    setBusy(true)
    const result = await onRename(trimmed, { checkConflict: !force })
    if (result && "status" in result && result.status === "conflict") {
      setConflict({ proposed: result.proposed ?? trimmed })
      setBusy(false)
      return
    }
    if (result) {
      onClose()
      return
    }
    // Failure: App already toasted; keep the dialog open to retry.
    setBusy(false)
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    // Enter confirms an IME candidate first; only submit once composition ends.
    if (event.nativeEvent?.isComposing || event.nativeEvent?.keyCode === 229) return
    if (event.key === "Enter") {
      event.preventDefault()
      commit(name)
    }
  }

  const requestClose = () => {
    if (!busy) onClose()
  }

  return (
    <ModalShell
      dialogClassName="rename-dialog"
      label={t("editWorkout.rename")}
      title={t("editWorkout.rename")}
      titleAs="h3"
      onClose={requestClose}
      closeLabel={t("lists.cancel")}
      showCloseButton={false}
      footer={(close) =>
        conflict ? (
          <>
            <Button variant="ghost" onClick={close} disabled={busy}>
              {t("lists.keepName", { name: currentName })}
            </Button>
            <Button
              onClick={() => commit(conflict.proposed, { force: true })}
              disabled={busy}
            >
              {busy ? t("lists.renaming") : t("lists.yesRename")}
            </Button>
          </>
        ) : (
          <>
            <Button variant="ghost" onClick={close} disabled={busy}>
              {t("editWorkout.cancelRename")}
            </Button>
            <Button onClick={() => commit(name)} disabled={!name.trim() || busy}>
              {busy ? t("lists.renaming") : t("editWorkout.saveName")}
            </Button>
          </>
        )
      }
    >
      {conflict ? (
        <p className="rename-dialog-conflict" role="alert">
          {t("lists.wantRename", { from: currentName, to: conflict.proposed })}
        </p>
      ) : (
        <TextInput
          autoFocus
          value={name}
          onChange={(event: ChangeEvent<HTMLInputElement>) => setName(event.target.value)}
          onKeyDown={handleKeyDown}
          aria-label={t("editWorkout.renameAria")}
        />
      )}
    </ModalShell>
  )
}
