// Libraries
import { useTranslation } from "react-i18next"

// Components
import { ExerciseBrowser } from "../../molecules/index"
import { thumbFor } from "./libraryModel"
import type { ExerciseLibraryPanelsProps, PartCard } from "./libraryTypes"

import { localizedCategory, localizedTarget, mediaUrl } from "../../../lib/muscles"
import type { RecentRow } from "../../../lib/recent"
// Utils
import { formatLastTrained } from "../../../lib/recovery"

// Body-part buttons, equipment browser and recently trained / unexplored muscles.
export const ExerciseLibraryPanels = ({
  tab,
  hierarchy,
  lang,
  sortedExercises,
  onSelectEquipment,
  recentTouched,
  recentUnexplored,
  recentLoading,
  onSelectTarget,
  partCards,
  selectedCategory,
  onSelectCategory,
  forgottenPartName,
  bubbleCardRef,
  partGridRef,
}: ExerciseLibraryPanelsProps) => {
  const { t } = useTranslation()

  if (tab === "equipment") {
    return (
      <div role="tabpanel" aria-label={t("library.panelEquipment")} className="equipment-tabpanel">
        <ExerciseBrowser exercises={sortedExercises} onSelectEquipment={onSelectEquipment} />
      </div>
    )
  }

  if (tab === "recent") {
    return (
      <div role="tabpanel" aria-label={t("library.panelRecent")} className="recent-tabpanel">
        <div className="recent-wrap">
          {recentLoading ? (
            <section className="loading">
              <span className="spinner" aria-hidden="true"></span> {t("library.loading")}
            </section>
          ) : recentTouched.length === 0 && recentUnexplored.length === 0 ? (
            <div className="workouts-empty">
              <p>{t("library.noMuscles")}</p>
            </div>
          ) : (
            <div className="recent-list">
              <ul className="muscle-tree">
                {recentTouched.map((r: RecentRow) => {
                  const trainedFirst = r.lastTrainedAt && (!r.lastViewedAt || r.lastTrainedAt >= r.lastViewedAt)
                  return (
                    <li key={`${r.category}|||${r.target}`}>
                      <button
                        type="button"
                        className="muscle-target-row"
                        onClick={() => onSelectTarget(r.category, r.target)}
                      >
                        <span className="muscle-thumb">
                          {mediaUrl(thumbFor(hierarchy, r.category, r.target)) ? (
                            <img src={mediaUrl(thumbFor(hierarchy, r.category, r.target))} alt="" loading="lazy" />
                          ) : (
                            <span aria-hidden="true">💪</span>
                          )}
                        </span>
                        <span className="muscle-label">
                          {localizedTarget(r.target)}
                          <span className="recent-sub">
                            {trainedFirst
                              ? t("library.trainedAgo", { ago: formatLastTrained(r.lastTrainedAt, lang) })
                              : t("library.viewedAgo", { ago: formatLastTrained(r.lastViewedAt, lang) })}
                          </span>
                        </span>
                        <span className={`recent-tag is-${trainedFirst ? "trained" : "viewed"}`}>
                          {trainedFirst ? t("library.trained") : t("library.viewed")}
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
              {recentUnexplored.length > 0 && (
                <>
                  <h3 className="recent-section-title">{t("library.notExplored")}</h3>
                  <ul className="muscle-tree">
                    {recentUnexplored.map((r: RecentRow) => (
                      <li key={`${r.category}|||${r.target}`}>
                        <button
                          type="button"
                          className="muscle-target-row"
                          onClick={() => onSelectTarget(r.category, r.target)}
                        >
                          <span className="muscle-label">{localizedTarget(r.target)}</span>
                          <span className="muscle-count">{localizedCategory(r.category)}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    )
  }

  return (
    <div role="tabpanel" aria-label={t("library.panelParts")} className="parts-tabpanel">
      <ul className="part-grid" ref={partGridRef}>
        {partCards.map((part: PartCard) => (
          <li key={part.name}>
            <button
              type="button"
              ref={part.name === forgottenPartName ? bubbleCardRef : null}
              className={`part-card ${part.name === selectedCategory ? "is-active" : ""}`}
              onClick={() => onSelectCategory(part.name)}
              aria-label={t("library.partPickAria", { name: part.label, n: part.count })}
            >
              <span className="part-card-thumb">
                {part.image ? (
                  <img src={mediaUrl(part.image)} alt="" loading="lazy" />
                ) : (
                  <span aria-hidden="true">💪</span>
                )}
              </span>
              <span className="part-card-name">{part.label}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
