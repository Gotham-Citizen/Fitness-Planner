/**
 * The exercise record as the API returns it (PostgreSQL `exercises` table with
 * localized name columns). Only the fields the UI reads are listed; extra
 * columns from the API are allowed.
 */
export interface Exercise {
  id: number | string
  name: string
  name_zh?: string | null
  name_es?: string | null
  /** Localized names as the catalog mapper emits them. */
  nameZh?: string | null
  nameEs?: string | null
  /** Curated pinyin + initials for the Chinese search; null for user rows. */
  namePinyin?: string | null
  nameInitials?: string | null
  body_part?: string | null
  category?: string | null
  target?: string | null
  equipment?: string | null
  difficulty?: number | null
  /** Muscles the movement also works, keyed by the catalog's own names. */
  secondary_muscles?: string[] | null
  gif_url?: string | null
  image?: string | null
  /** Numbered how-to per language, preferred over `instructions` prose. */
  instruction_steps?: Record<string, string[] | undefined> | null
  instructions?: string | Record<string, string> | null
  [key: string]: unknown
}
