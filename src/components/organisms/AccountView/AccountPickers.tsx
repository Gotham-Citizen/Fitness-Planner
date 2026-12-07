// Libraries
import { useTranslation } from "react-i18next"

// Components
import { OptionPickerSheet } from "../../molecules/index"
import { LANGUAGE_OPTIONS } from "./accountOptions"
import type { AccountEditor } from "./accountTypes"

// Utils
import { normalizeTheme } from "../../../utils/themes"

import type { User } from "../../../types/user"

// Bottom pickers for every account preference row.
/** What the preference pickers receive. */
export type AccountPickersProps = {
  user: User | null
  editor: AccountEditor
  onPickTheme?: (theme: string) => void
}

export const AccountPickers = ({ user, editor, onPickTheme }: AccountPickersProps) => {
  const { t } = useTranslation()

  return (
    <>
      {editor.picker === "gender" && (
        <OptionPickerSheet
          title={t("account.gender")}
          options={[
            { value: "male", label: t("auth.male") },
            { value: "female", label: t("auth.female") },
            { value: "other", label: t("auth.other") },
          ]}
          value={user?.gender ?? ""}
          onPick={editor.saveGender}
          onClose={() => editor.setPicker(null)}
        />
      )}
      {editor.picker === "generalUnit" && (
        <OptionPickerSheet
          title={t("account.weightUnit")}
          options={[
            { value: "kg", label: "kg" },
            { value: "lbs", label: "lbs" },
          ]}
          value={editor.currentGeneralUnit}
          onPick={editor.pickGeneralUnit}
          onClose={() => editor.setPicker(null)}
        />
      )}

      {editor.picker === "effort" && (
        <OptionPickerSheet
          title={t("account.effortPerSet")}
          options={[
            { value: "rir", label: "RIR" },
            { value: "rpe", label: "RPE" },
            { value: "off", label: t("common.off") },
          ]}
          value={editor.currentEffort}
          onPick={editor.pickEffort}
          onClose={() => editor.setPicker(null)}
        />
      )}

      {editor.picker === "theme" && (
        <OptionPickerSheet
          title={t("account.theme")}
          options={editor.themePickerOptions}
          value={editor.currentThemeId}
          onPick={(v: string) => onPickTheme?.(normalizeTheme(v))}
          onClose={() => editor.setPicker(null)}
        />
      )}

      {editor.picker === "muscleBubbles" && (
        <OptionPickerSheet
          title={t("account.muscleBubbles")}
          options={[
            { value: 1, label: t("common.on") },
            { value: 0, label: t("common.off") },
          ]}
          value={user?.showMuscleBubbles ?? 1}
          onPick={editor.saveMuscleBubbles}
          onClose={() => editor.setPicker(null)}
        />
      )}

      {editor.picker === "language" && (
        <OptionPickerSheet
          title={t("account.language")}
          options={LANGUAGE_OPTIONS}
          value={editor.currentLanguage}
          onPick={editor.pickLanguage}
          onClose={() => editor.setPicker(null)}
        />
      )}

      {editor.picker === "memeMode" && (
        <OptionPickerSheet
          title={t("account.memeMode")}
          subtitle={t("account.memeModeHint")}
          options={editor.memeModeOptions}
          value={editor.currentMemeMode}
          onPick={editor.saveMemeMode}
          onClose={() => editor.setPicker(null)}
        />
      )}
    </>
  )
}
