// EquipmentImage — photo per equipment type.
//
// Convention: `public/equipment/<slug>.png` where `<slug>` is the
// equipment key lowercased with spaces turned into dashes
// (e.g. "ez barbell" -> "ez-barbell.png"). SLUG_ALIASES covers photos
// whose name deviates from the convention. A missing PNG simply hides
// the image (onError) — no broken-image icons.

import { useMemo, useState } from "react"

import { mediaUrl } from "../../../lib/muscles"

// Filename aliases where the photo's name deviates from the slug convention.
const SLUG_ALIASES: Record<string, string> = {
  "body weight": "bodyweight",
  custom: "custom",
}

const slugify = (equipment?: string) => {
  const key = String(equipment || "").trim().toLowerCase()
  return SLUG_ALIASES[key] ?? key.replace(/\s+/g, "-")
}

type EquipmentImageProps = {
  /** Equipment key (e.g. "ez barbell"); slugified into the photo's filename. */
  equipment?: string
  className?: string
}

export const EquipmentImage = ({ equipment, className }: EquipmentImageProps) => {
  // State — src whose photo failed to load (resets when equipment changes).
  const [failedSrc, setFailedSrc] = useState<string | null>(null)

  // Values — resolved photo path.
  const src = useMemo(
    () => mediaUrl(`equipment/${slugify(equipment)}.png`),
    [equipment],
  )

  if (failedSrc === src) return null

  return (
    <img
      src={src}
      alt=""
      className={className}
      loading="lazy"
      onError={() => setFailedSrc(src)}
    />
  )
}
