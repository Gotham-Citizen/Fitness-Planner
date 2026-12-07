import type { RefObject } from "react"

import { Button } from "../../atoms/index"

type ListRef = { id: string; name: string }

/** A case-only duplicate the user is being asked about. */
export type PendingRename = { existing: ListRef; proposed: string }

export const RenameConfirm = ({ inline = false, pendingRename, busy, renaming, resolving, confirmRef, onConfirm, onDecline, t }: {
  inline?: boolean
  pendingRename: PendingRename
  busy: boolean
  renaming: boolean
  resolving: boolean
  confirmRef: RefObject<HTMLButtonElement | null>
  onConfirm: () => void
  onDecline: () => void
  t: (key: string, options?: Record<string, unknown>) => string
}) => {
  return (
    <div className={inline ? "rename-confirm rename-confirm-inline" : "rename-confirm"} role="alert">
      <p>
        {t("save.wantRename", { from: pendingRename.existing.name, to: pendingRename.proposed })}
      </p>
      <div className="rename-confirm-actions">
        <Button
          ref={confirmRef}
          onClick={onConfirm}
          disabled={busy}
        >
          {renaming ? t("save.renaming") : t("save.yesRenameAdd")}
        </Button>
        <Button
          variant="ghost"
          onClick={onDecline}
          disabled={busy}
        >
          {resolving ? t("save.adding") : t("save.noAddTo", { name: pendingRename.existing.name })}
        </Button>
      </div>
    </div>
  )
}
