// Libraries
import { useTranslation } from "react-i18next"

// Components
import { optionButton, optionField } from "../authOptionParts"
import type { SignupForm } from "../useSignupForm"

// Utils
import { equipmentName, PRESET_EQUIPMENT } from "../../../../lib/presets/index"

/** The wizard state this step reads. */
export type EquipmentStepProps = { form: SignupForm }

// Survey step 6: available equipment.
export const EquipmentStep = ({ form }: EquipmentStepProps) => {
  const { t } = useTranslation()
  const { lang } = form

  return optionField(t("auth.equipmentLabel"), (
    <div className="auth-options">
      {PRESET_EQUIPMENT.map((equipmentOption) => optionButton({
        key: equipmentOption.id,
        selected: form.equipment === equipmentOption.id,
        onClick: () => { form.setEquipment(equipmentOption.id); form.clearError() },
        children: (
          <span className="auth-option-inner">
            <span>
              <strong>{equipmentName(equipmentOption.id, lang)}</strong>
              <small>{t(`questionnaire.equipment.${equipmentOption.id}`)}</small>
            </span>
          </span>
        ),
      }))}
    </div>
  ))
}
