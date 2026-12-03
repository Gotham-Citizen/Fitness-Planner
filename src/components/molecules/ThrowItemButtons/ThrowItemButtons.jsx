// Libraries
import { useTranslation } from "react-i18next"

// Utils
import { THROW_ITEMS, THROW_TYPES } from "../../../lib/index.js"

// Styles
import "./ThrowItemButtons.css"

/** Four immediate-throw buttons: one tap sends exactly one item. */
export const ThrowItemButtons = ({ onThrow, disabled = false, className = "" }) => {
  const { t } = useTranslation()

  return (
    <div className={`throw-item-buttons${className ? ` ${className}` : ""}`}>
      {THROW_TYPES.map((type) => (
        <button
          key={type}
          type="button"
          className="throw-item-button"
          aria-label={t(`throw.items.${type}`)}
          disabled={disabled}
          onClick={(event) => onThrow?.(type, event.currentTarget)}
        >
          <span className="throw-item-emoji" aria-hidden="true">{THROW_ITEMS[type].emoji}</span>
          <span className="throw-item-label">{t(`throw.items.${type}`)}</span>
        </button>
      ))}
    </div>
  )
}
