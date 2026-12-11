/**
 * `t()` is used with template-literal keys built at runtime (e.g.
 * ``t(`account.${theme.nameKey}`)``), so the resource keys are intentionally
 * left untyped here. What does matter is that a missing key never returns
 * null: several call sites pass the result straight into attributes.
 */
import "i18next"

declare module "i18next" {
  interface CustomTypeOptions {
    returnNull: false
  }
}
