export const SIZES = { sm: [28, 12, 12], md: [36, 13, 16], lg: [44, 14, 20] }

/* Fixed integration rate: stiff springs stay stable at any frame rate. */
export const STEP_HZ = 240

export const ARROW_KEYS = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"]

/** The three axes each chip springs along: translation, width scale, height scale. */
export type Axis = "x" | "sx" | "sy"

/** One chip's spring, per axis: current value, velocity, target and constants. */
export type SpringState = {
  x: number
  sx: number
  sy: number
  v_x: number
  v_sx: number
  v_sy: number
  target_x: number
  target_sx: number
  target_sy: number
  k_x: number
  k_sx: number
  k_sy: number
  m_x: number
  m_sx: number
  m_sy: number
  c_x: number
  c_sx: number
  c_sy: number
  start_x: number
  start_sx: number
  start_sy: number
}

export const restState = (): SpringState => ({
  x: 0, sx: 1, sy: 1,
  v_x: 0, v_sx: 0, v_sy: 0,
  target_x: 0, target_sx: 1, target_sy: 1,
  k_x: 0, k_sx: 0, k_sy: 0,
  m_x: 1, m_sx: 1, m_sy: 1,
  c_x: 0, c_sx: 0, c_sy: 0,
  start_x: 0, start_sx: 0, start_sy: 0,
})

/** A chip value: a plain primitive, or an object carrying its own label. */
export type JellyOptionValue = string | number

export type JellyOption =
  | JellyOptionValue
  | {
    value: JellyOptionValue
    label?: string
    icon?: string | null
    disabled?: boolean
  }

/** A normalized chip, as the spring engine addresses it. */
export type JellyChipItem = {
  value: JellyOptionValue
  label: string
  icon: string | null
  disabled: boolean
  index: number
}

export const toItem = (option: JellyOption, index: number): JellyChipItem => (
  option !== null && typeof option === "object"
    ? {
       
      value: option.value,
      label: option.label ?? String(option.value),
      icon: option.icon ?? null,
      disabled: Boolean(option.disabled),
      index,
    }
    : {
      value: option,
      label: String(option),
      icon: null,
      disabled: false,
      index,
    }
)

/* One axis of a damped spring, `a = (-k·(x − target) − c·v) / mass`.
   Returns true while it is still moving. */
const START_KEY = { x: "start_x", sx: "start_sx", sy: "start_sy" } as const
const TARGET_KEY = { x: "target_x", sx: "target_sx", sy: "target_sy" } as const
const K_KEY = { x: "k_x", sx: "k_sx", sy: "k_sy" } as const
const C_KEY = { x: "c_x", sx: "c_sx", sy: "c_sy" } as const
const M_KEY = { x: "m_x", sx: "m_sx", sy: "m_sy" } as const
const V_KEY = { x: "v_x", sx: "v_sx", sy: "v_sy" } as const

export const advance = (st: SpringState, axis: Axis, dt: number, now: number) => {
  const vKey = V_KEY[axis]
  if (now < st[START_KEY[axis]]) return false
  const target = st[TARGET_KEY[axis]]
  const k = st[K_KEY[axis]]
  const c = st[C_KEY[axis]]
  const m = st[M_KEY[axis]]
  const steps = Math.max(1, Math.ceil(dt * STEP_HZ))
  const h = dt / steps
  for (let s = 0; s < steps; s += 1) {
    const a = (-k * (st[axis] - target) - c * st[vKey]) / m
    st[vKey] += a * h
    st[axis] += st[vKey] * h
  }
  if (Math.abs(st[axis] - target) < 0.0015 && Math.abs(st[vKey]) < 0.02) {
    st[axis] = target
    st[vKey] = 0
    return false
  }
  return true
}
