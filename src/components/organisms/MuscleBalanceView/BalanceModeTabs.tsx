// Libraries
import { useTranslation } from "react-i18next"

// Components
import { SegSelection } from "../../atoms/index"
import type { BalanceMode } from "./balanceModel"
import { MODES } from "./balanceModel"

type BalanceModeTabsProps = {
  mode: BalanceMode
  modeIndex: number
  onChange: (mode: BalanceMode) => void
}

/** Volume / Ready / Recovering / Fatigue / Strength strip. */
export const BalanceModeTabs = ({ mode, modeIndex, onChange }: BalanceModeTabsProps) => {
  const { t } = useTranslation()

  return (
    <div className="seg" role="tablist" aria-label={t("balance.mode")} style={{ "--n": MODES.length, "--i": modeIndex }}>
      <SegSelection index={modeIndex} count={MODES.length} />
      {MODES.map((m, i) => (
        <button key={m.id} type="button" role="tab" aria-selected={mode === m.id} data-swipe-label="" style={{ "--d": i - modeIndex }} className={mode === m.id ? "on" : ""} onClick={() => onChange(m.id)}>
          <span>{t(m.key)}</span>
        </button>
      ))}
    </div>
  )
}
