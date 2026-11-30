# CyberThulir — Frontend (Next.js)

The web app for CyberThulir: marketing site, learner app, the networking
learn path, community and chat, certificates, and the admin portal.

The UI is ported from the CyberThulir design canvas
(`https://claude.ai/code/artifact/ab0c2d9e-08b0-459d-8094-e183bcb6dcf5`).
Some screens talk to the backend in `../backend`; the others show static content
from the design (see [What is live and what is static](#what-is-live-and-what-is-static)).

## Stack

- Next.js 16 (App Router, static export) · React 19 · TypeScript 5
- Tailwind CSS 3 (tokens in `tailwind.config.ts`); most screen styling is the
  ported design system in `app/globals.css` plus per-feature CSS files
- `next/font/local` — Space Grotesk + Rubik (`app/fonts/`) and Rye for the story
  reader (`components/courses/networking/story/fonts/`). The font files are in the
  repo (SIL Open Font License), so dev and build never download fonts from Google.
  Don't switch back to `next/font/google`: under Turbopack it fails on some machines
  with "Can't resolve '@vercel/turbopack-next/internal/font/google/font'".
  (The 3.3 and 4.1 visualize stylesheets still `@import` Inter and JetBrains Mono
  from Google. The learner's browser loads those, so they don't affect dev or build.)
- `page-flip` for the comic-style story stage. The course map (`CampaignMap.tsx`) and
  the visualize screens are plain React + SVG. `pixi.js` is used only by
  `course-map/CampaignStage.tsx`, an unfinished Pixi campaign map that no page uses
  (see `../TODO.md`).

> Next 16 differs from older versions. Read `AGENTS.md` and the docs in
> `node_modules/next/dist/docs/` before changing framework-level code.

## Run

You need Node.js 24 (see `../.nvmrc`; minimum 20.19 or 22.12), the same as the backend.
Start the backend first (see `../backend/README.md`), then:

```bash
npm install
npm run dev        # http://localhost:10300
```

The API base URL comes from `NEXT_PUBLIC_API_URL` and defaults to
`http://localhost:5001`. To change it, put it in `.env.local`:

```text
NEXT_PUBLIC_API_URL=http://localhost:5001
```

The backend's `FRONTEND_URL` / `CORS_ORIGINS` must include this app's origin,
otherwise the browser blocks the requests.

### Production build

`next.config.mjs` sets `output: 'export'`, so the build is a static site:

```bash
npm run build      # writes ./out
npm start          # serves ./out on http://localhost:10300 (npx serve)
```

Or upload `./out` to any static host (e.g. Netlify). `npm start` needs a build
first. For day-to-day work, use `npm run dev`.
`NEXT_PUBLIC_API_URL` is baked in at build time, so set it before building.

## Talking to the backend

Signed-in API calls go through `apiFetch()` in `lib/auth.ts`:

- `credentials: "include"` sends the httpOnly `ct_session` cookie. The frontend
  never sees the token.
- Every `apiFetch()` request carries `X-CSRF-Protection: 1`, which the backend
  requires on state-changing requests that use the cookie.
- The pre-login auth screens (login, OTP, resend OTP, signup, forgot password,
  reset password) call `fetch()` directly, as do public certificate verification
  (`verifyCertificate` in `lib/certificates.ts`), the dev health banner, and the
  chat event stream (`EventSource` in `lib/chat.ts`).
- `localStorage["user"]` stores display info only (username, email, account
  type). It is not a credential.
- Errors: if the request can't be sent at all, the UI shows
  `UNREACHABLE_MESSAGE` ("Backend not running at <API_BASE>"). A failed
  response is turned into a message by `apiErrorMessage()`: the backend's
  `message`, plus its `code` in brackets when there is one (e.g.
  `[SCHEMA_OUTDATED]`); a 5xx without a message says "Server error (HTTP 500).
  Check the backend terminal for details." Use these two helpers in new API code.

**Dev health banner.** In `npm run dev`, `components/DevHealthBanner.tsx`
(mounted in `app/layout.tsx`) calls `GET /api/health` once per page load and,
if anything is red (Postgres, schema, MongoDB, email) or the backend is down,
shows a small dismissible box in the bottom-right corner ("Dev check: backend
problems") with the backend's message. It renders nothing when all checks pass
or the backend has no `/api/health` (404), shows "Health check failed (HTTP n)"
for other errors without details, and is left out of production builds. On a slow network the email check can time out ("Couldn't reach Gmail's
SMTP server") even though emails still send; close the box with ×.

| Client | Backend API | Used by |
| --- | --- | --- |
| `components/screens/LoginScreen.tsx` | `/api/auth/login`, `verify-login-otp`, `resend-login-otp` | `/login` |
| `components/screens/SignupScreen.tsx` | `/api/auth/signup` | `/signup` |
| `components/screens/ForgotPasswordScreen.tsx` | `/api/auth/forgot-password` | `/forgot-password` |
| `app/reset-password/page.tsx` | `/api/auth/reset-password` | `/reset-password` |
| `lib/auth.ts` | `/api/auth/logout` | logout |
| `components/screens/SettingsScreen.tsx` | `/api/user/profile` | `/settings` |
| `components/screens/SignupScreen.tsx` | `/api/colleges` | signup college dropdown |
| `lib/learn.ts` | `/api/learn` | `/learn/modules/networking/**`, XP/streak in the app top bar |
| `lib/certificates.ts` | `/api/certificates` | `/certificates`, `/verify` |
| `lib/community.ts` | `/api/community` | `/community` |
| `lib/chat.ts` | `/api/chat` (+ SSE stream) | `/squads` (old `/community/chat` redirects) |
| `lib/dashboard.ts` | `/api/dashboard` | `/dashboard` |
| `lib/leaderboard.ts` | `/api/leaderboard` | `/leaderboard` |
| `lib/profile.ts` | `/api/profile` | `/profile`, `/settings` (nickname, privacy, picture), avatars everywhere |
| `lib/arena.ts` (types + helpers), `components/arena/`, `RangeScreen`, `CtfArenaScreen` | `/api/ctf` | `/range`, `/ctf`, `/ctf/event`, `/arena/play` |
| `lib/admin.ts` (`adminApi()`) | `/api/admin` | `/admin`, `/admin/login`, `/admin/users`, `/admin/organizations`, `/admin/certificates`, `/admin/community`, `/admin/squads`, `/admin/ctf` (+ `/admin/ctf/certificate`) |

The backend owns every rule: unlocks, XP, certificate eligibility and
moderation. The frontend only displays what the backend returns.

## Routes

| Area | Routes |
| --- | --- |
| Marketing | `/`  `/courses`  `/courses/ccsf` |
| Auth | `/login`  `/signup`  `/forgot-password`  `/reset-password` |
| Learner app | `/dashboard`  `/learn`  `/range`  `/ctf`  `/red-vs-blue`  `/leaderboard`  `/certificates`  `/community`  `/squads`  `/guidelines`  `/profile`  `/settings` |
| Learn path (networking) | `/learn/modules/networking` (course outline and campaign map), `/learn/modules/networking/lesson?topic=2-1&stage=visualize` (every topic and stage, 1.1 included) |
| Cyber Range + CTF Arena | `/range` (the challenge library, `RangeScreen`), `/ctf` (limited-time events, `CtfArenaScreen`), `/ctf/event?id=<id>` (one event: challenges, progress, scoreboard) and `/arena/play?c=<slug>[&event=<id>]` (one page plays every challenge, in the Range or an event: `components/arena/`, own screens in `arena/registry.ts`, e.g. the NexaCorp recon challenges; old `/learn/lab-nexacorp-*` links redirect). Calls `/api/ctf`; see `backend/ctf/notes.md` |
| Public | `/verify?serial=...` (certificate verification) |
| Players (static design) | `/lesson`  `/lab` |
| Admin portal | `/admin` + `/admin/{users, participants, exam-attempts, labs, range, ctf, cert-tracks, submissions, certificates, community, squads, live-events, organizations, releases, design}`; `/admin/organizations/view?id=<id>` (one organization in full); `/admin/certificates/view?serial=<serial>` (one certificate: PDF, revoke, reinstate); `/admin/ctf/certificate?id=<event id>` (the event's certificate design editor); `/admin/login` (password + emailed code, sets the admin session cookie) |

## What is live and what is static

**Connected to the backend:** auth, settings, the signup college list, the
networking learn path (`/learn/modules/networking/**`), the XP/streak in the app
top bar, `/dashboard`, `/leaderboard`, `/profile`, certificates and `/verify`,
community, Squads (`/squads`), the Cyber Range (`/range`), the CTF Arena (`/ctf`,
`/ctf/event`) and challenges (`/arena/play`). In the admin portal: `/admin` (overview: members, activity, reports, certificates, CTF, system health), `/admin/login`,
`/admin/users` and `/admin/organizations` (superior admins only; each organization
opens on its own page, `/admin/organizations/view?id=<id>`, and a member in its list opens on the Users page via `/admin/users?open=<id>&table=<table>`), `/admin/community` (moderation queue, all
posts, announcements), `/admin/squads` (Squads safety: reports, sanctions, flag
alerts, audit log), `/admin/certificates` (every issued certificate; revoke, reinstate,
PDF) and `/admin/ctf` (CTF Arena events and their certificate designs), all through `lib/admin.ts`
(`adminApi()`, which sends a signed-out admin to `/admin/login`).

**Static content from the design (no API calls):** marketing pages, `/learn`
(the subjects overview), `/lesson`, `/lab`, and the rest of the
admin portal (e.g. cert tracks, labs, submissions).

**Preview on sample data:** `/red-vs-blue` (`RedVsBlueScreen`). The season,
standings, player cards and stats come from `lib/redVsBlue.ts` (marked
`PREVIEW`; the page says so). Only the pinned "You" row is real: it reads the
nickname and picture from `/api/profile/me`. Matches aren't built yet; the
agreed design (fixed Red / Blue roles, role MCQs, a 10-minute live round) is in
`backend/ctf/notes.md` section 17. When a backend exists, replace the sample
exports with an API client that returns the same shapes and set `PREVIEW` to
`false`. For the admin APIs those pages
don't use yet, use the Postman collection in `../postman/` (see the backend
README's Admin section).

### Learn-path content status

Every topic goes through the same stages, in order:
**story → concept → visualize → game → quiz → done** (completion). Each one is
saved on the server and earns XP; a stage can't be skipped. The list is `STAGES`
in `lib/learn.ts`, matching `backend/learn/curriculum.js`.

Where each topic's screens come from:

- Every topic, 1.1 included, goes through one page, `lesson?topic=<id>&stage=<stage>`
  (`lesson/LessonScreen.tsx`). It loads the course, shows the lock screen until the
  learner has reached that topic and stage, then renders the screen registered for
  it in **`components/courses/networking/registry.ts`**, or the generic stage card.
  It accepts topic ids written as `2-1`, `2.1` or `2 1`.
- Links to a stage always come from `stageHref()` in `lib/learn.ts`, never typed in.
- Story comic panels are listed in `components/courses/networking/story/stories.ts`;
  the images themselves live in `public/story/<topic>/` (e.g. `public/story/2-1/`).

Where to put a topic's files (the course folder mirrors the curriculum):

```
components/courses/networking/
  registry.ts    which topics have built Concept / Visualize / Game / Quiz screens (one line each)
  shared/        StepTracker, StageContinue, topicScreen.ts (TopicScreenProps),
                 concept-kit.tsx + concept.css, visualize.css (shared console layout)
  course-map/    CourseOutlineScreen, CampaignMap and their CSS
  lesson/        LessonScreen (lesson player), CompletionScreen
  story/         StoryScreen, stories.ts, StudyBackdrop, comic.css, vintage.css
  module-1/1-1-what-is-a-network/   ConceptScreen, VisualizeScreen, GameScreen, QuizScreen
  module-1/1-2-internet/            InternetConceptScreen, InternetVisualizeScreen
  module-1/1-3-data/                DataConceptScreen, DataVisualizeScreen
  module-2/2-1-packets/             PacketsConceptScreen, VisualizeScreen21
  module-2/2-2-protocols/           ProtocolConceptScreen, VisualizeScreen22
  module-2/2-3-client-server-p2p/   ArchitectureConceptScreen, VisualizeScreen23
  module-2/2-4-bandwidth-latency/   VisualizeScreen24
  module-2/2-5-unicast-broadcast/   VisualizeScreen25
  module-3/3-1-network-types/       VisualizeScreen31
  module-3/3-2-topologies/          VisualizeScreen32
  module-3/3-3-modem-router-ap/     VisualizeScreen33
  module-3/3-4-frames/              ConceptScreen, visualizeScreen
  module-3/3-5-signal-make-it/      ConceptScreen, visualizeScreen
  module-4/4-1-osi-model/           VisualizeScreen41
  module-4/4-2-tcp-ip-model/        VisualizeScreen42
  module-4/4-3-encapsulation/       VisualizeScreen43
  module-5/5-1-address/             ConceptScreen, visualizeScreen
  module-5/5-2-address-lead/        ConceptScreen, visualizeScreen
  module-5/5-3-versions-get-through/  ConceptScreen, visualizeScreen
  module-5/5-4-behind-public-address/ ConceptScreen, visualizeScreen
  module-5/5-5-network-into-subnets/  ConceptScreen, visualizeScreen
  module-6/6-1-program-gets-packet/   ConceptScreen, visualizeScreen
  module-6/6-2-reliable-or-fast/      ConceptScreen, visualizeScreen
  module-6/6-3-three-segments/        ConceptScreen, visualizeScreen
  module-6/6-4-open-close-filtered-ports/  ConceptScreen, visualizeScreen
  module-7/7-1-switch/              VisualizeScreen71
  module-7/7-2-arp/                 VisualizeScreen72
  module-7/7-3-routing/             VisualizeScreen73
  module-7/7-4-inside-outside/      VisualizeScreen74
  module-8/8-1-answers-broadcast/   ConceptScreen, visualizeScreen
  module-8/8-2-follow-name-to-address/  ConceptScreen, visualizeScreen
  module-8/8-3-read-login/          ConceptScreen, visualizeScreen
  module-8/8-4-network-joining/     ConceptScreen, visualizeScreen
  module-8/8-5-web-visit/           ConceptScreen, visualizeScreen
  module-9/9-1-firewall/            VisualizeScreen91
  module-9/9-2-vpns/                VisualizeScreen92
  module-9/9-3-ids-ips-waf/         VisualizeScreen93
  module-9/9-4-common-attacks/      VisualizeScreen94
  module-9/9-5-network-commands/    VisualizeScreen95
```

#### Adding a topic's screen

1. Put it in its own folder, `module-N/N-M-<short-name>/`, with its CSS scoped
   under a `.vzNM` root class (all CSS is global).
2. Make the screen take `TopicScreenProps` (`shared/topicScreen.ts`) and use them,
   never typed-in values:
   ```tsx
   export function VisualizeScreen35({ topicId, continueHref, tracker }: TopicScreenProps) {
     // <StepTracker current="visualize" progressPct={40} label={tracker.label} exitHref={tracker.exitHref} xp={tracker.xp} />
     // Back:     <Link href={stageHref({ id: topicId }, "concept")}>
     // Continue: <StageContinue topicId={topicId} stage="visualize" href={continueHref}>
   }
   ```
3. Add one line to `registry.ts`:
   `"3-5": { visualize: lazy(() => import("./module-3/3-5-cables/VisualizeScreen35").then((m) => m.VisualizeScreen35)) },`
   That's the only shared file to touch. Don't add a route under `app/`, a redirect
   in `LessonScreen.tsx` or a case in `stageHref()`. `npx tsc --noEmit` fails if
   the screen doesn't accept `TopicScreenProps`.

Code shared by several topics goes in `shared/`. Images can't go in these
folders: Next.js only serves files from `public/`, so story art goes in
`public/story/<topic>/`.

In `npm run dev` the locks are off (learn preview: `NEXT_PUBLIC_LEARN_PREVIEW=1`
in `.env.development`), so any topic's screens can be checked without playing
through the course; production builds keep them. Details and how to remove it:
`components/courses/notes.md`.

The lock screen is only for the learner's convenience: the backend decides what
counts. It refuses to save a stage of a locked topic or a stage out of order, and
it computes all XP itself, so nothing a learner does in the browser can unlock or
earn anything.

| Topic | Story | Concept | Visualize | Game | Quiz |
| --- | --- | --- | --- | --- | --- |
| 1.1 | ✅ `StoryScreen` | ✅ `ConceptScreen` | ✅ `VisualizeScreen` | ✅ `GameScreen` | ✅ `QuizScreen` |
| 1.2 | ✅ `StoryScreen` | ✅ `InternetConceptScreen` | ✅ `InternetVisualizeScreen` | — | — |
| 1.3 | — | ✅ `DataConceptScreen` | ✅ `DataVisualizeScreen` | — | — |
| 2.1 | ✅ `StoryScreen` | ✅ `PacketsConceptScreen` | ✅ `VisualizeScreen21` | — | — |
| 2.2 | ✅ `StoryScreen` | ✅ `ProtocolConceptScreen` | ✅ `VisualizeScreen22` | — | — |
| 2.3 | — | ✅ `ArchitectureConceptScreen` | ✅ `VisualizeScreen23` | — | — |
| 2.4 | — | — | ✅ `VisualizeScreen24` | — | — |
| 2.5 | — | — | ✅ `VisualizeScreen25` | — | — |
| 3.1 | — | — | ✅ `VisualizeScreen31` | — | — |
| 3.2 | — | — | ✅ `VisualizeScreen32` | — | — |
| 3.3 | — | — | ✅ `VisualizeScreen33` | — | — |
| 3.4 | — | ✅ `ConceptScreen` | ✅ `visualizeScreen` | — | — |
| 3.5 | — | ✅ `ConceptScreen` | ✅ `visualizeScreen` | — | — |
| 4.1 | — | — | ✅ `VisualizeScreen41` | — | — |
| 4.2 | — | — | ✅ `VisualizeScreen42` | — | — |
| 4.3 | — | — | ✅ `VisualizeScreen43` | — | — |
| 5.1–5.5 | — | ✅ `ConceptScreen` | ✅ `visualizeScreen` | — | — |
| 6.1–6.4 | — | ✅ `ConceptScreen` | ✅ `visualizeScreen` | — | — |
| 7.1–7.4 | — | — | ✅ `VisualizeScreen71`–`74` | — | — |
| 8.1–8.5 | — | ✅ `ConceptScreen` | ✅ `visualizeScreen` | — | — |
| 9.1–9.5 | — | — | ✅ `VisualizeScreen91`–`95` | — | — |

— means the generic stage card: the topic's title, description and a prompt for
that stage, with a button that completes the stage (it still earns XP and unlocks
the next stage). Topics not in the table use that card for every stage.
The curriculum itself (9 modules, 40 topics) is defined in the backend:
`backend/learn/curriculum.js`.

### Visualize screens: layout

**Topics 1.1 and 1.3 share one layout**, the light "network console" in
`components/courses/networking/shared/visualize.css` (classes `.vz-*`). Use it as the
template for new visualize screens, so they look the same:

- header (kicker, title, one-line intro), then a canvas card with a toolbar
  (`.vz-seg` toggles, `.vz-icbtn` pause, live pill, counter), an SVG scene with
  device tiles and the blue router hub, and a step row under it (`.vz-steps`)
- a 340px side panel: inspector fields (`.vz-fields`), a dark log (`.vz-term`)
  and a tip box (`.vz-note`)
- a footer with **Back to Concept** and **Continue to Game** (`StageContinue`)

Put only a topic's extras in its own CSS file, scoped under its own class (see
`viz13.css`, scoped `.vz13`, for 1.3: byte strip, byte chips, interceptor tap,
message/key form, scrollable log). The other visualize screens have their own
layouts: 1.2 uses `viz12.css`; 2.1–2.5, 3.1–3.3, 4.1 and 4.2 (`VisualizeScreen21`–`25`,
`VisualizeScreen31`–`33`, `VisualizeScreen41`, `VisualizeScreen42`) are self-contained
components, each with its own CSS file (`visualize21.css` … `visualize42.css`; 4.2's is
4.1's layout under `.vz42`, plus its packet-capture list). Their **Continue** button stays
disabled until every task on the screen is done (`StageContinue`'s `disabled` prop). 3.4, 3.5 and 5.1–5.5
(`visualizeScreen.tsx`) each have a `visualize.css` scoped under `.vz34`, `.vz35`,
`.vz51` … `.vz55`; 6.1–6.4 and 8.1–8.5 follow the same pattern (`.vz61-sim` …
`.vz85-sim`). 7.1–7.4 and 9.1–9.5 (`VisualizeScreen71`–`74`, `91`–`95`) are
self-contained like 2.1, each with its own `visualizeNM.css` under `.vz71` … `.vz95`. Whatever the layout, every screen takes `TopicScreenProps` and gets
its header values and Continue link from them (see "Adding a topic's screen"). Scope every rule in a topic's
CSS to that topic: start it with the topic's root class (`.vz41 .row`, not `.row`) or use
an id unique to the topic (`svg#vz41-map`), and prefix `:root` variables (`--vz41-ink`).
All CSS is global in Next.js and stays loaded after navigating, so an unscoped `.tag` or
`.row` restyles other pages.

## Project layout

```
app/
  layout.tsx              root: fonts, <AmbientBg>, <IconSprite>, <DevHealthBanner>, metadata
  globals.css             the ported design system + responsive layer
  **/page.tsx             thin route wrappers (chrome + <XScreen/>)
components/
  screens/*Screen.tsx     one component per design artboard
  courses/networking/     the networking course, by module and topic; registry.ts lists
                          each topic's screens (see "Where to put a topic's files" above)
  dashboard/  landing/    dashboard widgets and landing-page art
  arena/                  Cyber Range / CTF Arena player, event screens, per-challenge screens
  profile/  leaderboard/  public profile + its settings, leaderboard styles
  red-vs-blue/            rvb.css (every rule under .rvb), PatternAvatar (generated avatars)
  admin/                  AdminLoginScreen; orgShared.tsx (helpers for the organization pages)
  UserAvatar.tsx          a member's profile picture, or a coloured placeholder
  MarketingChrome.tsx     marketing header/footer (mobile drawer)
  AppShell.tsx            learner sidebar + top bar (off-canvas drawer < 1024px)
  AdminShell.tsx          admin grouped sidebar + breadcrumb bar
  OtpInput.tsx            6-digit OTP input used by login
  DevHealthBanner.tsx     dev-only backend health box (see above)
  LinkPending.tsx         spinner shown while a link navigates
  Icon.tsx, IconSprite.tsx  single <svg><symbol> sprite
  AmbientBg.tsx           background blobs + dotted grid
lib/
  auth.ts                 API_BASE, apiFetch(), stored display user
  learn.ts  certificates.ts  community.ts  chat.ts   typed API clients
  dashboard.ts  leaderboard.ts  profile.ts           typed API clients
  arena.ts                types and links for /api/ctf (Range, events, challenges)
  redVsBlue.ts            Red vs Blue preview data: season, tiers, standings, modes, player detail
  admin.ts                adminApi(), adminDownload() (PDFs), stored admin, admin login redirect
  certificateTemplate.ts  CTF certificate designs: field layout types, sample texts, image → A4 JPEG
  validation.ts           shared form validation
  profileOptions.ts       signup/settings select options
  campaignStory.ts        story data for the unused CampaignStage
  style.ts                s(): parses an inline CSS string into a React style object
  nav.ts                  APP_NAV / ADMIN_NAV / MKT_LINKS
types/                    page-flip.d.ts
design/                   design references (not part of the build)
scripts/build-campaign-art.cjs   regenerates public/campaign/ (art for the unused CampaignStage)
public/                   mascot, logo and login images; story/ (story art per topic),
                          campaign/, badges/, RED_VS_BLUE/
networking-module.html    standalone design reference (not part of the app)
```

### Why `s()` and inline styles?

The screens are ported from the design canvas, where every element carries an
inline style string. `lib/style.ts` turns those strings into style objects at
render time. Responsive behaviour for these desktop-first layouts lives in
`app/globals.css` under `/* Responsive layer */`: media queries and attribute
selectors that collapse the grids and turn the sidebars into drawers below
1024 / 1100 / 640px.

## Troubleshooting

| You see | Type | Cause | Fix |
| --- | --- | --- | --- |
| `listen EADDRINUSE ... :10300` | port | the frontend is already running somewhere | close the other terminal, or `Get-NetTCPConnection -LocalPort 10300 -State Listen` then `Stop-Process -Id <pid>` |
| `Could not find a production build in the '.next' directory` | setup | old `start` script (`next start`) | `git pull` and use `npm run dev` |
| `npm start` serves nothing / 404 | setup | no build yet | `npm run build` first, or use `npm run dev` |
| Page says **"Backend not running at http://localhost:5001"** (or the red dev box says so) | backend | backend isn't running on `NEXT_PUBLIC_API_URL` (default `http://localhost:5001`) | start `npm run dev` in `backend/` |
| Red dev box: **"Email: [EMAIL] Couldn't reach Gmail's SMTP server (TIMEOUT)"** | email | the backend's Gmail check was slow to answer; on some networks this happens even though emails still send | close it with ×; if emails really don't arrive, see the backend README's Troubleshooting |
| **"Sign in to track your progress"** | auth | not logged in (API returned 401) | log in |
| A message ending in a code like **`[SCHEMA_OUTDATED]`** or **`[DATABASE_UNAVAILABLE]`** | backend | the backend reported that problem | look up the code / message in the backend README's Troubleshooting section |
| **"Server error (HTTP 500). Check the backend terminal for details."** | backend | the API failed without a message; the real cause is in the **backend terminal** | read the backend terminal, then the backend README's Troubleshooting section |
| Red **"Dev check: backend problems"** box, bottom-right (dev only) | backend | `GET /api/health` reports a failing check | fix what it lists (e.g. `Schema: ...` → `npm run db:setup` in `backend/`) |
| `npm run build` fails with a **Type error** | build | type errors fail the build | run `npx tsc --noEmit` and fix what it reports |
| **"Module not found: Can't resolve '@vercel/turbopack-next/internal/font/google/font'"** | build | old code that still loads fonts with `next/font/google` | stop `npm run dev`, `git pull`, delete `frontend/.next`, start again |
| **"Module not found: Can't resolve '@/components/screens/networking/...'"** | build | a file or branch from before the course moved to `components/courses/networking/` | `git pull`; put the file in its topic folder (see [Where to put a topic's files](#learn-path-content-status)) and update the import |
| `Cannot find module '.../app/learn/modules/networking/2-1/visualize/page.js'` (from `tsc` or `npm run dev`) | build | old generated types for the per-topic routes removed on Nov 18 | stop `npm run dev`, delete `frontend/.next`, start again |
| 404 at `/learn/modules/networking/2-1/visualize` (any `<id>/<stage>`) | routing | old link; every topic, 1.1 included, is played at `lesson?topic=<id>&stage=<stage>` (on Netlify, old `1-1/<stage>` links redirect there) | use the course map, or `/learn/modules/networking/lesson?topic=2-1&stage=visualize` |
| `tsc`: **"Expected 2 arguments, but got 1"** on a line in `registry.ts` | build | that screen doesn't accept `TopicScreenProps` | give the screen `({ topicId, continueHref, tracker }: TopicScreenProps)` (see "Adding a topic's screen") |
| A topic's stage shows the generic card instead of its screen | routing | the screen isn't registered, or under the wrong id / stage | add it to `registry.ts` with the topic id (`"3-5"`) and `concept` / `visualize` |
| Requests blocked with a CORS error in the browser console | config | the frontend's origin isn't in the backend's `FRONTEND_URL` / `CORS_ORIGINS` | open the app at `http://localhost:10300`. Private-network addresses (`192.168.x.x`, `10.x.x.x`, `172.16–31.x.x`) on port 10300 are allowed in development, so other devices on your Wi-Fi can use `http://<this PC's Wi-Fi IP>:10300` (not `192.168.56.x`, VirtualBox's host-only network) |
| Logged in but every request is 401 | cookie | frontend and API on different sites, so the cookie isn't sent | use `localhost` for both |

## Notes

- Type errors fail `npm run build` (`typescript.ignoreBuildErrors` is off).
  Run `npx tsc --noEmit` before pushing; it should report nothing.
- Node 24 (minimum 20.19 or 22.12), the same as the backend (`"engines"` in
  `package.json`).
- `images.unoptimized: true` is required by the static export.
- `guide.md` is a historical description of the auth pages from before they were
  connected to the API. For how auth works now, see [Talking to the backend](#talking-to-the-backend).
