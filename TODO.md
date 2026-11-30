# TODO: clone and run with no surprises

Goal: anyone on the team can `git clone`, follow the root README, and have the
app running. When something does go wrong, the error says **what** broke and
**how to fix it**.

Status: ✅ done · ⬜ to do

## 1. Fresh clone must work end to end

- ✅ Commit `backend/.env` (private repo, 3 people). The `.gitignore` exception is `!backend/.env`.
- ✅ Root `README.md` with the quick start and a common-errors table.
- ✅ `backend`: add `npm run dev` (auto-restart). `frontend`: make `npm start` serve the static export.
- ✅ **Create the Postgres tables on a new database.** Since Nov 18: `npm run db:setup`
  builds an empty database from `database/migrations/` (`000_baseline.sql` onward) and adds
  test accounts. (Before that, `schema.sql` + `004` were mounted into
  `/docker-entrypoint-initdb.d`; both mounts and `schema.sql` are gone.)
- ✅ Combine `module-2` (content), `Version-2` (visualizations) and `main` (admin
  user/organization management) on the `Finale` branch. Tested end to end against
  a throwaway database: 28 admin and learner checks.
- ✅ `Finale` is the new `main` (Nov 18). The old `main` is kept as tag `archive/main-2026-10-07`.
- ✅ Workflow: everyone pushes to `Learn` (called `Finale` until Nov 20); the project lead
  merges `Learn` into `main` (root README → Branches).
- ⬜ Check that Netlify deploys from `main`; restrict pushes to `main` to the project lead
  (GitHub → Settings → Branches); delete `module-2` and `Version-2` once nobody uses them.
- ✅ Schema source of truth: **the migrations** (`database/migrations/`, starting with
  `000_baseline.sql`). The Prisma contract only describes the database for the ORM.
- ✅ **One way to build a database** (Nov 18): `schema.sql` and its Docker mounts are gone;
  every database, CI included, is built by running the migrations from empty. `npm run db:setup`
  builds / updates / offers to rebuild a local database (backup first, local only), with test
  accounts from `npm run db:seed`; `npm run db:reset` rebuilds from scratch.
- ⬜ CI job that upgrades an older database (previous release's schema) with the new
  migrations, so a migration that only works on fresh databases fails on GitHub.
- ⬜ Once everyone has run `db:setup`: remove the 000-004 guessing (`LEGACY_MARKERS`) in
  `database/migrator.js`; stop writing repair migrations for old local databases (rebuild instead).
- ⬜ MongoDB: validate documents (`$jsonSchema` or Zod per collection), and numbered data
  migrations for document shape changes.
- ✅ An account's Mongo data is deleted with the account (Nov 19, `services/accountDataService.js`,
  called first by `DELETE /api/admin/users/:id`): learn profile and events, community posts (with
  everything on them), comments, likes and reports (counters on other posts lowered), chat
  memberships, DMs, reads, blocks and bans; group messages blanked; owned groups go to the
  longest-serving moderator, else member, else are deleted. Certificates are revoked and the
  name replaced with "Name removed". Its `lab_progress` rows go too. Admins' announcements stay.
- ✅ Contract matches the database exactly, and drift can't come back silently (Nov 18):
  - `contract.prisma`: 28 `Timestamp` → `Timestamptz`, every index and CHECK adopted under its real
    name, 9 stale key names fixed, `schema_migrations` added. Verified with
    `prisma db verify --strict` against a database built from the SQL files and a local one.
  - Migration `005`: `login_otps.login_token_hash` is a UNIQUE constraint everywhere (`002` made it an index).
  - Code: one `utils/dbTime.js` (`now`, `fromNow`, `toMillis`, `toIso`) replaces 10 fake Temporal
    polyfills and copied `toPlainDateTime` helpers in 18 files; the polyfill is installed once in `prisma/db.mjs`.
    API dates are ISO UTC (`...Z`). 40 end-to-end checks pass (signup → admin → cleanup).
  - `npm run db:check` (+ startup, `doctor`, `.github/workflows/checks.yml` on every push).
  - One Postgres URL for everything (`config/databaseUrl.js`); `db:migrate` ignored `DATABASE_URL` before.
