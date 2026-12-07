import { useEffect, useState } from "react"

import { useTranslation } from "react-i18next"
import type { ChangeEvent } from "react"

import { Button, HoldToDeleteButton, TextInput } from "../../atoms/index"

import { consumeMorph, MORPH_DURATION_MS } from "../../../lib/morph"
import { exerciseName, localizedCategory, localizedEquipment, localizedMuscleGroup, localizedTarget, mediaUrl, movementInstructions } from "../../../lib/muscles"
import { normalizeLang } from "../../../utils/locale"

import type { Exercise } from "../../../types/exercise"

import "./MovementDetail.css"

const DIFFICULTY_TAG: Record<number, string> = {
  1: "movement.difficultyEasy",
  2: "movement.difficultyMedium",
  3: "movement.difficultyHard",
}

/** A movement's detail page, with the rename/delete actions custom rows get. */
export type MovementDetailProps = {
  exercise: Exercise
  onBack: () => void
  onSave: () => void
  saveLabel?: string | null
  /** Only custom movements have these; their ids are `custom-…` strings. */
  onUpdateExercise?: (id: string, fields: { name: string }) => Promise<unknown>
  onDeleteExercise?: (id: string) => Promise<unknown>
  lang?: string | null
}

export const MovementDetail = ({
  exercise,
  onBack,
  onSave,
  saveLabel,
  onUpdateExercise,
  onDeleteExercise,
  lang,
}: MovementDetailProps) => {
  const { t, i18n } = useTranslation()
  const l = lang ? normalizeLang(lang) : normalizeLang(i18n.language)
  const name = exerciseName(exercise, l)
  // Same fallback chain the session's MovementDetailCard uses, so a movement
  // reads identically in the library and mid-workout.
  const { steps, prose } = movementInstructions(exercise, l)
  const secondary = (exercise.secondary_muscles || []).filter((m): m is string => Boolean(m))
  const isCustom = typeof exercise.id === "string" && exercise.id.startsWith("custom-")
  const canManage = isCustom && typeof onUpdateExercise === "function" && typeof onDeleteExercise === "function"

  const [editingName, setEditingName] = useState(false)
  const [nameDraft, setNameDraft] = useState("")
  const [busy, setBusy] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  // The page content staggers in once the card morph has landed. A plain open
  // (no morph, or reduced motion) runs the same stagger on the next frame.
  const [arrived, setArrived] = useState(false)

  useEffect(() => {
    const delay = consumeMorph() ? MORPH_DURATION_MS : 0
    if (!delay) {
      // A timeout rather than rAF: a hidden document has no frames, and the
      // content must not stay held back until the tab is shown again.
      const frame = window.setTimeout(() => setArrived(true), 16)
      return () => window.clearTimeout(frame)
    }
    const timer = window.setTimeout(() => setArrived(true), delay)
    return () => window.clearTimeout(timer)
  }, [])

  const openNameEditor = () => {
    setFormError(null)
    setNameDraft(name)
    setEditingName(true)
  }

  const saveName = async () => {
    const trimmed = nameDraft.trim()
    if (!trimmed || busy || !onUpdateExercise) return
    try {
      setBusy(true)
      setFormError(null)
      await onUpdateExercise(String(exercise.id), { name: trimmed })
      setEditingName(false)
    } catch (err) {
      setFormError((err as { message?: string })?.message || t("movement.failedRename"))
    } finally {
      setBusy(false)
    }
  }

  const handleDelete = async () => {
    if (busy || !onDeleteExercise) return false
    try {
      setBusy(true)
      setFormError(null)
      await onDeleteExercise(String(exercise.id))
      return true
    } catch (err) {
      setFormError((err as { message?: string })?.message || t("movement.failedDelete"))
      return false
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className={`movement-detail${arrived ? " is-arriving" : ""}`}>
      <Button className="back-button" onClick={onBack}>
        {t("common.back")}
      </Button>

      <div className="movement-detail-hero">
        <div className="movement-detail-head">
          {editingName ? (
            <div className="detail-edit-row">
              <TextInput
                autoFocus
                value={nameDraft}
                onChange={(e: ChangeEvent<HTMLInputElement>) => setNameDraft(e.target.value)}
                aria-label={t("movement.nameAria")}
              />
              <Button onClick={saveName} disabled={!nameDraft.trim() || busy}>
                {busy ? t("movement.saving") : t("common.save")}
              </Button>
              <Button variant="ghost" onClick={() => setEditingName(false)} disabled={busy}>
                {t("movement.cancel")}
              </Button>
            </div>
          ) : (
            <h1 className="movement-detail-title">{name}</h1>
          )}
          <p className="movement-detail-cats">
            {localizedCategory(exercise.category)} · {localizedTarget(exercise.target)}
          </p>
          <div className="movement-detail-tags">
            <span className="tag">{localizedEquipment(exercise.equipment)}</span>
            <span className="tag">{t(DIFFICULTY_TAG[exercise.difficulty ?? 2] ?? DIFFICULTY_TAG[2])}</span>
            {isCustom && <span className="tag tag-custom">{t("movement.customTag")}</span>}
            {secondary.length > 0 && <span className="tag">{t("movement.secondary", { list: secondary.map((m: string) => localizedMuscleGroup(m)).join(", ") })}</span>}
          </div>
        </div>
        <div className="movement-detail-gif-wrap">
          {mediaUrl(exercise.gif_url) ? (
            <img
              className="movement-detail-gif"
              src={mediaUrl(exercise.gif_url)}
              alt={name}
              // A native image drag eats the pointer stream, so a back swipe that
              // starts on the gif would drag the picture instead of the page.
              draggable={false}
            />
          ) : (
            <span className="movement-detail-placeholder" aria-hidden="true">💪</span>
          )}
        </div>
      </div>

      <div className="movement-detail-instructions">
        <div className="detail-section-head">
          <h3>{t("movement.howTo")}</h3>
        </div>
        {steps.length > 0 ? (
          <ol className="instruction-steps">
            {steps.map((step: string, i: number) => (
              <li key={i} className="instruction-step">
                <span className="instruction-step-num">{i + 1}</span>
                <p>{step}</p>
              </li>
            ))}
          </ol>
        ) : prose ? (
          <p>{prose}</p>
        ) : (
          <p className="movement-detail-empty">{isCustom ? t("movement.noInstrCustom") : t("movement.noInstr")}</p>
        )}
      </div>

      {formError && <p className="auth-error">{formError}</p>}

      {canManage && (
        <div className="detail-manage">
          {!editingName && (
            <Button variant="ghost" onClick={openNameEditor}>
              {t("movement.rename")}
            </Button>
          )}
          <HoldToDeleteButton
            variant="ghost"
            tone="danger-text"
            onConfirm={handleDelete}
            disabled={busy}
            busy={busy}
            ariaLabel={t("movement.deleteExercise")}
            title={t("movement.deleteExercise")}
          >
            {busy ? t("movement.deleting") : t("movement.deleteExercise")}
          </HoldToDeleteButton>
        </div>
      )}

      <button type="button" className="save-button" onClick={onSave}>
        {saveLabel || t("movement.saveToList")}
      </button>
    </section>
  )
}