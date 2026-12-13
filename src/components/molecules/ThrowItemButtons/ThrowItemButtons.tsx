// React
// Libraries
import { useTranslation } from "react-i18next"

// Utils
import { THROW_ITEMS, THROW_TYPES } from "../../../lib/index"

import type { ThrowType } from "../../../types/throw"

// Styles
import "./ThrowItemButtons.css"

/** What the throw buttons receive. */
export type ThrowItemButtonsProps = {
  onThrow?: (type: ThrowType, count: number, buttonEl: HTMLButtonElement) => void
  disabled?: boolean
  className?: string
}

/** Four throw buttons. A tap sends one item. */
export const ThrowItemButtons = ({ onThrow, disabled = false, className = "" }: ThrowItemButtonsProps) => {
  const { t } = useTranslation()

  return (
    <div className={`throw-item-buttons${className ? ` ${className}` : ""}`}>
      <div className="throw-item-grid">
        {THROW_TYPES.map((type: ThrowType) => (
          <button
            key={type}
            type="button"
            className="throw-item-button"
            aria-label={t(`throw.items.${type}`)}
            disabled={disabled}
            onClick={(event) => onThrow?.(type, 1, event.currentTarget)}
          >
            <span className="throw-item-emoji" aria-hidden="true">{THROW_ITEMS[type].emoji}</span>
            <span className="throw-item-label">{t(`throw.items.${type}`)}</span>
          </button>
        ))}
      </div>
    </div>
  )
}