- ✅ **`npm run db:migrate`** applies `database/migrations/*.sql` in order and records
  each one in `schema_migrations` (`--status` lists pending). Older databases without
  that table have 001–004 detected and recorded, not re-run.
- ✅ `DATABASE_URL` is built from `DB_*` in `config/databaseUrl.js`, used by the pg pool, Prisma, the
  Prisma CLI and every script, so the password lives in one place. An explicit `DATABASE_URL` still wins (hosted DB).
- ✅ Topics 2.1–2.3 had two visualize screens each. Kept `VisualizeScreen21–23`
  (the live ones); deleted the unused content-side copies (`Packets/Protocol/ArchitectureVisualizeScreen`,
  `VizShell`, `viz21–23-engine.js` and `.css`).

- ✅ Networking course moved from `components/screens/networking/` and `components/networking/`
  to `components/courses/networking/` (`shared/`, `course-map/`, `lesson/`, `story/`,
  `module-N/N-M-<name>/`). Removed unused `VintageWorld.tsx`, `outline-vintage.css` and
  `public/story/1-1/storybook.html` + `poster.png`.
- ⬜ Team decision: `course-map/CampaignStage.tsx` (Pixi campaign map) is not used anywhere.
  It is the only user of `lib/campaignStory.ts`, `public/campaign/` (2.5 MB),
  `scripts/build-campaign-art.cjs` and the `pixi.js` dependency. Finish it or delete all of them.
  (`public/campaign/CREDITS.txt` also credits `public/story/study.webp`, which is in use.)
- ⬜ Topic 1.1 story panels are 47 MB of PNG (about 4 MB each); converting them to WebP/JPEG
  would make the story load much faster.

- ✅ NexaCorp lab screens brought over from `main` (they were left out when `Finale` was
  assembled): `components/screens/labs/` (LabFrame, NexacorpActiveLab, NexacorpPassiveLab,
  labs.css), `/learn/lab-nexacorp-active`, `/learn/lab-nexacorp-passive`, and the Labs cards
  on `/learn`. Copied as they were on `main`; to be reworked.
- ✅ Lab API bug, fixed Nov 19 (`backend/controllers/labController.js`): the ORM returns camelCase rows
  (`hintsRevealed`, `labSlug`) but the controller reads `row.hints_revealed` / `row.lab_slug`.
  Result: a revealed hint is paid for but its text stays `null` (line 6), `GET /api/labs`
  always returns `progress: null` so `/learn` always says "Start lab" (line 37), and the
  "reveal the earlier hints first" 409 never fires (line 71). Fix: read the camelCase fields.
  Everything else in the lab API works (meta, submit, whois/dns/jobs/people/pastes,
  target/scan/connect, 401 when signed out).

## 1b. Admin login hardening (carried over from `main`)

Admin login now uses the learner OTP service (`services/loginOtpService.js`):

- ✅ Admin OTPs are stored hashed (SHA-256), like learner OTPs.
- ✅ 5 attempts per challenge (`login_otps.attempts`), on top of the per-IP `otpLimiter`.
- ✅ `POST /api/admin/login` returns a `loginToken`; `verify-login-otp` requires it
  (`{ loginToken, otp }`) and no longer accepts an email/username.
- ✅ OTP expiry is computed in UTC (`timestamptz`), not the server's local time.
- ✅ Admins get their own cookie, `ct_admin_session` (path `/api/admin`), so admin
  and learner sessions no longer log each other out. Bearer tokens still work.

## 2. Clear errors at startup (backend)

Fail fast with one readable line per problem instead of a stack trace:

All done; the checks live in `config/env.js` and `services/healthService.js`
and are run from `server.js` before `listen()`:

- ✅ **Env check**: every missing or placeholder value, e.g.
  `[CONFIG] DB_PASSWORD is still the placeholder from .env.example. Set it in backend/.env`
- ✅ **Postgres check**: unreachable / wrong password / missing database, one line each.
- ✅ **Schema check**: any migration not applied →
  `[SCHEMA] Database is behind the code (not applied: …). Run: npm run db:setup`
- ✅ **Mongo check**: container down vs. login rejected.
- ✅ **Port check**: `[PORT] 5001 is in use, another backend is already running`.
- ✅ **SMTP check** (warning, not fatal): Gmail login failed vs. Gmail unreachable.
- ✅ One prefix per category: `[CONFIG]`, `[DATABASE]`, `[SCHEMA]`, `[MONGO]`, `[EMAIL]`, `[PORT]`.

