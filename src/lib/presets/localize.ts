// Shared localization for curated preset content. Preset names/descriptions
// are inline multilingual objects ({ en, zh, es }); this resolves them with
// the same fallback chain everywhere (index, body parts, generated coverage).
import { normalizeLang } from "../../utils/locale"

export type Localized = { [lang: string]: string | undefined }

export const localizedText = (
  value: Localized | null | undefined,
  lang: string | null | undefined,
): string => {
  const l = normalizeLang(lang)
  return value?.[l] || value?.en || value?.zh || ""
}
