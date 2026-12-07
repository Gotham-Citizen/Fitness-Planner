// Libraries
import { useTranslation } from "react-i18next"

// Components
import { SegSelection } from "../../components/atoms/index"
import type { PlannerTab } from "../useAppUiState"

type PlannerModeTabsProps = {
  activeTab: PlannerTab
  onTabChange: (tab: PlannerTab) => void
}

// Planner mode tabs (openGym-style segmented control). `--n` = segment
// count, `--i` = active index; `.seg-sel` slides under the active button.
export const PlannerModeTabs = ({ activeTab, onTabChange }: PlannerModeTabsProps) => {
  const { t } = useTranslation()
  const activeIndex = activeTab === "exercises" ? 0 : 1

  return (
    <div
      className="seg plan-views planner-mode-tabs"
      role="tablist"
      aria-label={t("planner.tabsAria")}
      style={{ "--n": 2, "--i": activeIndex }}
    >
      <SegSelection index={activeIndex} count={2} />
      <button
        type="button"
        role="tab"
        aria-selected={activeTab === "exercises"}
        data-swipe-label=""
        style={{ "--d": -activeIndex }}
        className={activeTab === "exercises" ? "on" : ""}
        onClick={() => onTabChange("exercises")}
      >
        <span>{t("planner.tabExercises")}</span>
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={activeTab === "programs"}
        data-swipe-label=""
        style={{ "--d": 1 - activeIndex }}
        className={activeTab === "programs" ? "on" : ""}
        onClick={() => onTabChange("programs")}
      >
        <span>{t("planner.tabPrograms")}</span>
      </button>
    </div>
  )
}
