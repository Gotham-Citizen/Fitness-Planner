import "./EffortLogIcon.css"

/* Gear-tooth positions: eight nubs on the wheel, plus the ring itself. */
const TEETH = [0, 45, 90, 135, 180, 225, 270, 315]

/**
 * Effort-log mark: a figure pushing a gear (pictogram of logged effort).
 * Drawn with `currentColor`, so it takes the colour of the button it sits in.
 */
export const EffortLogIcon = () => (
  <svg
    className="effort-log-icon"
    viewBox="0 0 32 32"
    width="16"
    height="16"
    aria-hidden="true"
    focusable="false"
  >
    {/* Figure: head, leaning torso, pushing arm, two legs. */}
    <g
      fill="none"
      stroke="currentColor"
      strokeWidth="2.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M8.4 11.8 6.2 19.2" />
      <path d="M8.4 12.4h4" />
      <path d="M6.2 19.2 4.2 25.6" />
      <path d="M6.2 19.2 9.8 25" />
    </g>
    <circle cx="9" cy="8.8" r="2.3" fill="currentColor" />

    {/* Gear: thick ring, hollow centre, eight teeth. */}
    <circle
      cx="22.6"
      cy="18.8"
      r="5.9"
      fill="none"
      stroke="currentColor"
      strokeWidth="4"
    />
    {TEETH.map((angle: number) => (
      <rect
        key={angle}
        x="21.1"
        y="9.3"
        width="3"
        height="3"
        rx="0.7"
        fill="currentColor"
        transform={`rotate(${angle} 22.6 18.8)`}
      />
    ))}
  </svg>
)
