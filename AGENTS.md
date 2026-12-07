# Project instructions

## Design review reference

`.design-rules/` is a local, read-only clone of
[dickwu/apple-design-skill](https://github.com/dickwu/apple-design-skill) (MIT).
Its `references/hig/` pages reproduce Apple's HIG text, so the clone is
gitignored and never shipped with the app.

For UI work, read `.design-rules/SKILL.md` first, then the guideline pages the
change touches:

- `references/hig/sheets.md` — bottom sheets, grabber, dismissal, detents
- `references/hig/collections.md` — scrollable lists vs. horizontal collections
- `references/hig/lists-and-tables.md` — row density and progressive disclosure
- `references/hig/motion.md` — springs, duration, reduced motion
- `references/hig/materials.md` — chrome surfaces vs. content
- `references/hig/accessibility.md` — tap targets, contrast, focus, labels

Translate the rules into this repo's tokens in `src/styles/tokens.css` (loaded
by `src/index.css`); never copy the
guideline files into `src/` or the bundle.

## Conventions

- Plain CSS co-located with each component; spacing, radii and colour come from
  tokens in `src/styles/tokens.css` (no bare `px` spacing values).
- Component layers run one way: atoms → molecules → organisms → templates,
  enforced by ESLint.
- Use the shared atoms (`Button`, `TextInput`, `SearchBar`, …) instead of raw
  `.primary-button` / `.secondary-button` / `.text-input` markup.
- Run `npm run lint` and `npm run build` before finishing UI work.
- After a change, also run `npm run typecheck` — `tsc --noEmit` over the app, the
  Vite config and the `server/` + `shared/` projects — before calling it done.
