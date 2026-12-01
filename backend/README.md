# CyberThulir — Backend (Express API)

The API for the CyberThulir cybersecurity learning platform. It handles
accounts, hands-on labs, the networking learn path, certificates, the community
and group chat, and admin moderation.

The web app lives in `../frontend` (see its README).

## Stack

- Node.js 24 (see `../.nvmrc`; minimum 20.19 or 22.12) + Express 5 (CommonJS).
  Those are the first versions where the CommonJS code can `require()` the ES
  module `prisma/db.mjs`.
- PostgreSQL 17 for accounts, admins, organizations, colleges and lab progress,
  accessed with Prisma ORM 8 (pre-release `8.0.0-rc` packages)
- MongoDB 7 for the learn path, certificates, community and chat
- Docker Compose runs both databases locally
- JWT in an httpOnly cookie, bcrypt (native; hashing runs off the main thread),
  Nodemailer (Gmail SMTP)
- helmet, express-rate-limit; Redis (optional) for shared rate-limit counters,
  chat fan-out and online status across processes
- pm2 (on the server) runs one API process per CPU core: see
  [Running several processes](#running-several-processes-pm2-cluster)

## Run

```bash
cd backend
docker compose up -d          # PostgreSQL + MongoDB
npm install
npm run db:setup              # build / update the database (run after every git pull)
npm run dev                   # http://localhost:5001, restarts on file changes
# or: npm start               # no auto-restart
```

**Something wrong?** Run `npm run doctor`. It checks Node, `.env`, Docker, both
databases, the schema, Gmail and the ports, and prints ✅ / ⚠️ / ❌ per check with
the fix. Failures are tagged `[NODE]`, `[CONFIG]`, `[DOCKER]`, `[DATABASE]`,
`[SCHEMA]`, `[MONGO]` or `[REDIS]` (only checked when `REDIS_URL` is set); Gmail and
port problems are ⚠️ warnings. The Gmail check
is skipped when `SMTP_USER` or `SMTP_PASS` is empty.

The server checks its setup before it starts listening and exits with one line
per problem, each starting with a category: `[CONFIG]`, `[DATABASE]`, `[SCHEMA]`,
`[MONGO]`, `[PORT]` (`[EMAIL]` is only a warning). See [Troubleshooting](#troubleshooting).
Separately, `certifications/tracks.js` validates itself when loaded and crashes
startup with a plain error (stack trace) if a track points at a missing module,
lab or prerequisite track, or has a badly formatted code.
`GET /api/health` reports the same checks while it runs (200 when all is well,
503 otherwise); the frontend shows a dev-only banner when one fails.

### Running several processes (pm2 cluster)

`npm run dev` runs one Node process, which uses one CPU core. On a server, run
one process per core with [pm2](https://pm2.keymetrics.io/) instead. They share
port 5001, and Redis carries what they must share (chat events, online status,
rate-limit counters). You don't need this for local development.

```bash
npm install -g pm2@7.0.4                    # once per machine
docker compose --profile cluster up -d      # adds Redis (127.0.0.1:6380) to the databases
# backend/.env: REDIS_URL=redis://localhost:6380
npm run cluster                             # start: one process per CPU core (ecosystem.config.js)
npm run cluster:status                      # list the processes
npm run cluster:logs                        # follow their output
npm run cluster:reload                      # after a deploy: replaces them one by one, no downtime
npm run cluster:stop                        # stop and remove them
```

- `API_INSTANCES=<n>` sets the number of processes (default: one per CPU core).
- Production settings live outside the clone:
  `CYBERTHULIR_ENV_FILE=/etc/cyberthulir/backend.env npm run cluster` (its values win over
  `backend/.env`). `cluster:reload` keeps the settings the processes started with; after
  editing that file, run
  `CYBERTHULIR_ENV_FILE=/etc/cyberthulir/backend.env pm2 reload ecosystem.config.js --update-env`.
  Always pass `CYBERTHULIR_ENV_FILE` with `--update-env`: without it the processes would
  fall back to the development values in `backend/.env`.
- Safety checks: with `API_INSTANCES` above 1 and no `REDIS_URL`, the server
  refuses to start (`[CONFIG]`). With `REDIS_URL` set but Redis unreachable, it
  stops with `[REDIS]` instead of running half broken. `npm run doctor` checks Redis
  whenever `REDIS_URL` is set.
- The hourly cleanup of expired codes and tokens runs in process 0 only.
- Code that keeps state in a module-level variable (a `Map`, a cache, a timer)
  only sees its own process. Keep shared state in Postgres, MongoDB or Redis.

> **Database commands** (all in `backend/`):
>
> | Command | What it does |
> | --- | --- |
> | `npm run db:setup` | The one to use. Empty database: builds it from `database/migrations/` and adds the test accounts. Existing one: applies new migrations, then checks it against `prisma/contract.prisma`. If a **local** database can't be brought up to date, it says why and offers to rebuild it (asks first, backs up to `database/backups/`). `--yes` rebuilds without asking |
> | `npm run db:reset` | Rebuilds the local database from scratch (asks first, backs up first) |
> | `npm run db:seed` | Adds the test accounts (existing ones are kept) |
> | `npm run db:migrate` | Only applies new migrations (`-- --status` lists them) |
> | `npm run db:check` | Compares the database with `prisma/contract.prisma` |
>
> `db:reset`, `db:seed` and the rebuild in `db:setup` refuse to run unless the
> database is on this machine and `NODE_ENV` isn't `production`. MongoDB is never
> touched by them.
>
> **Test accounts** (all email-verified, password `SEED_PASSWORD` in `.env`):
> `devadmin` (superior admin), `devlearner`, `devstudent` and `devfaculty` (in
> "CyberThulir Test College"), `devpro`, `devrecruiter`. Emails are
> `cyberthulirdev+<role>@gmail.com`, so login codes arrive in the team inbox.

**Local development** already has an admin: `devadmin` (superior admin, from
`npm run db:seed`, password `SEED_PASSWORD`). For any other database, create the
first admin account (the password is never hard-coded):

```bash
npm run create-admin     # prompts for name, email, username, role and password (hidden)
npm run admin:password   # reset an existing admin's password (signs them out everywhere)

# or non-interactively:
ADMIN_NAME="Jane Doe" ADMIN_EMAIL=jane@example.com \
ADMIN_PASSWORD='a-long-unique-password1' ADMIN_ROLE=superior_admin \
npm run create-admin
# optional: ADMIN_USERNAME. ADMIN_ROLE defaults to "admin", which can't manage
# users, organizations or other admins, so make the first one superior_admin.
```

### Configuration (`.env`)

`backend/.env` is **committed** to this private repo (see the `!backend/.env`
exception in the root `.gitignore`), so a fresh clone runs without setup. Commit
changes to it like any other file and tell the team, because Docker volumes keep the
passwords they were created with. `.env.example` lists every variable with
placeholder values.

> `DB_*` is the only place the Postgres password lives. `config/databaseUrl.js`
> builds one `DATABASE_URL` from it, and everything connects with that: the `pg`
> pool, Prisma, the Prisma CLI, `db:setup`, `db:reset`, `db:seed`, `db:migrate`,
> `db:check` and `doctor`. Set `DATABASE_URL` yourself only for a hosted database; it
> then wins everywhere (and `db:reset`, `db:seed` and the rebuild in `db:setup`
> refuse to run against it).

| Variable | Purpose |
| --- | --- |
| `PORT` | API port (default `5001`) |
| `FRONTEND_URL`, `BACKEND_URL` | used in email links, redirects and CORS |
| `CORS_ORIGINS` | extra allowed browser origins, comma separated |
| `TRUST_PROXY` | number of reverse proxies in front of the API |
| `DB_*` | PostgreSQL (also read by `docker-compose.yml`) |
| `DATABASE_URL` | optional; built from `DB_*` when not set. Set it only for a hosted database |
| `MONGO_*` or `MONGODB_URI` | MongoDB (also read by `docker-compose.yml`) |
| `SMTP_USER`, `SMTP_PASS` | Gmail address + app password for outgoing email |
| `SEED_PASSWORD` | password of the local test accounts (`db:seed`, `db:setup`, `db:reset`); at least 10 characters with a letter and a number |
| `SEED_EMAIL` | optional; the test accounts get plus-addresses of it (`you+learner@…`). Default: `SMTP_USER` |
| `JWT_SECRET` | at least 32 random characters |
| `COOKIE_SECURE`, `COOKIE_SAMESITE`, `COOKIE_DOMAIN` | session cookie overrides |
| `REDIS_URL` | optional; required when running more than one API process (`redis://localhost:6380` for the compose Redis) |
| `API_INSTANCES` | set by `ecosystem.config.js` (`npm run cluster`); above 1 requires `REDIS_URL` |
| `NODE_ENV` | optional; `production` hides check messages in `/api/health` and blocks `db:reset`, `db:seed` and the rebuild in `db:setup` |
| `DB_POOL_MAX`, `MONGO_POOL_MAX` | optional; connection pool sizes (default 10) |
| `BCRYPT_ROUNDS` (or `BCRYPT_SALT_ROUNDS`) | optional; hash cost for passwords set by admins (default 10) |

### Local databases

| | PostgreSQL | MongoDB |
| --- | --- | --- |
| Container | `cybersecurity-postgres` | `cybersecurity-mongo` |
| Address | `127.0.0.1:5433` | `127.0.0.1:27018` (container port 27017; host port from `MONGO_PORT` in `.env`) |
| Database | `cybersecurity_db` | `cyberthulir_learn` |

**Fresh clone:** `docker compose up -d` creates an empty Postgres database;
`npm run db:setup` builds it from `database/migrations/` (the only way any
database is built, CI included) and adds the test accounts
([database/migrations/README.md](database/migrations/README.md)).

Both are bound to localhost only. The backend connects to MongoDB as
`MONGO_APP_USER`, which has only `readWrite` on `MONGO_DB`.
`docker/mongo-init/01-create-app-user.js` creates that user the first time the
`mongo_data` volume is created. The root account is for administration only.
Passwords in `.env` only take effect when a volume is first created.

The database commands (`db:setup`, `db:reset`, `db:seed`) only touch Postgres.
After a Postgres rebuild, MongoDB still holds learn progress, certificates and
chat data of the old accounts; nothing reads it, because the rebuilt accounts
have new ids. To clear MongoDB too (local only):
`docker compose rm -sf mongo`, `docker volume rm backend_mongo_data`, `docker compose up -d`.

---

## Project layout

```text
server.js                 app setup, security headers, CORS, route mounting
config/                   env.js (loads + checks .env), databaseUrl.js (the one Postgres URL),
                          db.js (pg pool), mongodb.js
routes/                   one router per area, mounted under /api/*
controllers/              request handlers (auth/, user/, admin/, one file per feature)
services/                 business logic (accounts, OTP, labs, learn, certificates and
                          certificate designs, profiles, dashboard, leaderboard,
                          community, chat and its moderation, CTF events, admin overview,
                          realtime, email, cleanup, health checks,
                          contractCheck = database vs contract.prisma)
Middleware/               authMiddleware (protect), adminAuthMiddleware (adminProtect),
                          rateLimiters, validateInput
learn/curriculum.js       networking course: modules, topics, rewards
certifications/tracks.js  certificate tracks and their requirements
achievements/catalog.js   profile achievements (validated at startup)
moderation/contentRules.js  what Squads and Community refuse: flags, blocklisted words,
                          link shorteners, links from new accounts
ctf/                      CTF Arena: loader, validator, flags, one folder per challenge
                          (see ctf/notes.md); API under /api/ctf
utils/                    jwt, session cookie, tokens, validation, PDF renderer, HTML pages,
                          CSV export (csvHelper), database time values (dbTime)
prisma/                   contract.prisma, contract.json, contract.d.ts, db.mjs
database/migrations/      numbered SQL migrations (see Prisma & migrations)
database/migrator.js      applies/records them (used by db:setup, db:migrate, startup and health)
database/seed.js          the local test accounts (db:seed)
database/devTools.js      local-only guard, backup and rebuild used by db:setup / db:reset
database/backups/         backups made before a rebuild (gitignored)
scripts/createAdmin.js    `npm run create-admin`
scripts/setup.js          `npm run db:setup`
scripts/reset.js          `npm run db:reset`
scripts/seed.js           `npm run db:seed`
scripts/migrate.js        `npm run db:migrate`
scripts/db-check.js       `npm run db:check`
scripts/doctor.js         `npm run doctor`
scripts/ctf-check.js      `npm run ctf:check` (validates every CTF challenge)
scripts/ctf-hash.js       `npm run ctf:hash -- "CTF{...}"` (hash for a static flag)
docker/mongo-init/        MongoDB app-user bootstrap
```

---

## Security model

- **Session:** the learner JWT is stored in the httpOnly cookie `ct_session`
  (path `/api`). Sessions are revoked on logout, password change, password reset,
  email change, and when an admin resets or updates the account. `protect` also
  rejects accounts that are not active or not email-verified.
- **CSRF:** non-GET requests that use a session cookie must send `X-CSRF-Protection: 1`.
  Without it, learner routes answer 401 and admin routes 403.
- **Admins:** admin endpoints check an admin session (`adminProtect`): the
  separate httpOnly cookie `ct_admin_session` (path `/api/admin`) set after admin
  login and OTP, or a `Bearer` token. Learner and admin sessions don't
  overwrite each other. `requireSuperiorAdmin` guards user, organization and
  admin management.
- **Rate limits:** per IP and per target account/email on login, OTP, email
  sending, links, lab submissions, learn writes, certificate claims and
  verification, community posts/comments/likes/reports, chat messages, actions,
  typing and group creation, and all of `/api/admin`. Counters are in memory
  unless `REDIS_URL` is set.
- **Input:** JSON bodies are capped at 100 KB, URL-encoded bodies at 10 KB, and
  string fields (body and query) are type-checked.
- **CORS:** only the frontend origins may call the API from a browser (methods
  `GET`, `POST`, `PUT`, `PATCH`, `DELETE`, with credentials).
- **Cleanup:** `services/cleanupService.js` runs every hour and deletes expired
  tokens and OTPs, unverified admins whose 48-hour setup window has passed, and
  expired pending email changes.

---

## Authentication & accounts (PostgreSQL)

```text
Signup → validate → check duplicate → hash password → create account → email verification link
Login  → verify password → OTP emailed → verify OTP → session cookie
Forgot password → email link → reset password → existing sessions revoked
```

```text
POST /api/auth/signup
GET  /api/auth/verify-email              (link landing page)
POST /api/auth/verify-email
POST /api/auth/login
POST /api/auth/verify-login-otp
POST /api/auth/resend-login-otp
POST /api/auth/forgot-password
POST /api/auth/reset-password
POST /api/auth/logout

GET  /api/user/profile
PUT  /api/user/profile
PUT  /api/user/change-password
GET|POST /api/user/email-change/confirm  confirm a new email address
GET|POST /api/user/email-change/report   "this wasn't me" link sent to the old address

GET  /api/colleges                       college list for the signup dropdown
```

Account models: `Users`, `UserProfiles`, `Professionals`, `Organisation`,
`Colleges`, plus the token tables `EmailVerificationTokens`, `LoginOtps`,
`PasswordResetTokens`.

`database/collegeDB.js` seeds missing colleges at startup and is safe to run
concurrently.

---

## CTF Arena (PostgreSQL)

The full guide (challenge types, folder format, flags, adding a challenge) is
[ctf/notes.md](ctf/notes.md).

```text
ctf/challenges/<slug>/            one folder per challenge: challenge.json, README.md,
                                  solution.md, files/ or sim/router.js
ctf/loader.js, schema.js          find + validate every folder (startup and npm run ctf:check)
ctf/flags.js                      static (hash) and per-learner (HMAC, CTF_FLAG_SECRET) flags
services/ctfProgressService.js    start, hints and penalties, attempts, score, state
controllers/ctfController.js
```

Challenges: `welcome-to-the-arena`, `robots-know-best`, `nexacorp-passive`,
`nexacorp-active`, and the Linux terminal series `first-steps`,
`now-you-see-me`, `lost-and-found`, `needle-in-a-haystack`,
`root-by-guesswork`, `history-repeats`, `ask-nicely`, `not-executable`,
`running-secrets`, the network series `knock-knock`, `anonymous-visitor`,
`read-the-headers`, `breadcrumbs`, and the real-world CVE series
`cve-sudo-bypass` (CVE-2019-14287), `cve-ftp-backdoor` (CVE-2011-2523) and
`cve-apache-traversal` (CVE-2021-41773), played discover-it style with an
offline `searchsploit` (`ctf/terminal/` is a simulated Linux shell with
simulated network tools, randomized per learner; see ctf/notes.md section 6). The NexaCorp labs (formerly `labs/`, `/api/labs`) moved here
with the same slugs; migration 008 copied their progress into `ctf_progress`.
Progress is stored per account in `CtfProgress`; counters change in one SQL
statement each. Signed-in accounts only.

```text
GET  /api/ctf/challenges
GET  /api/ctf/challenges/:slug                 opening it starts it
GET  /api/ctf/challenges/:slug/files/:name     a listed handout
POST /api/ctf/challenges/:slug/hints/:index
POST /api/ctf/challenges/:slug/submit          { flag }
POST /api/ctf/challenges/:slug/reset           signs out of the simulated services; solve, score and hints are kept
POST /api/ctf/challenges/:slug/replay          play a solved challenge again: new machine and flag, no points (Range only)
GET  /api/ctf/scoreboard
*    /api/ctf/challenges/:slug/sim/...         a simulated challenge's tools:
       nexacorp-passive  /whois /dns /jobs /people /people/:id /pastes /pastes/:id /browse, POST /login
       nexacorp-active   /target /scan /connect, POST /ssh/login, /ssh/cat
       robots-know-best  /info /page
       terminal ones     GET /terminal, POST /terminal { cmd } | { cancel }, POST /terminal/complete { line }

GET  /api/ctf/events                           CTF Arena events I may see (upcoming / live / ended)
GET  /api/ctf/events/:eventId                  the event; its challenges once it has started
POST /api/ctf/events/:eventId/register
GET  /api/ctf/events/:eventId/scoreboard
*    /api/ctf/events/:eventId/challenges/:slug/...   the challenge routes above, inside the event
                                                     (own progress and flags; registered players, while live)

/api/admin/ctf/...                             admins: challenges, organizations, events
                                               (create, edit, publish, unpublish, delete, results)
```

The full API, with the event rules, is in [ctf/notes.md](ctf/notes.md) section 8.
Certificates (`certifications/tracks.js`) can require a solved challenge:
`{ type: "challenge", slug: "nexacorp-passive" }`.

---

## Learn path (MongoDB)

```text
learn/curriculum.js               modules, topics, stages, rewards (source of truth)
services/learnProgressService.js  unlock rules, XP, levels, stars, streaks
controllers/learnController.js
routes/learnRoutes.js             /api/learn (signed-in learners only)
```

The `networking` course has 9 modules and 40 topics, from "Introduction to
Networking" to "Network Security Basics".

Every topic, 1.1 included, is played by the frontend's lesson player
(`/learn/modules/networking/lesson?topic=…`),
which shows the screens registered in `frontend/components/courses/networking/registry.ts`.
Adding a topic's screens doesn't need a backend change.

- Each topic has six stages, done in order:
  `story → concept → visualize → game → quiz → done` (`done` is the completion
  screen that finishes the topic). The order is `STAGES` in `learn/curriculum.js`;
  the frontend's `STAGES` in `lib/learn.ts` must match it.
- A topic unlocks when the topic before it is done. Finishing a module's last
  topic opens the next module.
- Rewards: 8 XP per stage before `done`, 40 XP per topic (60 for capstones), 10 XP per chest,
  100 XP per module cleared, 250 XP for the course.
- Level = XP / 250 + 1. Ranks run from Packet Scout to Network Guardian (LV 16).
- Stars per module (0–3) follow module progress. The daily streak uses the
  learner's local day (the browser sends its timezone offset).
- Each write is a single conditional MongoDB update, so double clicks and
  replayed requests never award XP twice.

Collections: `learn_profiles` (one per account) and `learn_events` (reward log,
expires after 1 year).

```text
GET  /api/learn/me                                              XP, level, streak (top bar)
GET  /api/learn/courses/networking                              whole path + progress
POST /api/learn/courses/networking/topics/:topicId/stages/:stage   e.g. /topics/1-1/stages/story
POST /api/learn/courses/networking/chests/:chestId              e.g. /chests/chest-1-2
POST /api/learn/courses/networking/reset                        restart the course (removes its progress and XP)
```

Errors: `401` not signed in, `403` topic or chest still locked, `404` unknown
course/topic/stage, `409` an earlier stage isn't done yet.

### Dashboard: `GET /api/dashboard?tz=<getTimezoneOffset()>`

Everything the learner dashboard (`/dashboard`) shows, for the signed-in
account, in one read-only response (`services/dashboardService.js`): XP,
level, streak and this week's active days; course progress per module;
Cyber Range solves (by difficulty, CTF points and rank); today's goals; XP per
day (14 days), activity per week (6 weeks) and per day (5 weeks, Mon → Sun);
the 8 latest rewards; the all-time XP leaderboard (top 3, the learner's
neighbours, XP needed to pass the next one); and module progress against the
average learner. It reads `learn_profiles` / `learn_events` (MongoDB) and
`ctf_progress` (PostgreSQL); days follow `tz`, weeks start on Monday.
The day and week charts come from `learn_events`, so progress written
straight into `learn_profiles` (without events) counts in the totals but
not in those charts.

### Leaderboard: `GET /api/leaderboard?board=xp|ctf&scope=global|college|company`

The `/leaderboard` page (`services/leaderboardService.js`), signed-in only.

- `board=xp`: learn path XP from `learn_profiles` (XP > 0); ties share a rank,
  like the dashboard. `board=ctf`: Cyber Range points from `ctf_progress`;
  ties go to whoever got there first, like the Range scoreboard.
- `scope=college`: `organisation` accounts with the learner's
  `organization_id` (or the same `college_name` when there's none).
  `scope=company`: `professionals` with the same `company_name`. A scope the
  learner doesn't belong to falls back to `global`; `scopes` lists the ones
  they can use.
- Returns the top 50 (plus the learner's own row when further down), the
  learner's rank, the gap to the next player and to the top 10, and their
  own totals (XP, level, CTF points, streak).

---

## Public profiles & achievements (PostgreSQL + MongoDB)

`services/profileService.js`, routes in `routes/profileRoutes.js` (signed-in only).

**Names.** Every account has three:

| Name | Where | Who sees it |
| --- | --- | --- |
| login `username` | account tables | the owner only (Settings). Used to log in; **never shown to other members** |
| `nickname` | `account_profiles` (migration 011) | everyone: chat, community, leaderboards, CTF scoreboards, profiles. Unique ignoring case, 3–20 characters `[A-Za-z0-9_.-]`, some names reserved (`utils/validation.js`) |
| `certificate_name` | `account_profiles` | the owner. Pre-fills the certificate claim form; certificates already issued keep the name printed on them |

`findDisplayNames()` (accountService) returns `nickname` for every account; public code must use it, never `username`. An account without a row is shown as `member-<id>` (a reserved prefix). Starting a DM looks accounts up by nickname (`findAccountByNickname`), so login names can't be probed. Admin screens may show both (e.g. CTF event results: `rankSolves(..., { withUsername: true })`).

**Routes** (every field is text, like the rest of the API):

```text
GET  /api/profile/me                      { nickname, hasNickname, nicknameIsUsername, certificateName, visibility, show }
PUT  /api/profile/me                      { nickname?, certificateName?, visibility?: public|squadmates|private,
                                            showStats?, showAchievements?, showCertificates?: "true"|"false" }
GET  /api/profile/nickname-available?nickname=   { available, message }
GET  /api/profile/u/:nickname             the public profile
PUT  /api/profile/avatar                  { image: "data:image/webp;base64,..." }  set your picture
DELETE /api/profile/avatar                remove it
GET  /api/profile/avatar/:accountType/:id the picture (public, cached by its ?v= version)
DELETE /api/admin/users/:id/avatar?accountType=...   any admin: remove an inappropriate picture
```

**Profile pictures.** The browser crops the chosen image to a centred square and redraws it at 256×256 (which also drops photo metadata such as GPS location), then uploads it as a data URL (every API field is text). The backend accepts only PNG, JPEG or WebP whose bytes match the declared type, at most 64 KB and 32–512 px a side (`utils/imageCheck.js`); SVG is refused. Images are stored in MongoDB `avatars` (`_id: "<accountType>:<id>"`); `account_profiles.avatar_updated_at` (migration 012) versions the URL, so pictures are cached for good and still change at once. They're served with `nosniff`, a sandboxing CSP and `Cross-Origin-Resource-Policy: cross-origin` (the frontend is another origin). `findDisplayNames()` returns `avatar` (a path, or null) next to `nickname`, so chat, community, leaderboards and scoreboards show it. A picture needs a nickname (the profile row) first.

**The profile** is computed on each request from existing data (learn profile, Cyber Range solves, CTF events, certificates, community), read-only, so opening someone's profile never creates data for them. Privacy (`visibility`): `public` lets every signed-in member open the profile, `squadmates` only members who share a squad with the owner (`chatService.shareASquad`), `private` nobody; a hidden profile returns only nickname, picture and account label, with `private: true` and `reason` (`squadmates` or `private`) so the page can say why; `show_*` hide single sections. The owner always sees everything, plus `hidden` saying what others can't see. Certificates are listed by title, level and date only: the serial (verification page) would reveal the real name.

**Achievements** are defined in `achievements/catalog.js` (validated at startup, like `certifications/tracks.js`). Each reads a number from the stats and unlocks at its `goal` (a number, or a function of the platform, e.g. every CVE challenge). Unlocks are stored in MongoDB `achievements` (`_id: "<profileId>|<achievementId>"`, `unlockedAt`) the first time they're seen: when any profile view or the owner's dashboard (in the background) evaluates them. They're never taken back. Rarity is the share of members (`account_profiles` rows) with the achievement, cached 5 minutes per process. Adding one: a new catalog entry with a new, stable `id`.

Account deletion removes the `account_profiles` row (frees the nickname) and the achievement unlocks.

---

## Certifications (MongoDB)

```text
certifications/tracks.js            tracks and their requirements (source of truth)
services/certificateService.js      progress, claiming, serials, verification, admin list
services/certificateTemplateService.js  CTF event certificate designs (versions, rendering)
utils/certificatePdf.js             dependency-free PDF renderer (standard design, or on a design image)
controllers/certificateController.js
routes/certificateRoutes.js         /api/certificates
```

- Requirements point at real progress: every topic of a learn-path module, a
  solved CTF challenge (flag accepted), or another certificate. Progress is recomputed
  on every request and never stored.
- **CTF Arena event certificates** live in the same collection (`kind: "event"`,
  serial `CTF-XXXX-XXXX-XXXX`, one per account per event). They're claimed with
  `POST /api/ctf/events/:eventId/certificate` once the event score reaches the
  event's minimum, and verify / download like any certificate; `GET
  /api/certificates` lists them under `events` (see ctf/notes.md section 14).
  An event can have its own design (see Admin → CTF event certificate designs):
  the certificate stores the design version it was issued with (`templateId`) and
  its PDF is always printed on that version.
- A learner claims a track once every requirement is met. The server re-checks,
  then issues a serial like `CCSF-4KQ2-8XF1-9MT3`. Claiming is idempotent (a unique
  index allows one certificate per account per track).
- Holder name and track title are copied in at issue time, so a certificate never
  changes afterwards. Resetting a course doesn't remove issued certificates.
  The one exception is account deletion: the certificate is revoked ("Account deleted")
  and the name replaced with "Name removed", so the serial still verifies as revoked.
  It is flagged `accountDeleted`, and reinstating it is refused (409).
- Tracks with `status: "coming_soon"` are listed but can't be claimed. To open one,
  add the content and requirements, then set it to `available`.

```text
GET  /api/certificates                         tracks + progress (signed in)
POST /api/certificates/tracks/:code/claim      { name? } issue the certificate
GET  /api/certificates/:serial/pdf             owner's PDF download
GET  /api/certificates/verify/:serial          public verification (rate limited)
```

---

## Community (MongoDB)

```text
services/communityService.js        posts, comments, likes, reports, highlights, moderation
controllers/communityController.js
routes/communityRoutes.js           /api/community (signed-in members only)
```

Collections: `community_posts`, `community_comments`, `community_likes`, `community_reports`.

- Post kinds: `writeup`, `question`, `announcement` (announcements are for staff,
  recruiters and faculty only).
- Likes and reports store one document per (target, account), so double clicks
  never count twice.
- Report reasons: `spam`, `harassment`, `spoiler`, `off_topic`, `unsafe`, `other`.
  5 open reports from different members hide a post or comment until a moderator
  reviews it. Its author still sees it.
- Up to 5 pinned posts lead the first page of the latest feed.
- Authors are shown by nickname (`findDisplayNames()`), looked up at read time
  because nicknames can change; the login username is never shown. Deleted
  accounts show as `deleted-account`.
- Bodies are plain text (``` fences render as code). The frontend never renders
  HTML from posts.
- Cursor pagination (15 posts / 50 comments), text search, tag filter, and
  latest or most-liked sort.

```text
GET    /api/community/posts?kind=&tag=&q=&sort=latest|top&mine=1&cursor=
POST   /api/community/posts                     { kind, title, body, tags: "sqli, jwt" }
GET    /api/community/posts/:id
PUT    /api/community/posts/:id                 author only
DELETE /api/community/posts/:id                 author only (soft delete)
POST   /api/community/posts/:id/like            DELETE to unlike
POST   /api/community/posts/:id/report          { reason, details? }
GET    /api/community/posts/:id/comments?cursor=
POST   /api/community/posts/:id/comments        { body }
PUT    /api/community/comments/:id              author only
DELETE /api/community/comments/:id              author only
POST   /api/community/comments/:id/report       { reason, details? }
GET    /api/community/highlights                trending tags, top contributors, my stats
```

---

## Groups & chat (MongoDB + Server-Sent Events)

Shown to members as **Squads** (`/squads`; the old `/community/chat` redirects there, keeping `?invite=`). The code and API still say "group".

**Safety** (`services/chatModerationService.js`, `services/ctfIntegrityService.js`; plan and reasoning in `frontend/app/squads/SAFETY_PLAN.md`):

- `POST /api/chat/messages/:id/report { reason, details }`: anyone in the conversation, not their own message; 20 per hour. A copy of the message and ~15 surrounding messages is stored with the report, so deleting it later doesn't remove the evidence. Reasons: `harassment`, `hate`, `sexual`, `spam`, `personal-info`, `cheating`, `other`.
- Every edit and delete first copies the old text to `chat_message_history` (expires after 180 days). Only admins handling a report see it.
- Sanctions (`chat_sanctions`): muted or suspended members can read but not post, react, create squads or open DMs (`assertCanPost`). They get a notice (`chat_notices`, shown in Squads; `POST /api/chat/notices/:id/dismiss`) and a `moderation.updated` stream event. `GET /api/chat/me` includes `moderation`.
- Admin (any admin, `/admin/squads`): `GET /api/admin/squads/reports?status=open|resolved`, `POST /api/admin/squads/messages/:id/resolve { action: dismiss|delete, sanction: none|warn|mute-1h|mute-24h|mute-7d|suspend, note }`, `GET /api/admin/squads/sanctions`, `POST /api/admin/squads/sanctions/:accountType/:id/lift`, `GET /api/admin/squads/log` (every admin action). Admins see reported messages and their context only, never whole chats.
- Posting rules (`assertCanPost`, `assertMessageAllowed`): the current Community Guidelines must be accepted (`POST /api/chat/guidelines/accept`, code `GUIDELINES_REQUIRED`); no posting by players of a live event with `chat_lockdown` (`EVENT_LOCKDOWN`); `moderation/contentRules.js` refuses flags (`CONTENT_FLAG`), blocklisted words (`CONTENT_WORDS`, also squad/channel names and Community), link shorteners (`CONTENT_SHORTENER`) and links from accounts younger than 3 days (`CONTENT_LINK`).
- DMs: `account_profiles.dm_privacy` (Settings). With `everyone`, someone you share no squad with opens a **request** (`chat_dms.status: "request"`): one message until the recipient accepts (`POST /api/chat/dms/:id/accept`) or declines (`/decline`, also blocks). At most 5 new requests a day for new accounts, 20 otherwise. `POST /api/chat/groups/:groupId/members/:uid/block { blocked }` blocks a squadmate; `GET /api/chat/me` returns `blockedUids` (their squad messages are collapsed).
- Shared-flag alerts: after a wrong answer (in the background), if it equals another player's dynamic flag for the same challenge and scope, `ctf_flag_alerts` records both accounts (`GET /api/admin/squads/flag-alerts`, `POST /api/admin/squads/flag-alerts/:id { status: reviewed|dismissed|open, note }`). The submitter only sees "Not the flag". Static-flag challenges can't be checked.

```text
services/chatService.js       groups, channels, DMs, messages, reactions, roles, bans
services/realtime.js          live delivery over SSE (Redis pub/sub when REDIS_URL is set)
controllers/chatController.js
routes/chatRoutes.js          /api/chat (signed-in members only)
```

- Groups are public (discoverable) or private (invite link only). Each starts with `#general`.
- Roles: owner > moderator > member. Moderators manage channels, invites, kicks
  and bans. The owner also manages roles and visibility, can transfer ownership,
  and can delete the group.
- Messages: replies, 8 fixed reactions, `@mentions`, ``` code blocks, edit/delete
  (moderators can delete any message in their group), shared community posts.
- Direct messages between any two members, started by nickname
  (`POST /api/chat/dms { nickname }`), subject to the recipient's `dm_privacy`
  (see Safety above). Either side can block.
- Unread counts per channel and DM, typing indicators, online presence.
- Members are shown by `uid` (a one-way hash), never by account id.
- Limits: 10 owned / 100 joined groups per account, 2000 members and 30 channels
  per group, 2000-character messages, plus per-account rate limits.

Collections: `chat_groups`, `chat_members`, `chat_bans`, `chat_channels`,
`chat_dms`, `chat_messages`, `chat_reads`, `chat_blocks`; for safety,
`chat_reports`, `chat_message_history`, `chat_sanctions`, `chat_notices` and
`chat_moderation_log` (the admin audit log, which also records Community
moderation and picture removals).

```text
GET  /api/chat/stream                                   SSE event stream
GET  /api/chat/me
POST /api/chat/groups            GET /api/chat/groups/discover
GET|PUT|DELETE /api/chat/groups/:groupId
POST /api/chat/groups/:groupId/{join,leave,invite/reset}
GET  /api/chat/invites/:code     POST /api/chat/invites/:code/join
GET  /api/chat/groups/:groupId/members
PUT  /api/chat/groups/:groupId/members/:uid/role
POST /api/chat/groups/:groupId/members/:uid/{transfer,kick,ban}
GET  /api/chat/groups/:groupId/bans      DELETE /api/chat/groups/:groupId/bans/:uid
POST /api/chat/groups/:groupId/channels  PUT|DELETE /api/chat/channels/:channelId
POST /api/chat/dms               GET /api/chat/dms/:dmId
POST|DELETE /api/chat/dms/:dmId/block
GET|POST /api/chat/rooms/:roomType/:roomId/messages
POST /api/chat/rooms/:roomType/:roomId/{read,typing}
PUT|DELETE /api/chat/messages/:messageId
POST /api/chat/messages/:messageId/reactions
```

**Running several instances:** set `REDIS_URL` so events reach users connected
to any instance. Online status is shared too: each instance records its online
accounts in Redis (`presence:<accountKey>`, refreshed every heartbeat, expiring
75 s after an instance stops refreshing). Reverse proxies must not
buffer `/api/chat/stream` (the response sets `X-Accel-Buffering: no` for nginx)
and need a read timeout above 30 s (the stream sends a heartbeat every 25 s).

---

## Admin (PostgreSQL via Prisma)

```text
controllers/admin/adminLoginController.js, verifyAdminLoginOtpController.js, adminLogoutController.js
controllers/admin/adminManagementController.js     create admins, 48-hour password setup
controllers/admin/adminUsersController.js          user management + CSV export
controllers/admin/adminOrganizationsController.js  organizations, suspended members
controllers/admin/adminModerationController.js     community moderation, certificates
controllers/admin/adminSquadsController.js         Squads safety: reports, sanctions, flag alerts, audit log
controllers/admin/adminCtfController.js            CTF Arena events
controllers/admin/adminCertificateTemplateController.js  CTF event certificate designs
services/adminOverviewService.js                   the platform overview (GET /api/admin/overview)
Middleware/adminAuthMiddleware.js                  adminProtect, requireSuperiorAdmin
../postman/                                        Postman collection + local environment (repo root)
```

Admins are separate accounts in the `admins` table with roles `admin` and
`superior_admin`.

- **First admin:** `npm run create-admin` (see Run). Make it a `superior_admin`.
- **More admins:** a superior admin calls `POST /api/admin/create`. The new admin
  gets an email link (valid 48 hours) to set a password (`POST /api/admin/set-password`).
- **Login:** password, then a 6-digit OTP by email, using the same OTP service
  as learners (`services/loginOtpService.js`). The login response returns a
  `loginToken`; send it back with the code. The code is stored hashed, expires
  after 5 minutes, allows 5 attempts and works once. Success sets the
  `ct_admin_session` cookie (learners' `ct_session` is left alone). `adminProtect`
  accepts that cookie (with the CSRF header) or a `Bearer` token. Logout clears
  only `ct_admin_session` and revokes all of that admin's sessions.
- **Permissions:** user and organization management and admin creation need
  `superior_admin`. Moderation and certificates are open to any admin.

```text
POST /api/admin/login                         { emailOrUsername, password }  → { loginToken }
POST /api/admin/verify-login-otp              { loginToken, otp }
POST /api/admin/logout
POST /api/admin/create                        { email, name, adminRole }       superior_admin
POST /api/admin/set-password                  { token, password }              from the setup email

All user and organization routes need superior_admin:

DELETE /api/admin/users/:id also deletes the account's lab progress and its MongoDB data
(services/accountDataService.js): learn progress, community and chat activity; owned
groups pass to a moderator or member; certificates are revoked and the name removed.

GET    /api/admin/users?...                   list (filter, sort, paginate)
GET    /api/admin/users/export                CSV download
GET    /api/admin/users/:id
POST   /api/admin/users
PUT|PATCH /api/admin/users/:id
DELETE /api/admin/users/:id
PATCH  /api/admin/users/:id/2fa
POST   /api/admin/users/:id/reset-password

GET|POST /api/admin/organizations                     list (stats, filters, sort, pages; each with members and
                                                     event_count = its private CTF events) / create
GET|PUT|PATCH|DELETE /api/admin/organizations/:id     detail (breakdown by role, member_status, events) / edit /
                                                     delete (refused while it has members or private CTF events)
GET    /api/admin/organizations/:id/members?search=&role=&page=   its accounts, 20 per page

Members: a college's are organisation accounts with its organization_id or (older
accounts) its exact name as college_name; a company's are professionals with its exact
name as company_name (case-insensitive). Deactivating sets its active members inactive
and signs them out; reactivating restores exactly those. Organization changes are also
written to the shared admin audit log (organization.created / updated / deleted).
```

Platform overview (any admin; counts and nicknames only, no usernames or emails):

```text
GET  /api/admin/overview?tz=<getTimezoneOffset()>   members by type, active this week, 14-day signups and
                                                    topics completed, Community/Squads reports and alerts,
                                                    certificates, CTF solves and events, recent events (new
                                                    accounts and squads, events going live, posts, reports),
                                                    health checks (services/adminOverviewService.js)
```

Moderation and certificates (any admin):

```text
GET  /api/admin/community/queue                       reported posts and comments (with the author's private username)
GET  /api/admin/community/posts?status=&kind=&q=&page= every post, any status, full text (admin page "All posts")
GET  /api/admin/community/stats                       visible / hidden / removed posts, comments, open reports
POST /api/admin/community/posts/:id/moderate          { action: remove|restore|dismiss|pin|unpin }
POST /api/admin/community/comments/:id/moderate       { action: remove|restore|dismiss }
POST /api/admin/community/announcements               { title, body, tags, pinned: "true"? }
DELETE /api/admin/users/:id/avatar?accountType=...    remove a profile picture (buttons on the Community and Squads safety pages)
GET  /api/admin/certificates?status=&kind=track|event&track=&q=&page=   q: serial, printed name or nickname;
                                                      returns stats and filter options too
GET  /api/admin/certificates/:serial                 one certificate: holder (nickname, username), revoked by
GET  /api/admin/certificates/:serial/pdf             the PDF exactly as the holder gets it (valid ones only)
POST /api/admin/certificates/:serial/revoke           { reason }   (audit log: certificate.revoke)
POST /api/admin/certificates/:serial/reinstate                     (audit log: certificate.reinstate)
```

CTF event certificate designs (any admin; services/certificateTemplateService.js):

```text
GET    /api/admin/ctf/events/:id/certificate-template           { template | null, defaultLayout }
PUT    /api/admin/ctf/events/:id/certificate-template           { image?: JPEG data URL (≤ 2.5 MB), layout: JSON string }
DELETE /api/admin/ctf/events/:id/certificate-template           back to the standard design
GET    /api/admin/ctf/events/:id/certificate-template/image     the current design
POST   /api/admin/ctf/events/:id/certificate-template/preview   { image?, layout } -> sample PDF
```

The design is a landscape A4 JPEG (the browser converts the upload) stored in MongoDB
`ctf_certificate_templates`; the layout places name, event title, score, date and serial
(name and serial always printed). Every save is a new version; a certificate keeps the
version it was issued with (`certificates.templateId`), so later changes never alter issued
certificates. These two routes accept bodies up to 3.6 MB (server.js); everything else
keeps the 100 KB limit.

```text
```

The frontend's admin portal uses this API for `/admin` (overview), `/admin/login`, `/admin/users`,
`/admin/organizations`, `/admin/certificates`, `/admin/community`, `/admin/squads` and `/admin/ctf` (`frontend/lib/admin.ts`); the
other admin pages are still static. To call any admin endpoint directly, use the
Postman collection in `postman/` at the repo root (`../postman/` from here). It covers
admin login, OTP and logout, admin creation and set-password, users, organizations,
moderation and certificates, and a few learner endpoints (colleges, CTF Arena,
profile). Squads safety and CTF event admin routes aren't in it.

---

## Prisma & migrations

PostgreSQL access goes through Prisma, except `scripts/createAdmin.js`,
`scripts/migrate.js`, `scripts/doctor.js` and the health checks, which use raw `pg`.
Both connect with the same `DATABASE_URL` (`config/databaseUrl.js`).

```text
prisma/contract.prisma    schema
prisma/contract.json      generated contract
prisma/db.mjs             Prisma client used by the services
prisma.config.ts
```

How the schema is kept. **The migrations are the source of truth:**

- `database/migrations/` holds numbered SQL files, starting with `000_baseline.sql`
  (the full schema as of migration 007). Every database is built by running them in
  order from empty (`npm run db:setup`), so every database is built the same way.
  `db:migrate` records each file in `schema_migrations`; the server refuses to start
  while any is pending. See [`database/migrations/README.md`](database/migrations/README.md).
  To read the whole current schema, dump it:
  `docker exec cybersecurity-postgres pg_dump -U cyberuser -d cybersecurity_db --schema-only`.
- `prisma/contract.prisma` describes the same schema for the ORM, column for column:
  types, nullability, indexes, unique and check constraints (under their real
  database names).
- `database/schema.sql` and the old Prisma migration history were deleted (Nov 18):
  they were extra ways to build a database, and the databases they built differed.

### The database must match the contract (`npm run db:check`)

`npm run db:check` compares the live database with `prisma/contract.prisma` using
Prisma's own `prisma db verify --schema-only --strict` and prints one line per
difference, for example:

```text
[CONTRACT] The database and prisma/contract.prisma disagree (1):
  - users.created_at (column): type: contract.prisma says timestamptz, the database has timestamp
```

The same check runs:

- **at backend startup**: drift stops the server with that message (if the check
  itself can't run, or the database only has extra leftover elements, it only warns);
- **in `npm run db:setup`** and **`npm run doctor`**;
- **on every push to `Learn` / `main`** (`.github/workflows/checks.yml`): GitHub
  builds a new database with `npm run db:setup`, runs `db:check`, and fails if
  `contract.json` / `contract.d.ts` weren't regenerated.

### Changing the database schema

All in the same commit:

1. Add the next numbered file in `database/migrations/` (safe to re-run, see its README).
   Never edit one that has been pushed, including `000_baseline.sql`.
2. Make the same change in `prisma/contract.prisma`, then `npx prisma contract emit`.
   Timestamps are always `Timestamptz` (the database uses `timestamptz`).
3. `npm run db:setup` must end with ✅. To be sure a new database gets it too:
   `npm run db:reset`, which must also end with ✅.

### Times in code: `utils/dbTime.js`

Prisma reads and writes `timestamptz` columns as `Temporal.Instant` (an exact moment
in UTC). Use the helpers instead of building time values yourself:

```js
const { now, fromNow, toMillis, toIso } = require("../utils/dbTime");

await db.orm.public.Users.where((u) => u.id.eq(id)).update({ updatedAt: now() });
const expiresAt = fromNow(30 * 60 * 1000);           // 30 minutes from now
if (toMillis(record.expiresAt) <= Date.now()) { ... } // expiry check
res.json({ created_at: toIso(user.createdAt) });       // "2026-11-18T07:38:55.436Z"
```

`dbTime.js` also installs the Temporal polyfill (Node 24 has none) before the first
query. Don't add another polyfill or a hand-made `{ [Symbol.toStringTag]: ... }` object.

---

## Troubleshooting

Find the message from your terminal in the first column.

| Message | Cause | Fix |
| --- | --- | --- |
| `npm error Missing script: "dev"` / `"db:setup"` / `"doctor"` | old `package.json` | `git pull` |
| `Error: Cannot find module 'bcrypt'` | the code switched from `bcryptjs` to the native `bcrypt` (Nov 25) and your `node_modules` predates it | `npm install` in `backend/` |
| `[CONFIG] X is not set` / `is still the placeholder` | `backend/.env` is missing a value | set it in `backend/.env` (see `.env.example`) |
| `[CONFIG] JWT_SECRET must be a random value of at least 32 characters` | missing or too short | generate one with the command in the message |
| `[DATABASE] Postgres not reachable on localhost:5433` | Postgres container not running | `docker compose up -d` (Docker Desktop must be running) |
| `[DATABASE] Wrong Postgres user or password` | the Postgres volume was created with a different password than `.env` | use the password the volume was created with (ask the team), or delete the volume (`docker compose down` then `docker volume rm backend_postgres_data`) **only if you don't need its data** |
| `[DATABASE] Database ... doesn't exist` | `DB_NAME` differs from the volume's database | fix `DB_NAME`, or recreate the volume as above |
| `[SCHEMA] Database is behind the code (not applied: ...)` | database older than the code | `npm run db:setup` |
| `[CONTRACT] The database and prisma/contract.prisma disagree (...)` / `... doesn't describe: <name>` | the database differs from the contract (each line says how), usually an older local database | `npm run db:setup`, and say yes to the rebuild. Changed the schema yourself? Make the migration and `contract.prisma` agree (see [Changing the database schema](#changing-the-database-schema)) |
| `[SCHEMA] A migration failed` (from `db:setup`) | a local database too old or odd for the migrations | say yes to the rebuild it offers (or `npm run db:reset`) |
| `[CONTRACT] Couldn't run the contract check (...)` (warning) | the Prisma CLI couldn't run; the server still starts | `npm install`, then `npm run db:check` to see the full error |
| `RUNTIME.ENCODE_FAILED` … `encodes a Temporal.Instant, but received ...` | code wrote a time value that isn't from `utils/dbTime.js` (e.g. a `Date` or a `PlainDateTime`) | use `now()` / `fromNow()` / `fromDate()` from `utils/dbTime.js` |
| `[SEED] SEED_PASSWORD is not set` | old `.env` | `git pull` (`backend/.env` has it) |
| `[MONGO] MongoDB not reachable` | Mongo container not running, or wrong `MONGO_PORT` | `docker compose up -d`; `docker ps` must show `127.0.0.1:27018->27017` |
| `[MONGO] MongoDB rejected the login` | `MONGO_*` passwords differ from the ones the `mongo_data` volume was created with | if you have no Mongo data to keep: `docker compose rm -sf mongo`, `docker volume rm backend_mongo_data`, `docker compose up -d` |
| `[EMAIL] Gmail login failed` (warning) | Gmail app password wrong or revoked | new app password in `SMTP_PASS` |
| `[EMAIL] Couldn't reach Gmail's SMTP server` (warning) | no internet, firewall, or a slow network. On some networks Gmail is just slow to answer the check, and emails still go out | check the connection; run `npm run doctor` again |
| Verification / reset email never arrives, but login codes do | company mail filters can delay (sometimes by many minutes) or block emails with `http://localhost` links; Gmail itself also takes longer to accept them | locally, the backend also prints each such link: look for `[EMAIL] ... Local link` in the backend terminal and open it |
| `[CONFIG] REDIS_URL is not set, but API_INSTANCES is ...` | several processes started without Redis | `docker compose --profile cluster up -d`, then `REDIS_URL=redis://localhost:6380` in `backend/.env` |
| `[REDIS] Can't reach Redis at ...` | `REDIS_URL` is set but Redis isn't running | `docker compose --profile cluster up -d`; or remove `REDIS_URL` to run a single process without it |
| `'pm2' is not recognized` / `pm2: command not found` | pm2 isn't installed | `npm install -g pm2@7.0.4` |
| `[PORT] 5001 is in use` | a backend is already running | close the other terminal, or `Get-NetTCPConnection -LocalPort 5001 -State Listen` then `Stop-Process -Id <pid>` |
| startup error thrown from `certifications/tracks.js` (`validateTracks`) | `certifications/tracks.js` points at content that doesn't exist | fix the requirement or set the track to `coming_soon` |

Changes to `.env` need a restart (`Ctrl+C`, then `npm run dev`); `--watch` only
reloads on code changes.

---

## API route map

| Mount | Router | Auth |
| --- | --- | --- |
| `/api/auth` | `authRoutes.js` | public (rate limited) |
| `/api/user` | `userRoutes.js` | session cookie |
| `/api/colleges` | `collegeRoutes.js` | public |
| `/api/ctf` | `ctfRoutes.js` | session cookie |
| `/api/learn` | `learnRoutes.js` | session cookie |
| `/api/dashboard` | `dashboardRoutes.js` | session cookie |
| `/api/leaderboard` | `leaderboardRoutes.js` | session cookie |
| `/api/profile` | `profileRoutes.js` | session cookie |
| `/api/certificates` | `certificateRoutes.js` | session cookie (`/verify` is public) |
| `/api/community` | `communityRoutes.js` | session cookie |
| `/api/chat` | `chatRoutes.js` | session cookie |
| `/api/admin` | `adminRoutes.js` | admin session (except login, OTP, set-password); rate limited |
| `/api/health` | `server.js` | public (messages hidden when `NODE_ENV=production`) |
| `/` | `server.js` | public; returns a "backend is running" JSON message |

The Postman collection for the admin API is in `postman/` at the repo root.
