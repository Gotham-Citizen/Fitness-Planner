// Tile header icons (24x24). sets/weight/progressed are stroke-based paths
// vendored from openGym's frontend/src/components/Icon.jsx (AGPL-3.0, by
// DuarteSantos8); workouts is a filled rotated dumbbell authored in
// 500x500 space (scaled 24/500).
const TILE_ICONS = {
  sets: (
    <>
      <circle cx="12" cy="5.2" r="2" />
      <path d="M12 8.4v5.6M12 14 9.2 20.5M12 14l2.8 6.5M8 10.6h8M5.4 9.1v3M18.6 9.1v3" />
    </>
  ),
  workouts: (
    <g
      fill="currentColor"
      stroke="none"
      transform="scale(0.048) rotate(-45 250 250)"
    >
      {/* Center bar / handle */}
      <rect x="163.0" y="235" width="174.0" height="30" rx="15" ry="15" />
      {/* Inner plates */}
      <rect x="163.0" y="160" width="36" height="180" rx="18" ry="18" />
      <rect x="301.0" y="160" width="36" height="180" rx="18" ry="18" />
      {/* Outer plates */}
      <rect x="118.0" y="185" width="40" height="130" rx="18" ry="18" />
      <rect x="342.0" y="185" width="40" height="130" rx="18" ry="18" />
      {/* End caps */}
      <rect x="93.0" y="225" width="20" height="50" rx="10" ry="10" />
      <rect x="387.0" y="225" width="20" height="50" rx="10" ry="10" />
    </g>
  ),
  weight: (
    <>
      <rect x="3.4" y="4.4" width="17.2" height="16.2" rx="3.4" />
      <path d="M8.3 9.2a3.9 3.9 0 0 1 7.4 0" />
      <path d="M12 9.2v2.5M8.9 16.2h6.2" />
    </>
  ),
  progressed: (
    <path d="M3.6 20.2V4.4M3.6 20.2h16.8M6.4 16.4l3.9-4.8 3.1 2.7 5.2-6.6" />
  ),
}

/** The four journal tile glyphs. */
export type TileIconName = keyof typeof TILE_ICONS

export const TileIcon = ({ name }: { name: TileIconName }) => {
  return (
    <svg
      className="icn"
      data-icon={name}
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {TILE_ICONS[name]}
    </svg>
  )
}
