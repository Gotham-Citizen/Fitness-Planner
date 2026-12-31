// Libraries
import { useTranslation } from "react-i18next"

// Components
import { SegSelection } from "../../components/index"
import type { PlannerTab } from "../useAppUiState"

import { applyCssStyle } from "../../utils/index"

type PlannerModeTabsProps = {
  activeTab: PlannerTab
  onTabChange: (tab: PlannerTab) => void
}

// Planner mode tabs (openGym-style segmented control). `--n` = segment
// count, `--i` = active index; `.seg-sel` slides under the active button.
// The strip is a single-select button group, not a tablist: the two views are
// separate pages of content, and a tablist would need a tabpanel and
// aria-controls per tab. `data-swipe-group` marks the strip for SwipeSwitch.
export const PlannerModeTabs = ({ activeTab, onTabChange }: PlannerModeTabsProps) => {
  const { t } = useTranslation()
  const activeIndex = activeTab === "exercises" ? 0 : 1

  return (
    <div
      className="seg plan-views planner-mode-tabs"
      role="group"
      data-swipe-group=""
      aria-label={t("planner.tabsAria")}
      ref={(el) => applyCssStyle(el, { "--n": 2, "--i": activeIndex })}
    >
      <SegSelection index={activeIndex} count={2} />
      <button
        type="button"
        aria-pressed={activeTab === "exercises"}
        data-swipe-label=""
        ref={(el) => applyCssStyle(el, { "--d": -activeIndex })}
        className={activeTab === "exercises" ? "on" : ""}
        onClick={() => onTabChange("exercises")}
      >
        <span>{t("planner.tabExercises")}</span>
      </button>
      <button
        type="button"
        aria-pressed={activeTab === "programs"}
        data-swipe-label=""
        ref={(el) => applyCssStyle(el, { "--d": 1 - activeIndex })}
        className={activeTab === "programs" ? "on" : ""}
        onClick={() => onTabChange("programs")}
      >
        <span>{t("planner.tabPrograms")}</span>
      </button>
    </div>
  )
}
