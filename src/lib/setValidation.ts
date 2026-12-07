// Shared finish-time set validation (single source: shared/setRules, also
// imported by the server's completeSession).
// Valid set = has reps (> 0); weight is optional (reps-only = bodyweight).
// Invalid = weight present but reps missing (blocks Finish).
// Empty = neither reps nor weight (auto-deleted on Finish).

export { classifySets, hasReps, hasWeight, isEmptySet, isInvalidSet } from "../../shared/setRules"