## 3. Clear errors in the browser (frontend)

- ✅ When the API is unreachable, name it: "Backend not running at http://localhost:5001".
  Show the URL from `API_BASE`, not just "check your connection".
  (`UNREACHABLE_MESSAGE` in `lib/auth.ts`.)
- ✅ Show the backend's error code or category on failed requests (e.g. a 500
  from a schema error) instead of "Something went wrong". (`apiErrorMessage()` in `lib/auth.ts`.)
- ✅ Optional `GET /api/health` on the backend (Postgres, Mongo, schema and SMTP status), and a
  small dev-only banner in the frontend when anything is red. (`components/DevHealthBanner.tsx`.)

## 4. One-command checks

- ✅ `npm run doctor` in `backend/`: Node version, `.env`, Docker, both containers,
  Postgres, schema, MongoDB, Gmail and ports, ✅/❌ per line with the fix.
- ✅ Node version pinned: `"engines": { "node": "^20.19.0 || >=22.12.0" }` in both `package.json` files, `.nvmrc` = 24.
- ✅ Fonts are served from the repo with `next/font/local` (`frontend/app/fonts/`, story `fonts/`).
  `next/font/google` failed under Turbopack on some machines ("Can't resolve
  '@vercel/turbopack-next/internal/font/google/font'").
- ✅ Fix the frontend type errors (`npx tsc --noEmit`: 29, mostly in
  `VisualizeScreen22–25`) and then turn off `typescript.ignoreBuildErrors`.
  `tsc` is clean and `npm run build` now type-checks.
- ✅ `npm run db:setup` / `db:reset` / `db:seed` (Nov 18): one command builds, updates or
  rebuilds the local database, with test accounts (root README → Quick start).
- ✅ GitHub checks on every push to `Learn` / `main` (`.github/workflows/checks.yml`); read
  them with `gh run list --branch Learn` (the GitHub CLI is installed on the lead's machine).

## 5. Docs

- ✅ Backend README: current routes, env, databases, troubleshooting.
- ✅ Frontend README: current routes, API clients, live vs mock screens, troubleshooting.
- ✅ `backend/database/migrations/README.md`: when and how to apply migrations.
- ✅ All READMEs updated for `db:setup`, the migrations-only schema and the registry
  routing (Nov 18): root (quick start, team rules, troubleshooting), backend (run,
  env, local databases, learn path, schema changes), migrations, frontend (routes,
  adding a topic, troubleshooting).
- ✅ Troubleshooting tables list the new `[CONFIG]`/`[DATABASE]`/`[SCHEMA]`/`[MONGO]`/`[EMAIL]`/`[PORT]`
  messages. Keep them updated when a new message is added.

## 6. Follow-ups found along the way

- ✅ **One route for every topic's screens** (Nov 18). Topic screens were reached four
  ways (1.1's pages, a 1.2 special case, the `BUILT` map, per-topic visualize routes with
  redirects in three places); the per-topic routes skipped the lock screen and showed
  typed-in XP. Now: `frontend/components/courses/networking/registry.ts` (one line per
  topic, loaded on demand) + the lesson player for every topic (1.1 too, since Nov 19). All visualize
  screens take `TopicScreenProps`. 3.5 and 5.1–5.5 were moved over when merged.

- ⬜ Admin resend-OTP endpoint (learners have `/api/auth/resend-login-otp`; wrap
  `resendLoginChallenge(…, "admin")`).
- ✅ `adminOrganizationsController.js` and `adminUsersController.js` wrote
  timestamps from `Temporal.Now.plainDateTimeISO()` (server local time, +5:30 on
  IST machines). Now they use `utils/dbTime.js` (`now()`), which writes UTC `timestamptz` values.
- ✅ Professionals' email change: the columns existed (migration 002) but the
  Prisma contract and code skipped them, so a professional got a broken confirm
  link and the email never changed. Contract, profile save, confirm/report links,
  duplicate check and cleanup now include `professionals`.
- ✅ `organisation.current_status` is `NOT NULL` in the contract, as in the database.
