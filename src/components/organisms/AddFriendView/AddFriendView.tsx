// React
import { useCallback, useState } from "react"

// Libraries
import { useTranslation } from "react-i18next"

// Components
import { Button, Card } from "../../atoms/index"
import {
  AddFriendForm,
  FriendCard,
  InviteCard,
  QrImagePicker,
  QrScanner,
  ScanSourceSheet,
} from "../../molecules/index"

// Styles
import type { FriendContact, SocialProfile } from "../../../types/social"
import type { User } from "../../../types/user"

// Styles
import "./AddFriendView.css"

const ignoreFailure = <A extends unknown[]>(action?: (...args: A) => unknown) =>
  (...args: A) => {
    Promise.resolve(action?.(...args)).catch(() => {})
  }

/** What the add-friend screen receives from the friends page. */
export type AddFriendViewProps = {
  user: User | null
  profile: SocialProfile | null
  busy?: boolean
  searching?: boolean
  onSearch?: (contact: FriendContact) => Promise<SocialProfile | null> | void
  onAdd?: (profile: SocialProfile) => unknown
  onBack: () => void
  onClearProfile?: () => void
}

/**
 * Add-friend screen: two entry buttons (email-or-code search / camera scan),
 * the user's own invite QR below them, and a profile card with the final Add
 * action once someone has been found.
 */
export const AddFriendView = ({
  user,
  profile,
  busy = false,
  searching = false,
  onSearch,
  onAdd,
  onBack,
  onClearProfile,
}: AddFriendViewProps) => {
  const { t } = useTranslation()
  const [mode, setMode] = useState<string | null>(null)
  /** Which scan input the sheet chose: camera or a picked image. */
  const [scanSource, setScanSource] = useState<string | null>(null)
  const [scanSheetOpen, setScanSheetOpen] = useState(false)

  // Kept stable so the scanner's camera effect does not restart on rerenders.
  const handleDetect = useCallback((code: string) => {
    setMode(null)
    setScanSource(null)
    Promise.resolve(onSearch?.({ code })).catch(() => {})
  }, [onSearch])

  const pickMode = (next: string) => {
    setMode((current) => (current === next ? null : next))
    setScanSource(null)
    setScanSheetOpen(false)
    onClearProfile?.()
  }

  const openScanSheet = () => {
    setMode("scan")
    setScanSource(null)
    setScanSheetOpen(true)
    onClearProfile?.()
  }

  const chooseScanSource = (source: string) => {
    setMode("scan")
    setScanSource(source)
    setScanSheetOpen(false)
    onClearProfile?.()
  }

  const closeScanSheet = () => {
    setScanSheetOpen(false)
    setMode(null)
    setScanSource(null)
    onClearProfile?.()
  }

  const closeScan = () => {
    setMode(null)
    setScanSource(null)
    onClearProfile?.()
  }

  return (
    <section className="add-friend-view" aria-label={t("friends.addTitle")}>
      <Button className="balance-back" onClick={onBack}>
        {t("common.back")}
      </Button>

      <Card className="add-friend-panel">
        <h2 className="account-section-title">{t("friends.addTitle")}</h2>
        <div className="add-friend-modes">
          <Button variant="secondary" active={mode === "contact"} onClick={() => pickMode("contact")}>
            {t("friends.emailOrCode")}
          </Button>
          <Button variant="secondary" active={mode === "scan"} onClick={openScanSheet}>
            {t("friends.scan")}
          </Button>
        </div>
        {mode === "contact" ? (
          <AddFriendForm busy={busy} searching={searching} onSubmit={onSearch} />
        ) : null}
        {mode === "scan" && scanSource === "camera" ? (
          <QrScanner onDetect={handleDetect} onClose={closeScan} />
        ) : null}
        {mode === "scan" && scanSource === "album" ? (
          <QrImagePicker onDetect={handleDetect} onCancel={closeScan} />
        ) : null}
        {scanSheetOpen ? (
          <ScanSourceSheet
            onCamera={() => chooseScanSource("camera")}
            onAlbum={() => chooseScanSource("album")}
            onClose={closeScanSheet}
          />
        ) : null}
      </Card>

      {profile ? (
        <FriendCard
          user={profile}
          busy={busy}
          onAdd={ignoreFailure(onAdd)}
          onClear={onClearProfile}
        />
      ) : null}

      <InviteCard code={user?.friendCode || null} />
    </section>
  )
}
