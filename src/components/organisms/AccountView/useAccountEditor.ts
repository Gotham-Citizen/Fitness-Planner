// React
import { useState } from "react"

// Libraries
import { useTranslation } from "react-i18next"

import { normalizeLanguageCode } from "./accountOptions"
import { useAccountDeletion } from "./useAccountDeletion"
import { useAccountLabels } from "./useAccountLabels"

// Utils
import { convertWeightValue } from "../../../lib/bodyweight"
import { normalizeMemeMode } from "../../../lib/memes"
import { persistLanguage } from "../../../utils/i18n"
import { isValidEmail } from "../../../utils/validation"

import type { User } from "../../../types/user"

/** Which preference sheet is open; null when none is. */
export type PickerKey =
  | "generalUnit"
  | "gender"
  | "effort"
  | "theme"
  | "language"
  | "muscleBubbles"
  | "memeMode"

/** The error shape the app's API helpers reject with. */
type HandledError = { status?: number; message?: string }

/** What the account editor needs from the page. */
export type UseAccountEditorArgs = {
  user: User
  theme: string
  onUpdateProfile: (patch: Record<string, unknown>) => Promise<unknown>
  /** Receives the goal in the profile's (newly picked) unit. */
  onSetTargetWeight?: (weight: number) => unknown
  onDeleteAccount?: () => unknown
}

