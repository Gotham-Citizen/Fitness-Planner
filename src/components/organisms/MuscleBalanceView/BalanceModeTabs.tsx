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

/** Volume / Ready / Recovering / Fatigue / Strength strip.
 *
 * A single-select button group, not a tablist: the modes swap one map and one
 * list in place, so there is no tabpanel to point `aria-controls` at.
 * `data-swipe-group` marks the strip for SwipeSwitch.
 */
export const BalanceModeTabs = ({ mode, modeIndex, onChange }: BalanceModeTabsProps) => {
  const { t } = useTranslation()

  return (
    <div className="seg" role="group" data-swipe-group="" aria-label={t("balance.mode")} style={{ "--n": MODES.length, "--i": modeIndex }}>
      <SegSelection index={modeIndex} count={MODES.length} />
      {MODES.map((m, i) => (
        <button key={m.id} type="button" aria-pressed={mode === m.id} data-swipe-label="" style={{ "--d": i - modeIndex }} className={mode === m.id ? "on" : ""} onClick={() => onChange(m.id)}>
          <span>{t(m.key)}</span>
        </button>
      ))}
    </div>
  )
}
