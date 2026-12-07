// Components
import type { FieldErrorAria } from "./authSignupConfig"
import { BodyweightStep } from "./steps/BodyweightStep"
import { EquipmentStep } from "./steps/EquipmentStep"
import { FocusStep } from "./steps/FocusStep"
import { GenderStep } from "./steps/GenderStep"
import { GoalStep } from "./steps/GoalStep"
import { MemeStep } from "./steps/MemeStep"
import { ScheduleStep } from "./steps/ScheduleStep"
import type { SignupForm } from "./useSignupForm"

/** The wizard state the survey steps read, plus their error ARIA. */
export type SignupProfileStepsProps = {
  form: SignupForm
  errorAria: FieldErrorAria
}

// Survey steps 2–8: gender, goal + experience, focus areas, weekly schedule,
// equipment, bodyweight and meme preference.
export const SignupProfileSteps = ({ form, errorAria }: SignupProfileStepsProps) => {
  switch (form.step) {
    case 2:
      return <GenderStep form={form} />
    case 3:
      return <GoalStep form={form} />
    case 4:
      return <FocusStep form={form} />
    case 5:
      return <ScheduleStep form={form} />
    case 6:
      return <EquipmentStep form={form} />
    case 7:
      return <BodyweightStep form={form} errorAria={errorAria} />
    default:
      return <MemeStep form={form} />
  }
}
