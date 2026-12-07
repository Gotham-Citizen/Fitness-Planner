// Libraries
import { useTranslation } from "react-i18next"

// Components
import { BottomSheet } from "../BottomSheet/BottomSheet"

// Styles
import "./ScanSourceSheet.css"

export type ScanSourceSheetProps = {
  onCamera?: () => void
  onAlbum?: () => void
  onClose?: () => void
}

/** WeChat-style action sheet for choosing how to supply an invite QR code. */
export const ScanSourceSheet = ({ onCamera, onAlbum, onClose }: ScanSourceSheetProps) => {
  const { t } = useTranslation()

  return (
    <BottomSheet label={t("friends.scanSourceTitle")} onClose={onClose}>
      <h3 className="rir-sheet-title scan-source-title">{t("friends.scanSourceTitle")}</h3>
      <div className="list menu-list scan-source-list">
        <button type="button" className="item menu-item scan-source-item" onClick={onCamera}>
          <svg className="icn scan-source-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <path d="M4 7h3l1.5-2h7L17 7h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1Z" />
            <circle cx="12" cy="13" r="3.4" />
          </svg>
          <span className="grow"><span className="tt">{t("friends.scanCamera")}</span></span>
        </button>
        <button type="button" className="item menu-item scan-source-item" onClick={onAlbum}>
          <svg className="icn scan-source-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <rect x="3" y="4" width="18" height="16" rx="2" />
            <circle cx="8.5" cy="9" r="1.6" />
            <path d="m4 17 5-5 3.5 3.5L16 12l4 4" />
          </svg>
          <span className="grow"><span className="tt">{t("friends.scanAlbum")}</span></span>
        </button>
      </div>
      <div className="list menu-list scan-source-cancel">
        <button type="button" className="item menu-item scan-source-item scan-source-cancel-item" onClick={onClose}>
          <span className="grow"><span className="tt">{t("common.cancel")}</span></span>
        </button>
      </div>
    </BottomSheet>
  )
}