// Editor state and profile writes for the account page.
export const useAccountEditor = ({
  user,
  theme,
  onUpdateProfile,
  onSetTargetWeight,
  onDeleteAccount,
}: UseAccountEditorArgs) => {
  const { t, i18n } = useTranslation()
  const [editing, setEditing] = useState<string | null>(null)
  const [emailDraft, setEmailDraft] = useState(user?.email ?? "")
  const [bwDraft, setBwDraft] = useState(user?.bodyweight != null ? String(user.bodyweight) : "")
  const [bwUnitDraft, setBwUnitDraft] = useState(user?.bodyweightUnit || "kg")
  const [savingField, setSavingField] = useState<string | null>(null)
  const [fieldError, setFieldError] = useState<string | null>(null)
  const [effortError, setEffortError] = useState<string | null>(null)
  const [genderError, setGenderError] = useState<string | null>(null)
  const [generalUnitError, setGeneralUnitError] = useState<string | null>(null)
  const [languageError, setLanguageError] = useState<string | null>(null)
  const [muscleBubbleError, setMuscleBubbleError] = useState<string | null>(null)
  const [memeModeError, setMemeModeError] = useState<string | null>(null)
  const [picker, setPicker] = useState<PickerKey | null>(null)

  const labels = useAccountLabels({ user, theme })
  const deletion = useAccountDeletion({ user, onDeleteAccount })
  const { currentGeneralUnit, currentEffort, currentMemeMode, currentLanguage } = labels

  const startEdit = (field: string) => {
    setFieldError(null)
    if (field === "email") setEmailDraft(user.email ?? "")
    if (field === "bodyweight") {
      setBwDraft(user.bodyweight != null ? String(user.bodyweight) : "")
      setBwUnitDraft(user.bodyweightUnit || "kg")
    }
    setEditing(field)
  }

  const cancelEdit = () => {
    setEditing(null)
    setFieldError(null)
    setEffortError(null)
    setGeneralUnitError(null)
    setLanguageError(null)
    setMemeModeError(null)
    setSavingField(null)
  }

  const saveEmail = async () => {
    const cleaned = String(emailDraft || "").trim()
    if (!isValidEmail(cleaned)) {
      setFieldError(t("account.validEmailError"))
      return
    }
    if (cleaned.toLowerCase() === String(user.email || "").toLowerCase()) {
      setEditing(null)
      setFieldError(null)
      return
    }
    try {
      setSavingField("email")
      setFieldError(null)
      await onUpdateProfile({ email: cleaned })
      setEditing(null)
    } catch (err) {
      const e = err as HandledError
      setFieldError(e.status === 409 ? t("account.emailTaken") : (e.message || t("account.failedEmail")))
      // 让 SaveCancelRow 把保存按钮切成“失败了，点我重试”。
      throw err
    } finally {
      setSavingField(null)
    }
  }

  const saveGender = async (nextGender: string | null) => {
    const next = nextGender || null
    if ((next ?? "") === (user.gender ?? "")) {
      setPicker(null)
      setGenderError(null)
      return
    }
    try {
      setSavingField("gender")
      setGenderError(null)
      await onUpdateProfile({ gender: next })
      setPicker(null)
    } catch (err) {
      setGenderError((err as HandledError).message || t("account.failedGender"))
    } finally {
      setSavingField(null)
    }
  }

  const handleBodyweightUnitChange = (nextUnit: string) => {
    const unit = nextUnit === "lbs" ? "lbs" : "kg"
    if (unit === bwUnitDraft) return
    setBwDraft((prev) => convertWeightValue(prev, bwUnitDraft, unit))
    setBwUnitDraft(unit)
    setFieldError(null)
  }

  // targetWeight is stored in the profile's bodyweight unit (BodyweightCard
  // relies on that convention), so switching units must convert the goal too.
  const syncGoalUnit = async () => {
    const previousUnit = user.bodyweightUnit || "kg"
    if (bwUnitDraft === previousUnit || user.targetWeight == null || typeof onSetTargetWeight !== "function") return
    const converted = Number(convertWeightValue(String(user.targetWeight), previousUnit, bwUnitDraft))
    if (Number.isFinite(converted)) await onSetTargetWeight(converted)
  }

  const saveBodyweight = async () => {
    const trimmed = String(bwDraft || "").trim()
    if (trimmed === "") {
      try {
        setSavingField("bodyweight")
        setFieldError(null)
        await onUpdateProfile({ bodyweight: null, bodyweightUnit: bwUnitDraft })
        await syncGoalUnit()
        setEditing(null)
      } catch (err) {
        setFieldError((err as HandledError).message || t("account.failedBodyweight"))
        throw err
      } finally {
        setSavingField(null)
      }
      return
    }
    const n = Number(trimmed)
    if (!Number.isFinite(n) || n <= 0 || n >= 1500) {
      setFieldError(t("account.bodyweightError"))
      return
    }
    try {
      setSavingField("bodyweight")
      setFieldError(null)
      await onUpdateProfile({ bodyweight: n, bodyweightUnit: bwUnitDraft })
      await syncGoalUnit()
      setEditing(null)
    } catch (err) {
      setFieldError((err as HandledError).message || t("account.failedBodyweight"))
    } finally {
      setSavingField(null)
    }
  }

  const saveMuscleBubbles = async (next: number) => {
    if (next === (user?.showMuscleBubbles ?? 1) || savingField) return
    try {
      setSavingField("muscleBubbles")
      setMuscleBubbleError(null)
      await onUpdateProfile({ showMuscleBubbles: next })
      setPicker(null)
    } catch (err) {
      setMuscleBubbleError((err as HandledError).message || t("account.failedMuscleBubbles"))
    } finally {
      setSavingField(null)
    }
  }

  const saveMemeMode = async (picked: string) => {
    const next = normalizeMemeMode(picked)
    if (next === currentMemeMode || savingField !== null) return
    try {
      setSavingField("memeMode")
      setMemeModeError(null)
      await onUpdateProfile({ memeMode: next })
      setPicker(null)
    } catch (err) {
      setMemeModeError((err as HandledError).message || t("account.failedMemeMode"))
    } finally {
      setSavingField(null)
    }
  }

  const pickGeneralUnit = async (next: string) => {
    const normalized = next === "lbs" ? "lbs" : "kg"
    if (normalized === currentGeneralUnit || savingField !== null) return
    try {
      setSavingField("generalUnit")
      setGeneralUnitError(null)
      await onUpdateProfile({ unit: normalized })
    } catch (err) {
      setGeneralUnitError((err as HandledError).message || t("account.failedWeightUnit"))
    } finally {
      setSavingField(null)
    }
  }

  const pickEffort = async (picked: string) => {
    const next = picked === "rpe" ? "rpe" : picked === "off" ? "off" : "rir"
    if (next === currentEffort || savingField !== null) return
    try {
      setSavingField("effort")
      setEffortError(null)
      setFieldError(null)
      await onUpdateProfile({ effortScale: next })
    } catch (err) {
      setEffortError((err as HandledError).message || t("account.failedEffort"))
    } finally {
      setSavingField(null)
    }
  }

  const pickLanguage = async (picked: string) => {
    const next = normalizeLanguageCode(picked)
    if (next === currentLanguage || savingField !== null) return
    try {
      setSavingField("language")
      setLanguageError(null)
      setFieldError(null)
      await i18n.changeLanguage(next)
      persistLanguage(next)
      await onUpdateProfile({ language: next })
    } catch (err) {
      await i18n.changeLanguage(currentLanguage)
      persistLanguage(currentLanguage)
      setLanguageError((err as HandledError).message || t("account.failedLanguage"))
    } finally {
      setSavingField(null)
    }
  }

  // Opening a sheet clears that row's previous error.
  const openPicker = (key: PickerKey) => {
    if (key === "gender") setGenderError(null)
    if (key === "muscleBubbles") setMuscleBubbleError(null)
    if (key === "memeMode") setMemeModeError(null)
    setPicker(key)
  }

  return {
    t,
    i18n,
    editing,
    emailDraft,
    setEmailDraft,
    bwDraft,
    setBwDraft,
    bwUnitDraft,
    savingField,
    fieldError,
    setFieldError,
    effortError,
    genderError,
    generalUnitError,
    languageError,
    muscleBubbleError,
    memeModeError,
    picker,
    setPicker,
    openPicker,
    ...labels,
    startEdit,
    cancelEdit,
    saveEmail,
    saveGender,
    handleBodyweightUnitChange,
    saveBodyweight,
    saveMuscleBubbles,
    saveMemeMode,
    pickGeneralUnit,
    pickEffort,
    pickLanguage,
    ...deletion,
    rowDisabled: editing !== null || savingField !== null,
  }
}
