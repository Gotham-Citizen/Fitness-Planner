// Private bridge to the shared throw-burst spec. The sender and the receiver
// use the same parameters; only the target size (avatar vs stage) changes.

// Utils
import { clampThrowCount, THROW_ITEMS } from "../../../lib/index.js"
import {
  blobPath,
  buildBurstSpec,
  BURST_MS,
  DRIP_MS,
  FLY_MS,
  MAX_COUNT,
  place,
  POP_MS,
  rnd,
  stepMs,
} from "../../../utils/index.js"

export {
  blobPath,
  buildBurstSpec,
  BURST_MS,
  clampThrowCount,
  DRIP_MS,
  FLY_MS,
  MAX_COUNT,
  place,
  POP_MS,
  rnd,
  stepMs,
  THROW_ITEMS,
}
