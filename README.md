[English](README.md) | [中文](README.zh.md)

# Fitness Planner

A full-stack workout planner built around a 1,325-exercise library. Browse movements by body part → target muscle, watch animated demos, build named workout lists, log live sessions with a rest timer, and track recovery, bodyweight, and strength-balance analytics. English, Chinese, and Spanish UI.
[![Demo](media/demo.gif)](https://fitness-planner.fit/)

## ▶️ Live Demo

<a href="https://fitness-planner.fit/">
  <img src="media/demo.png" alt="Fitness Planner Screenshot" width="600">
</a>

Try it at [fitness-planner.fit](https://fitness-planner.fit/). The frontend Worker serves the app there, and a live [Cloudflare Worker](https://fitness-planner.fit/api/health) handles `/api/*` on the same domain, backed by Neon PostgreSQL through Cloudflare Hyperdrive. Browse the exercise library as a guest, or create an account to build workout lists, log sessions, and track your progress.

## Getting Started

### Prerequisites

- Node.js (v24+)
- A [Neon](https://neon.com/) account with a PostgreSQL database (the free tier is enough)
- Optional: a Cloudflare account — only needed to deploy your own Worker

### Setup

Install dependencies and create `.env`:

```bash
npm install
cp .env.example .env
```

Then link a Neon project with the Neon CLI. Create `.env` first so `neon deploy` writes into `.env` instead of `.env.local`:

```bash
npm i -g neon@latest      # or use `npx neon@latest` instead of `neon`
neon login                # finish the browser sign-in
neon init -y --org-id <org-id> --project-id <project-id> --branch production --services postgres
neon deploy
```

`neon init` creates `neon.ts`, links the project in `.neon`, and installs the Neon agent skills. `neon deploy` applies `neon.ts` and pulls the branch's env vars into `.env`: `DATABASE_URL` (pooled) and `DATABASE_URL_UNPOOLED` (direct). Set `CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE` in `.env` to the same direct URL as `DATABASE_URL_UNPOOLED` (or to a local PostgreSQL URL); the Neon CLI does not fill that variable.

Without the Neon CLI, paste the connection strings from the Neon Console: turn **Connection pooling** on for `DATABASE_URL` and off for `DATABASE_URL_UNPOOLED`.

Then load the data and start the app:

```bash
npm run fetch:data        # download the dataset + exercise media into public/ and server/data/
npm run db:gen           # generate server/sql/generated/seed.sql from the dataset
npm run db:schema        # create the PostgreSQL schema on Neon (destructive reset)
npm run db:data          # load the seed data
npm run db:test:gen      # regenerate server/sql/generated/test-data.sql (dates relative to today)
npm run db:test          # load the test data (six-month journey, 4 recent sessions)
npm run dev              # Next.js via vinext (frontend, :5173) + wrangler dev --local (API, :8787)
```

Opens at `http://localhost:5173`.

The API keeps running on Cloudflare Workers, with Durable Objects for realtime and Neon PostgreSQL as the database. The Worker reaches Neon through the `HYPERDRIVE` binding in `server/wrangler.jsonc`; every request opens one short-lived `pg` client on `env.HYPERDRIVE.connectionString` and Hyperdrive pools the real connections. The `db:*` scripts use the direct `DATABASE_URL_UNPOOLED` first, then fall back to `DATABASE_URL`; the Node `pg` pool uses pooled `DATABASE_URL` first, then falls back to `DATABASE_URL_UNPOOLED`. For local dev, the `HYPERDRIVE` binding reads `CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE` from `.env` or your shell — set it to a local PostgreSQL URL or the direct Neon URL before `npm run dev`:

```bash
export CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE='postgresql://user:password@ep-xxx.neon.tech/fitness?sslmode=require'
```

You can also put that value in `.env`. Without that variable, `wrangler dev` starts but the first database query fails.

The frontend is a separate Cloudflare Worker: Next.js (App Router) on Cloudflare's recommended [vinext](https://vinext.dev) adapter (`app/`, `proxy.ts`, `cloudflare.config.ts`). It mounts the existing React app on the client and calls the API Worker at the absolute URL in `NEXT_PUBLIC_API_BASE`. In local dev the Vite proxy keeps `/api` same-origin.

> `server/data/` and `server/sql/generated/` are gitignored by design — a fresh clone regenerates them with `npm run fetch:data`, `npm run db:gen`, and `npm run db:test:gen`. Curated localized exercise names live in tracked JSON under `server/curated/`. Auth also needs a `JWT_SECRET`; for local development put it in `server/.dev.vars` (gitignored), e.g. `JWT_SECRET=any-long-random-string`. Environment values for the scripts go in `.env` (gitignored).

Database and local-dev env vars (see `.env.example` for the full template):

| Variable | Meaning |
| --- | --- |
| `DATABASE_URL` | Pooled Neon connection string (hostname contains `-pooler`), e.g. `postgresql://user:pass@ep-xxx-pooler.us-east-2.aws.neon.tech/neondb?sslmode=require`. Used for normal app query traffic by the Node `pg` pool. Neon CLI fills it automatically; `db:*` scripts fall back to it. |
| `DATABASE_URL_UNPOOLED` | Direct Neon connection string (no `-pooler`), e.g. `postgresql://user:pass@ep-xxx.us-east-2.aws.neon.tech/neondb?sslmode=require`. Used first by the `db:*` scripts; use this URL when creating the production Hyperdrive config. Neon CLI fills it automatically. |
| `CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE` | Local-dev connection string for the Worker's `HYPERDRIVE` binding in `wrangler dev --local` (local PostgreSQL URL or direct Neon URL such as `DATABASE_URL_UNPOOLED`). Neon CLI does not fill it; set it in `.env` or the shell. |
| `NEXT_PUBLIC_API_BASE` | Absolute URL of the deployed API Worker, inlined into the browser bundle at build time, e.g. `https://fitness-planner.fit`; local dev ignores it and uses the Vite `/api` proxy (set `API_TARGET` to proxy elsewhere) |
| `CORS_ORIGIN` | Exact Worker-side origin(s) allowed to call the API, comma-separated — never `*` |
| `PUBLIC_API_ORIGIN` | Trusted Worker URL used for uploaded-media links and as the default GIF-cover host |
| `GIF_COVER_HOSTS` | Extra comma-separated hosts `/api/gif-cover` may fetch |
| `SESSION_SAME_SITE` / `COOKIE_SECURE` | Cookie policy — `Lax` for same-site, `None` for cross-site (adds `Secure; Partitioned` for CHIPS); `COOKIE_SECURE=off` only for plain-http local dev |
| `API_TARGET` | Vite dev-proxy target for `/api` — defaults to the local wrangler dev server (`http://localhost:8787`) |
| `RESEND_API_KEY` | Worker secret for the monthly report email (Resend). Never a `NEXT_PUBLIC_*` variable. |
| `REPORT_FROM_EMAIL` | Verified Resend sender address for monthly reports, e.g. `Fitness Planner <reports@yourdomain.com>`. |
| `MONTHLY_REPORTS` | Set to `off` to disable the 1st-of-month report cron without removing it. |

### Deploy the API Worker

```bash
npx wrangler login
#    create a Hyperdrive config with the direct (unpooled) Neon URL and paste
#    the returned id into server/wrangler.jsonc (replace the existing id).
#    Hyperdrive pools connections for the Worker, so use DATABASE_URL_UNPOOLED here.
npx wrangler hyperdrive create fitness-db --connection-string="postgresql://user:password@ep-xxx.neon.tech/neondb?sslmode=require"

#    with DATABASE_URL_UNPOOLED and DATABASE_URL in .env (from neon deploy):
npm run db:schema
npm run db:data

npx wrangler secret put JWT_SECRET --config server/wrangler.jsonc
# Monthly reports (1st of each month, 01:00 UTC) — both are Worker secrets:
npx wrangler secret put RESEND_API_KEY --config server/wrangler.jsonc
npx wrangler secret put REPORT_FROM_EMAIL --config server/wrangler.jsonc
npm run deploy:api                 # deploys the API Worker (server/wrangler.jsonc)
```

`predeploy:api` stops the deploy while the `HYPERDRIVE` id in `server/wrangler.jsonc` is still the placeholder, so nothing is uploaded before a real config is set.

The monthly-report cron runs on the 1st at 01:00 UTC and emails every registered user the previous month's workout stats (sessions, days trained, sets, reps, volume, estimated calories, bodyweight change, streak) in their UI language. Deliveries are recorded in `monthly_report_log`, so a retried cron never sends the same month twice. Without the two secrets above the cron simply skips.

The API Worker serves the API, the Durable Object realtime room and the crons (`nodejs_compat`). Run either half separately:

```bash
npm run dev:web   # Next.js via vinext only — /api is proxied (to the local Worker, or API_TARGET if set)
npm run dev:api   # wrangler dev --local only (port 8787)
```

### Deploy the frontend Worker (Next.js)

The frontend is its own Worker (`fitness-planner-web`), built and deployed with Cloudflare's recommended Next.js adapter, [vinext](https://vinext.dev). `cloudflare.config.ts` is the deployment config; `vite.config.ts` holds the vinext + Cloudflare Vite plugins.

1. Deploy the API Worker first (above) and note its URL, e.g. `https://fitness-planner.fit`.
2. Set that URL in `NEXT_PUBLIC_API_BASE` (in `.env`, or in the shell for one build). vinext inlines it into the browser bundle at build time.
3. Make sure the API Worker's `CORS_ORIGIN` in `server/wrangler.jsonc` lists the frontend origins exactly, e.g. `https://fitness-planner-web.<your-subdomain>.workers.dev` and `https://fitness-planner.fit`. The API Worker routes `fitness-planner.fit/api/*`, so in production the frontend and API share one site and `SESSION_SAME_SITE=Lax` works; use `SESSION_SAME_SITE=None` only when the frontend runs on a different site (such as a workers.dev or GitHub Pages origin). The deployed origins for `myenglishnameisbennie` are already in the list.
4. Authenticate Cloudflare: run `npx cf auth login`, or set `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`.
5. Deploy: `npm run deploy:web` (= `vinext-cloudflare deploy`). `predeploy:web` first checks Cloudflare auth and `NEXT_PUBLIC_API_BASE`; then vinext validates `cloudflare.config.ts`, builds the Worker and deploys it. `npm run deploy` runs `deploy:api` then `deploy:web`.

Check the production build locally with `npm run build && npm run preview`. `.cloudflare/` (Build Output) and `dist/` are generated and gitignored; commit `vite.config.ts`, `cloudflare.config.ts`, `proxy.ts` and `app/`.

The custom domain `fitness-planner.fit` is attached to the frontend Worker with `domains: ["fitness-planner.fit"]` in `cloudflare.config.ts`, and the API Worker owns `fitness-planner.fit/api/*` through the `routes` entry in `server/wrangler.jsonc`. `/api` requests on that domain go straight to the API Worker instead of the frontend Worker. The domain's DNS record must be in the same Cloudflare account, and `https://fitness-planner.fit` must stay in the API Worker's `CORS_ORIGIN`. The [deploy workflow](.github/workflows/deploy-frontend.yml) runs the same deploy on pushes to `main` and on manual dispatch. It reads these repository settings (Settings → Secrets and variables → Actions):

| Kind | Name | Value |
| --- | --- | --- |
| Secret | `CLOUDFLARE_API_TOKEN` | Cloudflare API token from the "Edit Cloudflare Workers" template |
| Secret | `CLOUDFLARE_ACCOUNT_ID` | Cloudflare account ID |
| Variable | `NEXT_PUBLIC_API_BASE` | Public URL of the API Worker, e.g. `https://fitness-planner.fit` |

If any of the three is missing, the workflow logs a warning and skips the deploy instead of failing with empty values. The repository variable `NEXT_PUBLIC_API_BASE` is set to `https://fitness-planner.fit`.

The page security headers live in `proxy.ts`: a per-request nonce CSP in production (vinext copies the nonce onto its inline scripts) plus the other headers. Static files get their headers from `public/_headers`.

### Build for Production

```bash
npm run build      # builds the frontend Worker into .cloudflare/ (plus dist/ server output)
npm run preview    # serves the built frontend Worker locally
```

## Features

- **1,325-exercise library** — browse body part → target muscle → movements, with looping GIF demos, thumbnails, equipment, target/primary/secondary muscles, and step-by-step instructions
- **Search that speaks 中文** — matches English, Chinese, or pinyin (`wo tui` finds 腿部 movements); the search box is IME-safe so pinyin composition never trips it
- **Preset workouts** — 147 plans: 41 curated, evidence-based routines (ACSM position-stand loading/sets/rest/frequency) plus 106 generated coverage plans for under-served goal/equipment/focus combinations, grouped by goal (strength, muscle build, slim down, endurance), equipment (gym / dumbbells / bodyweight / bands), and focus body part; browsable in the planner's **Programs** tab with goal/equipment/muscle filters and search
- **Goals questionnaire** — asked once right after signup (skippable) and refillable from Account → Goals & plan; answers (goal, experience, training days, equipment, focus areas, session length) drive the Programs-tab recommendations and can auto-generate a weekly workout plan — one workout list per training day, with prescribed sets/reps shown while you train
- **Weekly plan scheduling** — two modes in Account → Schedule: **Fixed** (pick a specific list for each weekday) or **Rotation** (ordered list of workouts + rest days that cycles automatically); the active day's list is surfaced on Home and in the session starter
- **Equipment browser** — 23 photo cards (one PNG per equipment type in `public/equipment/`, "Other" pinned last) that drill down into that equipment's movements; sort by count, A→Z, or difficulty
- **Custom exercises** — create, edit, and delete your own movements (name, category, target muscle, equipment); they merge into the library and are scoped to your account; drag-and-drop or pick a custom GIF file (base64-encoded, capped at 1.4 MB raw to stay under the row size limit) or paste a GIF URL — the picker has an animated dashed drop zone and live preview; instructions can be written in English, Chinese, or Spanish
- **Accounts** — email + password signup/login with cookie-based JWT sessions; profile with display name, gender, bodyweight + bodyweight unit (kg/lb), general weight unit for exercise/set weights (kg/lb), effort scale, timer alert settings, and UI language
- **Workout lists** — named lists with add/remove exercises, per-exercise rest-timer settings, rename, and delete; duplicate names are caught case-insensitively; drag-to-reorder exercises in the list editor
- **Live sessions** — start a workout from any list; log sets with reps, weight, kg/lb, and effort; edit or delete sets; **Finish** blocks sets that have weight but no reps
- **RIR / RPE effort tracking** — rate sets as RIR (0–4, 0 = failure) or RPE (6–10, 10 = failure); averages, hard-set classification, and weekly effort stats require a minimum of rated sets; per-set scale is stored so legacy rows render correctly
- **Rest timer** — per-exercise rest settings with sound (beep / chime / bell), vibrate, and flash alerts, all configurable in Account → Timer Alerts
- **Session summary** — per-exercise set stats and rank progression after finishing (Iron → Challenger, calibrated on StrengthLevel entire-community 1RM averages), plus comparison against your previous sessions
- **Comparison pictures** — one image per volume or calorie-burn rung (`<slug>.<ext>` in `public/comparisons/`, any of `.png`/`.jpg`/`.jpeg`/`.webp`/`.gif`); the summary shows the picture for the highest rung reached, or text only if missing
- **Volume comparison fun** — total session volume (Σ reps × kg) mapped to whimsical objects (a toilet → 2× a school bus) shown in the summary and journal
- **Per-list history** — revisit any past session's summary; delete single sessions or clear a list's history
- **Training journal** — day-by-day session log with list filters, personal records (card + full page), plus bodyweight weigh-ins, a trend chart, and a target-weight goal
- **Streak tracking** — a journal streak card and a full page after finishing show consecutive training weeks, total workout days, weekly check-ins and the next milestone
- **Muscle balance** — trained-vs-untrained muscle map, and **structural balance**: your estimated 1RMs (Epley-style formulas) against bodyweight-relative strength standards, gender-aware
- **Recovery tracking** — per-target-muscle recovery, training-fatigue and retained-strength state computed from your recent sessions, shown on the Workouts page
- **Recent muscles** — recently viewed/trained targets resurface in the library's Recent tab, with "not explored yet" markers
- **Bodyweight tracking** — weigh-ins with trend chart, target weight goal, and unit toggle (kg/lbs); the latest weigh-in mirrors to your profile
- **Friends** — look someone up by email or friend code, send and answer requests, remove friends, and add a training partner in person with an invite link or a QR code (`qrcode` to generate, `jsqr` to scan from the camera or a picked image); pending requests and new invitations land live on the header badge
- **PK duels** — challenge a friend, propose and counter-propose the exercises, ready up, train, then compare; scores are computed **server-side** from your logged sets against rank benchmarks, so a client cannot report a result it did not earn ([`docs/pk-scoring.md`](docs/pk-scoring.md))
- **Points shop** — earn points from training (20 for the first session of the day, 5 per personal record, 1 for opening the shop) and spend them on throwable items (egg 2, tomato 3, cabbage 5, rose 5); every change is an append-only row in `point_events`
- **Throwing** — one tap sends one redeemed item at an accepted friend; the projectile flies across the app, bursts on impact, and waits in their inbox until they open it — buttons lock after 20 taps in a row and unlock when the last flight lands, a rejected throw gives its count back, and only the card being redeemed goes busy (the server and `throws.count` also cap each throw at 20; the receiver plays at most 20 items per show, with any remainder queued for the next round)
- **Meme mode** — optional cat/dog reaction pages after workouts and rank-ups, chosen at signup or in Account → Preferences; with it off, missed days show a text-only reminder
- **Realtime updates** — a Durable Object room plus short-lived websocket tickets push friend requests, PK invitations and progress, throws and balance changes to both sides without polling
- **Trilingual, themed, responsive** — English / 中文 / Español UI (browser detection, overridable per account), with curated Spanish names for the exercise catalog and localized preset workouts; six themes (Azure, Ember, Forest, Violet, Rose, Sakura Fields) and a mobile tab-bar layout
- **Zero tracking, locally bundled media** — no third-party trackers or external media CDN for the seed library; every GIF, thumbnail, and equipment photo is bundled locally (custom exercises may optionally reference a pasted GIF URL, decoded to a cover via `/api/gif-cover`)

## How It Works

1. The exercise library loads a slim catalog from the API (`/api/exercises`) — 1,325 movements from the [hasaneyldrm/exercises-dataset](https://github.com/hasaneyldrm/exercises-dataset) with GIFs and thumbnails bundled locally in `public/`; full details load on demand from `/api/exercises/:id`.
2. Guests browse freely (the endpoint uses optional auth); signing in unlocks custom exercises, workout lists, and logging.
3. A live session is created from a list (`POST /api/workoutlists/:id/sessions`); every set is persisted individually as you log it, so the session survives reloads and can be edited mid-workout.
4. Finishing (`PUT /api/sessions/:id/complete`) validates sets, stores the summary, and feeds the journal, history, recovery, balance, and rank features — all computed client-side from your session history.
5. One Express app (`server/app.ts`) runs both as a Cloudflare Worker (via `server/worker.ts`, `cloudflare:node` + `nodejs_compat`) and locally (via `wrangler dev --local`) — a single code path for both. Database queries run on Neon PostgreSQL through Hyperdrive, using a request-scoped `pg` client in `server/pg.ts` behind a small `prepare().bind()` query adapter; realtime rooms stay in the `PK_REALTIME` Durable Object.

### API reference

| Method | Route | Description |
| --- | --- | --- |
| GET | `/api/health` | Liveness check |
| GET | `/api/auth/csrf` | Issue the CSRF cookie/token (call before login or any write) |
| POST | `/api/auth/signup` | Create account `{ email, password, name, gender..., language..., memeMode..., questionnaire... }` — language is `en`/`zh`/`es`, memeMode is `off`/`cat`/`dog`/`both`; questionnaire answers can be saved during signup |
| POST | `/api/auth/login` | Log in `{ email, password }`; session is set as an HttpOnly cookie |
| POST | `/api/auth/logout` | Revoke the session server-side and clear cookies |
| GET | `/api/auth/me` | Current user (includes `questionnaire` answers) |
| PUT | `/api/auth/questionnaire` | Save goal questionnaire answers `{ answers: { goal, experience, scheduleMode, daysPerWeek, workoutDays, restDays, equipment, focus..., sessionMinutes... } }` |
| PUT | `/api/auth/profile` | Update `{ email..., name..., gender..., bodyweight..., bodyweightUnit..., unit..., effortScale..., timerSound..., timerPlaySound..., timerVibrate..., timerFlash..., showMuscleBubbles..., memeMode..., theme..., language..., schedule..., plan... }` |
| DELETE | `/api/auth/me` | Delete account |
| GET | `/api/exercises` | Slim exercise list (guests get the seed library; authed users also get their custom ones) — load full detail via `/api/exercises/:id` |
| POST | `/api/exercises` | Create a custom exercise `{ name, category, target, equipment..., gifUrl..., instructions..., instructionSteps..., instructionsLang... }` |
| GET | `/api/exercises/:id` | Single exercise detail |
| PUT | `/api/exercises/:id` | Update a custom exercise `{ name..., instructions..., instructionSteps..., instructionsLang... }` |
| DELETE | `/api/exercises/:id` | Delete a custom exercise (its uploaded GIF is removed too) |
| POST | `/api/media` | Upload a custom-exercise GIF (raw `image/gif` body, max 1.4 MB) → `{ id, url }` |
| GET | `/api/media/:id` | Serve a custom exercise GIF |
| GET | `/api/gif-cover...url=…` | Decode a pasted GIF URL into a cached PNG cover |
| GET | `/api/workoutlists` | All workout lists, with their exercises |
| POST | `/api/workoutlists` | Create a list `{ name, exerciseId... }` or a preset/plan list `{ name, exercises: [{ exerciseId, prescribedSets..., prescribedReps..., restSecs... }] }` |
| PUT | `/api/workoutlists/:id` | Rename a list `{ name }` |
| DELETE | `/api/workoutlists/:id` | Delete a list (sessions survive in the journal) |
| POST | `/api/workoutlists/:id/exercises` | Add an exercise `{ exerciseId, prescribedSets..., prescribedReps..., restSecs... }` |
| DELETE | `/api/workoutlists/:id/exercises/:exerciseId` | Remove an exercise from a list |
| PUT | `/api/workoutlists/:id/exercises/:exerciseId` | Update per-exercise settings `{ restSecs..., restEnabled..., rirEnabled..., prescribedSets..., prescribedReps... }` |
| PUT | `/api/workoutlists/:id/exercises/reorder` | Persist the full exercise `order` after drag-to-reorder |
| POST | `/api/workoutlists/:id/sessions` | Start a session |
| GET | `/api/workoutlists/:id/sessions` | Session history for one list |
| DELETE | `/api/workoutlists/:id/sessions` | Clear a list's history |
| GET | `/api/sessions` | All of your sessions (live + deleted lists) |
| GET | `/api/sessions/:sessionId` | One session with its sets |
| DELETE | `/api/sessions/:sessionId` | Delete a session |
| PUT | `/api/sessions/:sessionId/complete` | Validate and finish a session |
| PUT | `/api/sessions/:sessionId/bodyweight` | Log bodyweight from a session |
| POST | `/api/sessions/:sessionId/sets` | Log a set `{ exerciseId, setNumber, reps, weight, weightUnit, rir, effortScale }` |
| PUT | `/api/sessions/:sessionId/sets/:setId` | Edit a set |
| DELETE | `/api/sessions/:sessionId/sets/:setId` | Delete a set |
| GET | `/api/bodyweight` | Weigh-in history |
| POST | `/api/bodyweight` | Log a weigh-in `{ weight, unit, loggedAt }` |
| DELETE | `/api/bodyweight/:id` | Delete a weigh-in |
| PUT | `/api/bodyweight/goal` | Set a target weight |
| GET | `/api/friends` | Accepted friends plus pending incoming/outgoing requests |
| GET | `/api/friends/lookup...email=…` / `...code=…` | Profile card for an email or QR friend code before sending a request |
| POST | `/api/friends/requests` | Send a friend request `{ email }` or `{ code }` |
| POST | `/api/friends/requests/:id/accept` | Accept an incoming request |
| DELETE | `/api/friends/requests/:id` | Decline a request, or cancel one you sent |
| DELETE | `/api/friends/:id` | Remove a friend |
| POST | `/api/pk/matches` | Challenge a friend `{ friendId }` |
| GET | `/api/pk/matches` | Your matches, active and finished |
| GET | `/api/pk/matches/:id` | One match with participants, proposals and scores |
| DELETE | `/api/pk/matches/:id` | Drop a finished match from both sides' history |
| POST | `/api/pk/matches/:id/respond` | Accept or decline the challenge `{ accept }` |
| POST | `/api/pk/matches/:id/cancel` | Cancel a match you started |
| POST | `/api/pk/matches/:id/exercises` | Propose an exercise `{ exerciseId }` |
| POST | `/api/pk/matches/:id/exercises/:proposalId/respond` | Approve or reject a proposal `{ approve }` |
| POST | `/api/pk/matches/:id/ready` | Mark yourself ready; the match starts when both are |
| POST | `/api/pk/matches/:id/finish` | Submit your finished session `{ sessionId }` — the server scores it |
| POST | `/api/throws` | Throw `{ toUserId, type, count, source..., matchId... }` at a friend, spending inventory (`count` 1–20; the UI sends 1 per tap) |
| GET | `/api/throws/inbox` | Throws waiting to be opened |
| POST | `/api/throws/:id/played` | Mark a throw as opened |
| GET | `/api/points` | Balance, throw inventory and shop costs |
| POST | `/api/points/redeem` | Spend points on an item `{ type }` |
| GET | `/api/realtime/ticket...room=…` | Short-lived ticket for the `/api/realtime` websocket upgrade |

## Tech Stack

### Frontend

- **React 19** — UI components and hooks
- **Next.js on vinext** — the frontend Worker: App Router (`app/`) mounts the React app on the client, `proxy.ts` sets security headers; Vite + `@cloudflare/vite-plugin` provide dev server, `/api` proxy and the Worker build
- **TypeScript** — the client and the server's API are `.ts`/`.tsx` under `strict` (including `noImplicitAny`), checked by `npm run typecheck` in CI; app, Vite config and `server/`+`shared/` each have their own tsconfig, and every module under `src/`, `shared/` and `server/` is TypeScript
- **i18next + react-i18next** — full i18n (`en`/`zh`/`es`) with browser detection and per-account language; translations live in `src/utils/locales/{en,zh,es}/` (namespaced files merged by `translation.ts`)
- **pinyin-pro** — pinyin romanization so Chinese search also matches typed pinyin
- **qrcode + jsqr** — friend invite QR codes, and scanning them from the camera or a picked image
- **Atomic component architecture** — `src/components/` is layered atoms → molecules → organisms → templates, each with a barrel `index.ts`
- **Plain CSS** — co-located component stylesheets plus global tokens/themes in `src/styles/` (loaded through the `src/index.css` cascade)
- **ESLint flat config** — import sorting, React hooks, refresh, and simple-import-sort rules
- **Vitest** — component, hook and unit tests in jsdom with Testing Library (`vitest.config.ts`, `src/test/setup.ts`), v8 coverage (`npm run test:coverage`)

### Backend / Infrastructure

- **Express 5** — API routes, mounted on Cloudflare Workers (`nodejs_compat`) via `server/worker.ts`
- **Neon PostgreSQL** (through **Cloudflare Hyperdrive**, driver `pg`) — exercises, custom exercises, users, workout lists, sessions, sets, weigh-ins, friendships, PK matches, throws and the points ledger (`server/sql/schema.sql`, PostgreSQL DDL; adapter in `server/pg.ts`)
- **jose** — JWT signing/verification (HS256) with the secret held server-side
- **Web Crypto PBKDF2** — password hashing (100k iterations, SHA-256, per-user salt)
- **imagescript** — decodes pasted GIF URLs into cached PNG covers (`/api/gif-cover`)
- **Cloudflare Durable Objects** — one `RealtimeRoom` class (binding `PK_REALTIME`, migration tag `v1-pk-realtime`) fans PK, throw and friend events out to per-user and per-match rooms; browsers upgrade a short-lived `/api/realtime/ticket` against it
- **Resend** — monthly report email sent from the Worker; the cron skips cleanly without `RESEND_API_KEY` / `REPORT_FROM_EMAIL`
- **Cron triggers** — `0 3 * * 1` weekly demo reset and `0 1 1 * *` monthly report, branched on `controller.cron`
- **Wrangler** — Workers CLI for local dev (Miniflare + local Hyperdrive connection string) and deployment (`^4.170.0`)
- **GitHub Actions** — CI (`.github/workflows/ci.yml`: lint, typecheck, `npm run test:coverage`, `npm run coverage:check`, `npm run coverage:guard`, build on every push/PR), plus the frontend Worker deploy workflow (`.github/workflows/deploy-frontend.yml`)

## Project Structure

```
├── app/                             # Next.js App Router entry (layout, page, client mount)
├── proxy.ts                         # Page security headers + production nonce CSP
├── cloudflare.config.ts             # Frontend Worker config (vinext fetch handler, assets)
├── vite.config.ts                   # vinext + Cloudflare Vite plugins (/api dev proxy)
├── eslint.config.js                 # ESLint flat config
├── vitest.config.ts                 # Vitest config (jsdom, Testing Library setup, v8 coverage)
├── .env.example                     # Template for the optional .env values
├── docs/
│   ├── coverage.md                  # Coverage commands, floors and rules
│   └── pk-scoring.md                # How PK sets are scored (server-side)
├── .github/workflows/
│   ├── ci.yml                       # GitHub Actions: lint, typecheck, test, build
│   └── deploy-frontend.yml          # GitHub Actions: build + deploy the frontend Worker
├── public/                          # Static media served as-is
│   ├── images/                      # 1,325 exercise thumbnails
│   ├── videos/                      # 1,325 exercise GIF demos
│   ├── equipment/                   # Equipment card photos (<slug>.png, 23 cards)
│   ├── comparisons/                 # Volume/calorie comparison pictures (<slug>.<ext>, 28 rungs)
│   ├── fonts/                       # Self-hosted variable WOFF2 fonts (Plus Jakarta Sans, Sora)
│   ├── frame-guard.js               # Frame-denial fallback when response headers cannot be set
│   ├── _headers                     # Response headers for static files
│   ├── icons.svg                    # Inline SVG sprite for UI icons
│   ├── icons/                       # Extra standalone UI SVG icons
│   ├── memes/                       # Cat/dog reaction media for meme mode
│   └── favicon.svg
├── media/                           # README demo assets (demo.gif / demo.png / demo.mp4)
├── scripts/
│   ├── download-assets.mjs          # Fetch dataset + media into public/ and server/data/
│   ├── generate-seed.mjs            # Emit server/sql/generated/seed.sql (adds pinyin, zh + es names, difficulty)
│   ├── generate-test-data.mjs       # Emit server/sql/generated/test-data.sql (generated, gitignored)
│   ├── create-permanent-test-data.mjs # Turn that fixture into a permanent QA account (perm-* ids, no DELETEs)
│   ├── db-run.mjs                   # Apply a SQL file to Neon using the direct URL
│   ├── free-dev-ports.mjs           # Free dev ports before starting the servers
│   ├── dev-api.mjs                  # Legacy standalone Node dev API server (not used by npm scripts; dev:api uses wrangler dev)
│   ├── cf-workers-loader.mjs        # Node loader resolving cloudflare:node / cloudflare:workers for dev-api.mjs
│   ├── cf-workers-stub.mjs          # Minimal stubs used by the cf-workers loader
│   ├── check-api-deploy.mjs         # Predeploy guard: require a real Hyperdrive id
│   ├── check-web-deploy.mjs         # Predeploy guard: require Cloudflare auth + NEXT_PUBLIC_API_BASE
│   ├── check-branch-coverage.mjs    # coverage:check — per-file branch baseline guard
│   ├── check-file-coverage.mjs      # coverage:guard — per-file minimum coverage guard
│   ├── branch-coverage-baseline.json # Per-file branch-coverage baseline read by coverage:check
│   ├── file-coverage-minimums.json  # Files that must stay at 100% on every coverage metric
│   └── smoke-realtime.mjs           # Local websocket / realtime smoke check
├── shared/                          # Modules imported by BOTH client and server
│   ├── normalize.ts                 # Effort-scale / language / unit normalization
│   ├── equipment.ts                 # Equipment slugs/cards shared by client and server
│   ├── setRules.ts                  # Set validity rules (weight-but-no-reps etc.)
│   ├── calories.ts                  # Calorie estimate shared by summary and journal
│   └── types.ts                     # Types shared across the client/server boundary
├── server/
│   ├── __tests__/                   # Server unit tests
│   ├── app.ts                       # Express app: CORS, auth, all API routes
│   ├── worker.ts                    # Cloudflare Workers entry point
│   ├── db.ts                        # Repository: users, exercises, lists, sessions, weigh-ins, friends, PK, throws, points
│   ├── pg.ts                        # prepare().bind() query adapter over pg (Neon via Hyperdrive, request-scoped client)
│   ├── realtime.ts                  # RealtimeRoom Durable Object + websocket ticket upgrade
│   ├── pkScoring.ts                 # Server-side PK scoring against rank benchmarks
│   ├── email.ts                     # Resend client for the monthly report
│   ├── reporting.ts                 # Monthly report aggregation + monthly_report_log dedupe
│   ├── auth.ts                      # PBKDF2 hashing + JWT create/verify (jose)
│   ├── authMiddleware.ts            # requireAuth / optionalAuth guards
│   ├── cookies.ts                   # Cookie parsing/serialization + CSRF cookie policy
│   ├── ssrf.ts                      # GIF-cover fetch allowlist + redirect revalidation
│   ├── validate.ts                  # Email / gender / number validation
│   ├── curated/                     # Tracked curated localized names (exercise-names-es.json)
│   ├── sql/
│   │   ├── schema.sql               # PostgreSQL schema for Neon (destructive reset — fresh databases only)
│   │   └── generated/               # Generated seed.sql + test-data.sql + permanent-test-data.sql (gitignored)
│   ├── wrangler.jsonc               # Worker config (assets, Durable Object, Hyperdrive binding, nodejs_compat)
│   ├── .dev.vars                    # Local secrets (gitignored) — JWT_SECRET
│   └── data/                        # Generated dataset + Chinese names (gitignored)
└── src/
    ├── index.css                    # Global stylesheet: imports the styles/ cascade in order
    ├── styles/                      # base, tokens, themes, typography, gestures, overlays, utilities (wheel-sheet.css)
    ├── app/                         # Thin page shells — one folder per view
    │   ├── App.tsx                  # Composition root: shell layout + loading gate
    │   ├── LoadingScreen.tsx        # Loading gate shown while the app boots
    │   ├── AppView/                 # View key → renderer map (appViewProps + viewRenderers)
    │   ├── __tests__/               # App-level integration and unit tests (flows, routing, pages, filters)
    │   ├── AppOverlays.tsx          # Overlays (dialogs, toasts, throw effects) split out of App
    │   ├── appViews.ts              # View metadata: depths, per-view flags and tab mapping
    │   ├── useAppRuntime.ts         # State/data orchestration (auth, catalog, lists, sessions, social)
    │   ├── useAppFlows.ts           # Session/social flows, leave guard and PK
    │   ├── useAppRouting.ts         # View stack, swipe tabs and page transitions
    │   ├── useAppNavigation.ts      # View navigation helpers
    │   ├── HomePage/                # Today card (schedule) + search entry + inactivity nudge
    │   ├── PlannerPage/             # Exercises browser + Programs tab (hierarchy / search / equipment);
    │   │                            #   PlannerMain / PlannerToolbar / PlannerModeTabs + plannerFilters
    │   ├── WorkoutsPage/            # Workout lists + recovery panel
    │   ├── SessionPage/             # Live workout logging
    │   ├── SummaryPage/             # Post-session summary (ranks, previous bests, volume comparison)
    │   ├── HistoryPage/             # Per-list session history
    │   ├── WorkoutHistoryPage/      # All-sessions history view
    │   ├── JournalPage/             # Day-by-day journal + bodyweight card
    │   ├── PersonalRecordsPage/     # Full personal-records page
    │   ├── StreakPage/              # Streak detail (post-workout or from the journal)
    │   ├── BalancePage/             # Muscle balance + structural balance
    │   ├── PlanSchedulePage/        # Weekly plan schedule editor
    │   ├── AccountPage/             # Profile settings (questionnaire, schedule, timer alerts)
    │   ├── AuthPage/                # Login / signup (with onboarding questionnaire)
    │   ├── TimerAlertsPage/         # Rest-timer alert settings
    │   ├── FriendsPage/             # Friends, requests, PK invitations, throw inbox
    │   ├── AddFriendPage/           # Email / friend-code / QR add-a-friend flow
    │   ├── PkPage/                  # PK match: proposals, ready-up, live progress
    │   ├── PkHistoryPage/           # Active and past PK matches
    │   ├── PkResultPage/            # Match result breakdown (server-scored)
    │   └── PointsShopPage/          # Points balance, shop and throw inventory
    ├── components/
    │   ├── __tests__/               # Component integration and unit tests
    │   ├── atoms/                   # Single-purpose UI (Button, TextInput, LineChart,
    │   │                            #   EquipmentImage, MemeMedia, SegmentedToggle, SegSelection, PagePush, Toast, …)
    │   ├── molecules/               # Atom combos (SearchBar, RestTimer, ExerciseBrowser,
    │   │                            #   CustomExerciseForm, MuscleBodyMap, WeighInsModal, QrScanner,
    │   │                            #   FriendRow, ThrowItemButtons, …)
    │   ├── organisms/               # Full views (ExerciseLibrary, MovementDetail,
    │   │                            #   WorkoutSessionView, StructuralBalance, RecoveryPanel,
    │   │                            #   FriendsView, PkMatchView, PointsShopView, ThrowHitOverlay,
    │   │                            #   ProgramsView, StreakView, MemeView, AllExercisesView,
    │   │                            #   AccountView + Account*Card/AccountPickers/useAccountEditor,
    │   │                            #   AuthView + SignupSteps/useSignupForm/authSignupConfig, …)
    │   └── templates/               # Page shells (AppShell, AuthTemplate, PlannerTemplate, …)
    ├── hooks/                       # Reusable hooks (drawer, drag reorder, scroll memory, friends,
    │                                #   PK, realtime rooms, throws, in-view count-up, …)
    │   └── __tests__/               # Hook unit tests
    ├── lib/                         # Domain logic (pure modules, unit-testable)
    │   ├── __tests__/               # Domain logic unit tests
    │   ├── index.ts                 # Barrel: one import surface for client services and domain helpers
    │   ├── api/                     # API client split by resource (client/auth/exercises/workouts/social)
    │   ├── muscles.ts               # Hierarchy builders, search (en/zh/pinyin), media URLs
    │   ├── search.ts                # Typo-tolerant matching for Latin-script exercise search
    │   ├── exerciseIds.ts           # Preset exercise-name → catalog id mapping
    │   ├── planGenerator.ts         # Questionnaire answers -> weekly plan (one list per day)
    │   ├── presets/                 # Preset workouts: curated + generated coverage plans:
    │   │                            #   goals.ts, bodyParts.ts, localize.ts, coverage.ts,
    │   │                            #   strength.ts, build.ts, slim.ts, endurance.ts, focus.ts,
    │   │                            #   index.ts (resolution, grouping, localization, payloads)
    │   ├── equipmentGroups.ts       # Canonical equipment grouping (23 cards, "Other" bucket)
    │   ├── throwItems.ts            # Throw catalogue + per-throw limits (same rules as the server)
    │   ├── memes.ts                 # Meme-mode catalog and reaction builders
    │   ├── listFly.ts               # Add-to-list fly animation helpers
    │   ├── morph.ts                 # Shared-element morph helpers for page transitions
    │   ├── effort.ts                # RIR/RPE conversion + effort statistics
    │   ├── ranks.ts                 # Iron→Challenger rank tables (StrengthLevel-calibrated)
    │   ├── onerm.ts                 # Estimated 1RM formulas (Epley, Brzycki, etc.)
    │   ├── personalRecords.ts       # PR detection + history
    │   ├── structuralBalance.ts     # Strength standards vs bodyweight (gender-aware)
    │   ├── structuralBalanceTemplates.ts # Workout templates for structural balance
    │   ├── recovery.ts              # Entry point for recovery, fatigue and retained strength
    │   ├── recoveryCompute.ts       # Shared session → per-muscle tonnage/stimulus helpers
    │   ├── recoveryMetrics.ts       # Decay constants, shade bands and human labels
    │   ├── fatigue.ts               # Per-muscle training fatigue (36h half-life model)
    │   ├── strength.ts              # Retained per-muscle strength + trained-ness
    │   ├── bodyweight.ts            # Bodyweight conversion + profile helpers
    │   ├── bodyweightChart.ts       # Weigh-in trend chart data
    │   ├── summary.ts               # Session summary aggregation + volume comparison
    │   ├── calories.ts              # Workout calorie estimate + food comparison ladder
    │   ├── journal.ts               # Journal day keys + session grouping
    │   ├── timerAlert.ts            # Timer sounds (beep/chime/bell), vibrate, flash
    │   ├── schedule.ts              # Weekly plan schedule (fixed/rotation) normalization
    │   ├── dates.ts                 # Date helpers (week boundaries, formatting)
    │   ├── timeWindow.ts            # Recent-window helpers (recovery / stats)
    │   ├── muscleMap.ts             # Shared muscle → body-part map
    │   ├── body-paths.ts            # Body-path regions (front/back) behind the muscle body map
    │   ├── units.ts                 # kg/lbs conversion
    │   ├── storage.ts               # localStorage helpers (theme, language, recent)
    │   ├── recent.ts                # Recently viewed/trained muscle tracking
    │   ├── streakFacts.ts           # Fun facts tied to total workout days
    │   └── setValidation.ts         # Client-side set rules (mirrors server)
    ├── types/                       # Shared domain types
    │   ├── user.ts                  # Signed-in profile shape
    │   ├── social.ts                # Friend/lookup profile shapes
    │   ├── points.ts                # Points balance + shop types
    │   ├── throw.ts                 # Thrown-item types
    │   ├── workout.ts               # Session, WorkoutList, weigh-in and summary types
    │   ├── exercise.ts              # Exercise catalogue entry used across views
    │   ├── pk.ts                    # PK match, proposal and scoring types
    │   ├── i18next.d.ts             # Typed translation keys for react-i18next
    │   ├── css-vars.d.ts            # Typed CSS custom properties (--swipe-p, …)
    │   └── qrcode.d.ts              # Types for the `qrcode` package
    ├── test/setup.ts                # Vitest setup (jest-dom matchers) and jsdom shims
    └── utils/
        ├── __tests__/               # Utility unit tests
        ├── i18n.ts                  # i18next setup (en/zh/es) + language persistence
        ├── locale.ts                # App language → Intl locale mapping
        ├── themes.ts                # Theme tokens
        ├── spring.ts                # Spring/lerp helpers for the motion layer
        ├── motion.ts                # Motion helpers shared by swipe and page transitions
        ├── math.ts                  # Small numeric helpers (clamp, lerp, rounding)
        ├── cssStyle.ts              # Typed CSS custom-property style objects
        ├── swipeMotion.ts           # Swipe-surface painting + wheel-gesture helpers
        ├── friendInvite.ts          # Invite link + friend-code payload helpers
        ├── throwBurst.ts            # Impact burst for thrown items
        ├── throwFlight.ts           # Projectile flight path for thrown items
        ├── format.ts                # Number/date formatting
        ├── validation.ts            # Client-side form validation
        └── locales/
            ├── en/                  # core, account, social, training, progress, library + translation.ts merge
            ├── zh/                  # same namespace files, including the muscle/equipment dictionary
            └── es/
```

### Architecture conventions

**Routes (`src/app/`)** — thin one-view compositions of templates and organisms. `App.tsx` is the composition root; state/data orchestration lives in `useAppRuntime`, session/social/routing flows in `useAppFlows` and `useAppRouting`, overlays in `AppOverlays.tsx`, and the view → renderer map in `AppView/`; routes do not fetch route-specific data or define new UI primitives. No raw `.primary-button` / `.ghost-button` / `.nav-button` / `.text-input` markup outside the shared atoms (enforced by ESLint). All tests live in `__tests__/` folders, separated from the modules they test: `src/app/__tests__/`, `src/components/__tests__/`, `src/hooks/__tests__/`, `src/lib/__tests__/`, `src/lib/api/__tests__/`, `src/utils/__tests__/` and `server/__tests__/`. Run all tests with `npm test`. Each folder above maps to a view:

- `HomePage` — welcome + search entry and schedule surfacing.
- `PlannerPage` — search / target / category / A–Z browser + library sidebar, plus the Programs preset tab.
- `WorkoutsPage` — workout lists + recovery sidebar.
- `SessionPage` — active session logger (+ legacy library rail).
- `SummaryPage` — `summary` and `history-summary` modes.
- `HistoryPage` — per-workout session history (+ legacy library rail).
- `WorkoutHistoryPage` — all-sessions history view.
- `JournalPage` — journal calendar + bodyweight/effort cards.
- `PersonalRecordsPage` — full personal-records page.
- `StreakPage` — streak weeks/days detail, after a workout or from the journal.
- `BalancePage` — `balance` and `structural-balance` modes.
- `PlanSchedulePage` — weekly plan schedule editor.
- `AccountPage` — account settings (questionnaire, schedule, timer alerts).
- `TimerAlertsPage` — timer alert settings.
- `AuthPage` — login / signup gate (with onboarding questionnaire).
- `FriendsPage` / `AddFriendPage` — friends, requests, PK invitations, throw inbox and add-a-friend flow.
- `PkPage` / `PkHistoryPage` / `PkResultPage` — match proposals and progress, history, server-scored result.
- `PointsShopPage` — points balance, shop and throw inventory.

**Templates (`src/components/templates/`)** — page shells / layout scaffolds with slots via props and children; they must not fetch route-specific data. Each layer exposes a barrel `index.ts`.

- `AppShell` — root shell: header, body, tab bar, overlays, error toast; owns `geometric.css`.
- `PlannerTemplate` — banner + main + library sidebar.
- `WorkoutsTemplate` — banner + main + recovery sidebar.
- `JournalTemplate` — banner + journal + stat cards, no sidebar.
- `AuthTemplate` — banner + single centered column.

Dependency direction is one-way: templates → organisms → molecules → atoms. Lower layers never import from higher ones.

### Spacing & layout tokens

All spatial, typographic and layering tokens live in `src/styles/tokens.css` (loaded through `src/index.css`); components consume them via co-located stylesheets and never write bare `px` spacing values.

- **Scale** — 8pt base with the 4px micro-step (`--space-1` … `--space-24`, no half-steps), plus semantic aliases `--gap-xs…xl` and `--padding-xs…lg`.
- **Container** — `AppShell` applies `--container-padding-mobile/tablet/desktop` to `.app-main`, so side margins are 16px mobile, 32px tablet and 48px desktop; wide screens cap the reading column at `--container-max-wide` (1440px). There is no global column-grid utility; sections lay out with flex/grid and `--grid-gutter: 24px`.
- **Responsive** — mobile-first `min-width` overrides with paired `-1px` upper bounds at 360/480/640/768/900/1024/1280/1440/1536px; components reused at several widths prefer container queries.
- **Rhythm** — `clamp()` heading sizes paired with named `--line-height-*` tokens (fixed px line boxes on the 4px baseline grid), long prose capped at `65ch`, internal component padding kept ≤ the gap between siblings, and a reduced-motion opt-out in `src/styles/utilities.css`.
- **Stacking** — named `--z-*` tokens only (header 20, tab bar 30, FAB 40, modal 50, panel 60, toast 9999, …).

## Language Support

The UI follows your browser's language on first visit, remembers your choice (`localStorage`), and switches to your account's saved language after login (logging out clears the cache and returns to browser language). New accounts default to the language chosen at signup. Search matches English, Chinese, or pinyin romanization.

| Language | UI detection | Search matching |
| --- | --- | --- |
| English | `navigator.language` fallback (default) | English text |
| 中文 | browser starts with `zh`, or profile setting | Chinese characters + typed pinyin (`pinyin-pro`) |
| Español | browser starts with `es`, or profile setting | English text (Spanish catalog names are display-only) |

Supported UI languages are declared once in `SUPPORTED_LANGUAGES` / `normalizeLanguage` in `src/utils/i18n.ts`; English is in the main bundle and other languages are lazy-loaded on first switch via `lazyLanguageBackend`. The server accepts these values at signup and in profile updates. To add a new language: add a namespace set under `src/utils/locales/<lang>/` merged by `translation.ts` (including the `muscles.*` taxonomy dictionary used for body-part/equipment names), register it and its lazy loader in `src/utils/i18n.ts`, extend the language mapping in `src/utils/locale.ts`, and accept the new value in the server's signup and profile update handlers. Pinyin matching is Chinese-only and can be skipped.

## Development Workflow

### Tests

`npm test` runs the Vitest suite (`vitest.config.ts`) in jsdom — component, hook and pure-domain tests with Testing Library, with no database required. `npm run test:watch` watches during development; `npm run test:coverage` writes a v8 text report plus HTML to `coverage/` and fails below 100% lines, statements, functions and branches. `npm run coverage:check` fails when any file drops below its branch baseline in `scripts/branch-coverage-baseline.json`; `npm run coverage:guard` checks the files listed in `scripts/file-coverage-minimums.json`. `.github/workflows/ci.yml` runs `npm run lint`, `npm run typecheck`, `npm run test:coverage`, `npm run coverage:check`, `npm run coverage:guard` and `npm run build` on every push and pull request. With the local stack and seeded test data running, `npm run smoke:realtime` checks the websocket ticket and realtime event path end to end. See `docs/coverage.md`.

### Data Pipeline

1. **`npm run fetch:data`** — Downloads `exercises.json` from the upstream dataset and all 1,325 GIFs + thumbnails into `public/videos/` and `public/images/` (mirroring the dataset's relative paths). Also saves the JSON to `server/data/exercises.json`.
2. **`npm run db:gen`** — Reads the local JSON, merges curated Chinese names from `server/data/exercise-names-zh.json` and Spanish names from `server/curated/exercise-names-es.json`, computes pinyin + initials via `pinyin-pro`, assigns deterministic difficulty bands (1–3), and emits `server/sql/generated/seed.sql` with `INSERT` statements for the `exercises` table.
3. **`npm run db:schema`** — Applies `server/sql/schema.sql` to the Neon database named by `DATABASE_URL_UNPOOLED` (or `DATABASE_URL` if the direct URL is not set) (destructive).
4. **`npm run db:data`** — Loads the seed data.
5. **`npm run db:test:gen`** — Generates deterministic test fixtures (`server/sql/generated/test-data.sql`, gitignored) with a test user, 3 workout lists, 26 sessions over six months (22 across the timeline + 4 recent), 26 weigh-ins trending toward the 68 kg goal, and questionnaire/rotation-schedule data. The script **asserts** coverage before writing:
   - The 15 milestone sessions hit every comparison rung in order, ending at 2× a school bus (kg and lbs ladders in agreement)
   - Full rank ladder coverage (Iron → Challenger + Unranked) on female tables
   - Per-block effort design (unrated, legacy hard, easy bias, full spread with RPE)
   - Monotonic volume and per-exercise weight progression (new-best badges always fire)
   - Recent sessions 6–9 local days old (so the inactivity nudge fires) and never in the future
6. **`npm run db:test`** — Applies the test fixtures (idempotent: deletes and re-inserts test-prefixed rows).
7. **`npm run db:permanent:gen`** — Rewrites that fixture as `server/sql/generated/permanent-test-data.sql` (ids re-prefixed `perm-`, source `DELETE`s dropped) and keeps one permanent QA account; apply it with `npm run db:permanent` (login `permanent-test@example.com` / `123456`).

   Generated SQL is never committed: run `npm run db:gen` and `npm run db:test:gen` before loading it. `npm run db:schema` is destructive — it drops every table and reapplies the PostgreSQL schema in `server/sql/schema.sql`. Use it only for a brand-new Neon database; never rerun it against a database that has users. Apply schema changes to a live database as SQL migrations.

### Local Dev Commands

| Command | Description |
| --- | --- |
| `npm run dev` | Concurrently runs the Next.js frontend via vinext (`:5173`) + wrangler dev (`:8787`) |
| `npm run dev:web` | Next.js via vinext only — `/api` proxied to local Worker (or `API_TARGET`) |
| `npm run dev:api` | wrangler dev --local only (`:8787`) |
| `npm run build` | Builds the frontend Worker into `.cloudflare/` (plus `dist/` server output) |
| `npm run preview` | Serves the built frontend Worker locally |
| `npm run deploy:api` / `deploy:web` / `deploy` | Deploy the API Worker / the frontend Worker / both |
| `npm run typecheck` | `tsc --noEmit` for the app + `app/`, the config files, and the server + shared projects (`typecheck:app` / `typecheck:server` narrow it) |
| `npm run lint` | ESLint on the whole project |
| `npm test` / `test:watch` / `test:coverage` | Run the Vitest suite once / in watch mode / with v8 coverage |
| `npm run coverage:check` / `coverage:guard` | Per-file branch baseline check / per-file minimum check |
| `npm run smoke:realtime` | Local realtime websocket smoke check (requires the running dev stack + seeded data) |
| `npm run db:test:gen` / `db:test` | Regenerate / apply the six-month test fixture |
| `npm run db:permanent:gen` / `db:permanent` | Regenerate / apply the permanent QA account |

### Test Account

After running `npm run db:test`, log in with:

- **Email:** `123456@gmail.com`
- **Password:** `123456`

This account has questionnaire answers (goal: build, experience: intermediate, 3 days/week, gym, 60 min), a push/pull/legs rotation schedule, and 26 sessions across six months covering every rank tier and comparison rung. For a persistent QA copy, `npm run db:permanent:gen` + `npm run db:permanent` create `permanent-test@example.com` / `123456` with the same data.

## Database Schema

Key tables (see `server/sql/schema.sql` for full DDL):

| Table | Purpose |
| --- | --- |
| `users` | Identity + preferences (questionnaire, schedule, bodyweight, effort scale, timer alerts, language) plus the per-user `friend_code` used by email and QR lookup |
| `exercises` | Shared seed library (`user_id` NULL) + per-user custom exercises; includes zh/es display names, pinyin/initials for search, difficulty band, and optional pasted `gif_url` |
| `exercise_media` | Base64-encoded custom GIFs (capped at 1.4 MB raw) |
| `workout_lists` | Named lists per user; unique name per user (case-insensitive) |
| `workout_list_exercises` | Exercises in a list with per-exercise settings (rest, prescribed sets/reps, manual `position`) |
| `workout_sessions` | Completed sessions (snapshot of list name + bodyweight at training time) |
| `workout_session_sets` | Individual sets with reps, weight, unit, RIR, effort_scale |
| `bodyweight_log` | Weigh-in history with unit and timestamp |
| `friendships` | Friend links: `pending` requests (requester → addressee) and `accepted` pairs |
| `monthly_report_log` | One row per user per report month, so a retried cron never emails the same month twice |
| `pk_matches` | A PK between two friends: status, chosen exercises, stored result `{ winnerId, reason }`, timings |
| `pk_participants` | Match membership, ready/finish state and each side's submitted session |
| `pk_exercise_proposals` | Exercise proposals and counter-proposals waiting on the other side's approval |
| `throws` | Thrown items with sender name, type, count and `played_at` for the recipient's inbox |
| `realtime_tickets` | Short-lived websocket tickets bound to a user and room, with an expiry |
| `point_accounts` | Current points balance per user (the ledger lives in `point_events`) |
| `point_events` | Append-only points ledger: daily session, personal records, shop visits, redemptions |
| `user_throw_items` | Throw inventory per user and item type, spent when a throw is sent |

Indexes support common query patterns: exercises by category/target/user, workout lists by user, sessions by list, sets by session/exercise, weigh-ins by user+date, friendships by addressee, PK participants and proposals by user/match, the throw inbox and daily-quota lookups, realtime ticket expiry, and point events by user+date.

## Security Note

Passwords never leave the server in plain form — they are hashed with Web Crypto PBKDF2 (100k iterations, SHA-256, 16-byte per-user salt) in `server/auth.ts`. Session JWTs (signed with a server-side `JWT_SECRET`) are delivered in an `HttpOnly; Secure; SameSite` cookie — never in `localStorage`; writes replay a CSRF token, and logout bumps the user's token version so stolen cookies are revoked server-side. Set `CORS_ORIGIN` to exact origin(s) (`*` is never allowed), `PUBLIC_API_ORIGIN` for trusted media URLs, and `GIF_COVER_HOSTS` for allowed cover hosts. Cross-site frontends (the current Worker setup) need `SESSION_SAME_SITE=None` plus an exact `CORS_ORIGIN` allowlist and receive `Secure; Partitioned` cookies so third-party-cookie blocking does not drop the session; same-origin deployments can use `SameSite=Lax`. The Worker emits `nosniff` / `no-referrer` / frame-denial headers; the frontend ships a nonce CSP (`proxy.ts`), `public/frame-guard.js` as a frame-denial fallback, self-hosted fonts, and no production `console` output. `/api/gif-cover` fetches only allowlisted hosts with public DNS answers, revalidates every redirect, and is rate-limited. Seed media is bundled locally and there are no third-party trackers.

## Extending the Project

### Add a new exercise to the seed library

1. Add it to the upstream [hasaneyldrm/exercises-dataset](https://github.com/hasaneyldrm/exercises-dataset) or fork the dataset.
2. Run `npm run fetch:data` to pull the updated JSON + media.
3. If the exercise needs a Chinese name, add an entry to `server/data/exercise-names-zh.json` (key = exercise id, value = Chinese name); for Spanish, add it to `server/curated/exercise-names-es.json` (same key format).
4. Run `npm run db:gen` → `npm run db:data`.

### Add a new preset workout

Edit the data files in `src/lib/presets/` (`strength.ts`, `build.ts`, `slim.ts`, `endurance.ts`, `focus.ts`, plus the `coverage.ts` pools that fill remaining goal/equipment/focus gaps) following the existing schema, then rebuild. Names/descriptions are inline `{ en, zh, es }` (see `localize.ts`); `goals.ts` metadata maps goal/equipment/level to the appropriate preset file.

### Add comparison pictures

The session summary's volume fun fact shows the picture for the highest rung reached. Drop `<slug>.<ext>` files into `public/comparisons/` — `.png`, `.jpg`, `.jpeg`, `.webp`, `.gif` are tried in that order and the first that loads wins. A missing picture simply falls back to text.

| File (base name) | Rung (kg) | Rung (lbs) |
| --- | --- | --- |
| toilet | 30 | 66 |
| washing-machine | 50 | 110 |
| kangaroo | 80 | 176 |
| giant-panda | 120 | 265 |
| small-motorcycle | 150 | 330 |
| upright-piano | 250 | 550 |
| horse | 400 | 880 |
| grand-piano | 500 | 1,100 |
| dairy-cow | 700 | 1,540 |
| small-car | 1,000 | 2,200 |
| great-white-shark | 1,211 | 2,670 |
| rhinoceros | 2,000 | 4,400 |
| african-elephant | 4,000 | 8,800 |
| school-bus | 8,000 | 17,600 |

The calorie-burn fun fact uses the same convention:

| File (base name) | Rung (kcal) |
| --- | --- |
| apple | 95 |
| banana | 105 |
| soda | 140 |
| rice | 200 |
| hamburger | 250 |
| pizza-slice | 300 |
| croissant | 350 |
| blueberry-muffin | 400 |
| burrito | 450 |
| fries | 500 |
| milkshake | 550 |
| beef-lasagna | 700 |
| steak-dinner | 900 |
| nachos | 1,200 |

### Add a new language

1. Create `src/utils/locales/<lang>/` with the namespaced string files (core, account, social, training, progress, library) and a `translation.ts` that merges them, including the `muscles.*` taxonomy.
2. Register it in `src/utils/i18n.ts` (add to `resources` and `lazyLanguageBackend` so it loads on demand).
3. Extend `src/utils/locale.ts` (language → Intl locale map).
4. Accept the new language code in the signup and profile update handlers in `server/app.ts`.
5. Run `npm run dev` to test.

## License

MIT

### Attribution

This project uses data from:

- **[hasaneyldrm/exercises-dataset](https://github.com/hasaneyldrm/exercises-dataset)** — 1,325-exercise library (names, categories, muscles, equipment, instructions, GIFs, thumbnails)

UI/UX design inspired by:

- **[emilfunk/opengym](https://github.com/emilfunk/opengym)** — Workout tracker interface patterns and interactions

Both upstream projects are MIT-licensed. Thank you to their maintainers for making their work openly available.
