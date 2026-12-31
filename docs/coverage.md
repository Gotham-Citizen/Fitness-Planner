# Test coverage

## Current state

- Project-wide floor in `vitest.config.ts`: 100% statements, functions and lines.
- `scripts/branch-coverage-baseline.json` records 321 files, each at 100% branch coverage.
- `scripts/file-coverage-minimums.json` lists files that must stay at 100% on every metric.

## Commands

| Command | What it does |
| --- | --- |
| `npm run test:coverage` | Runs all tests and writes a v8 report to `coverage/`. Fails below the project floors. |
| `npm run coverage:check` | Fails when a file drops below its branch baseline. |
| `npm run coverage:guard` | Fails when a file in `file-coverage-minimums.json` is below its minimum. |

`.github/workflows/ci.yml` runs all three after lint and typecheck.

## Rules

- Raise a baseline entry when its file improves. Never lower one to make a run pass.
- Add tests through public behaviour. Do not add coverage-only escapes or ignore comments.
- If a missed branch cannot be reached, remove the dead branch from the source and test what remains.
- Put tests in the existing `__tests__/` folder for their area: `server/__tests__`, `src/app/__tests__`, `src/components/__tests__`, `src/hooks/__tests__`, `src/lib/__tests__`.
