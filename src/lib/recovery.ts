// Muscle recovery, training fatigue and retained strength. Each model lives in
// its own module; this file is the entry point the views import, so call sites
// keep importing from "lib/recovery".

export { fatigueOf } from "./fatigue"
export { computeRecovery } from "./recoveryCompute"
export {
  BODYWEIGHT_REF_KG,
  FATIGUE_HALF_LIFE_MS,
  FATIGUE_LEVELS,
  FATIGUE_MIN_SESSIONS,
  FATIGUE_REF_VOLUME,
  FATIGUE_SCAN_MS,
  FATIGUE_STATES,
  fatigueStateFor,
  fatigueStateOf,
  formatLastTrained,
  halfLifeDecay,
  RECOVERY_HOURS,
  STRENGTH_FLOOR,
  STRENGTH_FULL_MS,
  STRENGTH_HALF_LIFE_MS,
  STRENGTH_LEVELS,
} from "./recoveryMetrics"
export { strengthMetaOf, strengthOf } from "./strength"
