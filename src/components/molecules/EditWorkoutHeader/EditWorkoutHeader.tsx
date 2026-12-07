// React
import { useState } from "react"

// Libraries
import { useTranslation } from "react-i18next"

// Styles
import type { RenameOptions, RenameResult } from "../RenameDialog/RenameDialog"
// Components
import { RenameDialog } from "../RenameDialog/RenameDialog"

import type { WorkoutList } from "../../../types/workout"

// Styles
import "./EditWorkoutHeader.css"

/** What the plan editor's header receives. */
export type EditWorkoutHeaderProps = {
  list: WorkoutList
  onBack: () => void
  onRename?: (id: string, name: string, options: RenameOptions) => Promise<RenameResult> | RenameResult
}

export const EditWorkoutHeader = ({ list, onBack, onRename }: EditWorkoutHeaderProps) => {
  const { t } = useTranslation()
  const [renaming, setRenaming] = useState(false)

  return (
    <header className="edit-workout-header">
      <button
        type="button"
        className="edit-workout-back"
        onClick={onBack}
        aria-label={t("common.back")}
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 24 24"
          width="1.2em"
          height="1.2em"
          fill="none"
          aria-hidden="true"
          focusable="false"
        >
          <path
            d="M15 4.5 7.5 12l7.5 7.5"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>

      <div className="edit-workout-title-group">
        <h1 id="edit-workout-title" className="edit-workout-title">
          {list.name}
        </h1>
        {/* 纯图标按钮：只留 SVG */}
        <button
          type="button"
          className="edit-workout-rename-button"
          onClick={() => setRenaming(true)}
          aria-label={t("editWorkout.renameAria")}
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="-1 -1 26 26"
            width="1.15em"
            height="1.15em"
            fill="none"
            aria-hidden="true"
            focusable="false"
          >
            <path
              d="M11 4H5C3.34315 4 2 5.34315 2 7V19C2 20.6569 3.34315 22 5 22H17C18.6569 22 20 20.6569 20 19V13"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            <g transform="translate(15.5, 8.5) rotate(-45) translate(-15.5, -8.5)">
              <path
                d="M7.5 6.3H18.5V10.7H7.5L4.5 8.5L7.5 6.3Z"
                fill="currentColor"
                stroke="currentColor"
                strokeWidth="0.6"
                strokeLinejoin="round"
              />
              <path
                d="M20.2 6.3H22C23.215 6.3 24.2 7.28497 24.2 8.5C24.2 9.71503 23.215 10.7 22 10.7H20.2V6.3Z"
                fill="currentColor"
                stroke="currentColor"
                strokeWidth="0.6"
                strokeLinejoin="round"
              />
            </g>
          </svg>
        </button>
      </div>

      {renaming && (
        <RenameDialog
          currentName={list.name}
          onRename={(name: string, options: RenameOptions) =>
            onRename?.(list.id, name, { ...options, ignoreId: list.id }) ?? null
          }
          onClose={() => setRenaming(false)}
        />
      )}
    </header>
  )
}
