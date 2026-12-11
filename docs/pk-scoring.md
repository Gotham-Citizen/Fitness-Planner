# Friend PK scoring rationale

PK results are computed **only on the server** (`server/pkScoring.ts`) when both
participants have finished their own session. The client never submits a score.

## Why normalization is needed

Raw weight or raw volume cannot be compared across exercises: a hip thrust is a
compound, high-load movement while a bicep curl is an isolation movement with
much lower loads. Comparing them directly would always favour the lifter who
happened to pick the heavier exercise. The app already ships per-exercise,
per-gender benchmark tables in `src/lib/ranks.ts` (`matchTableForExercise`);
the PK formula reuses that same ranking reference so PK scores stay consistent
with the rest of the app.

`other` uses the female table, matching the existing `rankUpForSession`
behaviour. The gender is snapshotted into `pk_participants.gender` when the
match is created, so a later profile edit cannot change a finished score; if
that snapshot is null (a match created before the lifter set a gender), scoring
falls back to the account's current gender.

## Formula

For each logged set:

1. Convert the weight to kilograms (`weightToKg`, respecting `weight_unit`).
2. Estimate a one-repetition maximum with the Epley equation:

   `estimated1RM = kg × (1 + min(reps, 12) / 30)`

   Reps are capped at 12 because the linear Epley estimate becomes unreliable
   for high-rep endurance sets.
3. Read the mid-table (Emerald) benchmark `b = thresholds[4]` and the top
   (Challenger) reference `e = thresholds[8]` from `matchTableForExercise`. The
   performance ratio is `e1RM / b`, clamped to `1.5` so one exceptional set
   cannot dominate the match. The implementation also caps `e1RM` at `e` as a
   hard upper bound; with the current tables the `1.5` ratio clamp is tighter,
   so both limits normally resolve to the same value.
4. Set points:

   `points = 40 × clamp(estimated1RM / b, 0, 1.5) + 2 × clamp(volumeKg / b, 0, 20)`

   where `volumeKg = kg × reps` for that set. The 40/2 weighting rewards
   strength (the primary ranking signal in this app) while still giving
   credit for training volume.

Per lifter:

- `raw = Σ points over all approved exercises`
- `durationMin = max((completedAt - startedAt) / 60000, 10)`
- `timeFactor = clamp(60 / durationMin, 0.8, 1.25)`
- `total = round(raw × timeFactor)`

The duration factor rewards completing comparable work in less time, but its
0.8–1.25 bounds prevent extreme advantage from very short or very long
sessions. The 10-minute floor avoids dividing by a near-zero duration.

## Tie-break order

1. Higher `total` wins.
2. If equal, shorter `durationMs` wins.
3. If still equal, higher normalized total volume
   (`Σ (kg × reps) / benchmark`) wins.
4. Otherwise the result is a draw (`winnerId: null`).

## Visible breakdown

The result screen shows both lifters' totals, duration, volume, time factor,
per-exercise estimated 1RM, per-exercise volume and points, together with a
short explanation of the normalization. This makes it possible to audit every
number in the final score.
