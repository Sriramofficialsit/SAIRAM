# CTF Arena: how challenges are built and run

Notes for anyone adding a challenge to the arena, or working on the arena
itself. The arena is built on the `ctf-arena` branch. It replaced the
hands-on labs: the two NexaCorp labs (`backend/labs/`, `/api/labs`) are now
arena challenges with the same slugs (section 12).

---

## 1. The idea in one picture

```
backend/ctf/challenges/<slug>/      one folder per challenge (the source of truth)
        │  loaded and validated at startup by ctf/loader.js
        ▼                           (a broken challenge stops the backend with the reason)
backend/ctf/index.js                CHALLENGES (enabled ones), findChallenge()
        │
        ▼
/api/ctf/...                        routes/ctfRoutes.js + controllers/ctfController.js
        │
        ▼
ctf_progress, ctf_submissions       what each learner did (migration 008)
```

- **The folder decides what exists.** Title, category, points, hints, flag
  and files are in the challenge's own folder. The database only stores
  progress, so adding or changing a challenge never needs a migration.
- **Adding a challenge touches no shared file.** The loader finds folders by
  itself, so two people adding challenges at the same time never conflict.

## 2. The three challenge types

| Type | What the learner gets | Runs where | Status |
|---|---|---|---|
| `static` | files to download; the flag is hidden in them | nothing runs, the backend serves the files | **ready** |
| `simulated` | a fake target (website, scanner, shell...) served by the challenge's own `sim/router.js` | inside the backend, as plain JavaScript data | **ready** |
| `instance` | a real vulnerable service, one per learner | a Docker container on a separate VM | **phase 2**, not built (plan: section 16) |

**Do we need Docker?** Not for `static` and `simulated`, which cover crypto,
forensics, OSINT, encoding, reversing, recon and most beginner web
challenges. Docker is only needed when the learner must exploit real
vulnerable code (real SQL injection, command injection, privilege escalation,
binary exploitation). Rules for that phase:

- **Never run vulnerable code inside the backend process or on its server.**
  A learner who gets a shell there is next to the database and `.env`.
- One container per learner, no outbound network, CPU and memory limits,
  read-only filesystem, all Linux capabilities dropped, deleted after 30–60
  minutes.
- Containers can't run on Netlify; the runner needs its own VM with Docker.

The validator already knows the `instance` type: such a challenge may be
written now (with `docker/Dockerfile`) but must stay `"enabled": false` until
the runner exists.

## 3. A challenge folder

```
ctf/challenges/robots-know-best/
  challenge.json     the manifest (section 4)                  required
  README.md          the description learners see (Markdown)    required
  solution.md        the writeup and flag; never served         required
  files/             handouts, only the ones listed in "files"  static challenges
  sim/router.js      the fake target                            simulated challenges
  docker/            Dockerfile + app                           instance (phase 2)
```

- **Folder name = slug:** lowercase words joined by hyphens, max 60
  characters, e.g. `sqli-login-bypass`. The slug is stored with every
  learner's progress, so **never rename a published challenge**.
- **Copy `_template/` to start.** Folders starting with `_` are ignored.
- **Handouts:** only names listed in `"files"` can be downloaded; anything
  else in the folder (solution.md, sim/) is never served. Keep handouts
  small (a few MB). Larger files (disk images, big pcaps) will go to object
  storage with signed links; that isn't built yet.

## 4. `challenge.json`

```json
{
  "slug": "robots-know-best",
  "title": "Robots Know Best",
  "category": "web",
  "difficulty": "easy",
  "type": "simulated",
  "points": 100,
  "flag": { "kind": "dynamic", "prefix": "CTF" },
  "hints": [
    { "cost": 10, "text": "Search engines read one special file..." },
    { "cost": 15, "text": "Open /robots.txt..." }
  ],
  "files": [],
  "author": "sriram",
  "tags": ["recon", "robots.txt", "beginner"],
  "enabled": true
}
```

| Field | Rule |
|---|---|
| `category` | `web`, `crypto`, `forensics`, `osint`, `reversing`, `pwn`, `linux`, `network`, `misc` |
| `difficulty` | `easy`, `medium`, `hard`, `insane` |
| `points` | 10–1000. Suggested: easy 50–100, medium 150–250, hard 300–400, insane 500 |
| `hints` | revealed in order; each `cost` is subtracted from the score if revealed before solving. Total cost ≤ points |
| `files` | plain names in `files/` (letters, digits, `.` `_` `-`) |
| `objectives` | optional: 1–8 `{ "id": "find-ports", "text": "Find every open port on the staging host" }`, the checklist shown next to the lab. A simulated target ticks one with `req.ctf.complete(id)` (section 6); solving ticks them all. A final "Submit the recovered flag" item is always added by the page. Goals, not answers: the hints are what cost points |
| `related` | optional: slugs of companion challenges, shown as links (e.g. the two NexaCorp challenges) |
| `visibility` | optional: `"range"` (default, listed in the Cyber Range) or `"event"` (hidden until an event uses it; joins the Range once every published event using it has ended) |
| `enabled` | `false` hides it from learners (still validated) |
| `cve` | optional, for CVE challenges: `{ "id": "CVE-2021-41773", "cvss": 7.5, "affected": "...", "fixed": "...", "advisory": "https://..." }`. Shown on the **solved** screen only (never before, so "discover it" isn't spoiled) |

Unknown fields are rejected, so a typo like `"hint"` fails instead of being
silently ignored. The full rules are in `ctf/schema.js`.

## 5. Flags

| `flag.kind` | Format | Use for |
|---|---|---|
| `static` | `{ "kind": "static", "sha256": "<hex>" }` | one flag for everyone, hidden in handout files |
| `dynamic` | `{ "kind": "dynamic", "prefix": "CTF" }` | a different flag per learner, e.g. `CTF{a86a6315bb543c4d725a1aaa}` |

- **Static:** the flag itself is never in `challenge.json`, only its hash:
  `npm run ctf:hash -- "CTF{your_flag}"`. Put the plaintext in `solution.md`.
- **Dynamic:** the flag is an HMAC of the challenge and the account (and,
  inside an event, the event), signed with `CTF_FLAG_SECRET` (backend `.env`).
  A simulated challenge shows it with `req.ctf.flag()`. A flag copied from
  someone else, or from the Range into an event, is rejected. Not possible for
  `static` challenges (their files are the same for everyone). Changing
  `CTF_FLAG_SECRET` changes every dynamic flag; only already-solved
  challenges stay solved.
- **Replays** (Cyber Range only, migration 010): a learner who solved a
  dynamic-flag challenge can press **Play again**. `ctf_progress.replays` goes
  up by one and is added to the flag's HMAC and the machine's seed
  (`:replay:<n>`), so each replay has a new machine and a new flag, and an
  earlier flag is rejected. Replay 0 is the original flag. A replay earns
  nothing: score, `solved_at` and revealed hints stay; solving it only sets
  `replay_solved_at`. Static-flag challenges and events have no replays.
- Every attempt is logged in `ctf_submissions` as a SHA-256 hash, so later we
  can spot one learner submitting another learner's dynamic flag.
- Flag format for the whole arena: `CTF{...}`, lowercase letters, digits and
  `_` inside.

## 6. Writing a simulated challenge

`sim/router.js` exports a function that returns an Express router. It is
mounted at `.../challenges/<slug>/sim` both in the Cyber Range and inside
events, behind `protect`. Always go through `req.ctf`, which works in the
right scope (Range or event):

```js
const express = require("express");

module.exports = () => {
    const router = express.Router();
    router.post("/ssh/login", async (req, res) => {
        await req.ctf.mergeState({ ssh: true });       // state, in this scope
        res.json({ ok: true });
    });
    router.get("/secret", async (req, res) => {
        const { ssh } = await req.ctf.getState();
        res.json(ssh ? { flag: req.ctf.flag() } : { message: "Not authenticated" });
    });
    return router;
};
```

`req.user` is the learner. Never call `ctfProgressService` or `flagFor`
directly from a router: they'd use the Range even inside an event.

- **Simulate, never execute.** Pages, scan results, file listings and shell
  output are plain data in the file. Never run commands, read real files from
  the learner's input, or make network requests here: this code runs inside
  the real backend.
- Use `.test` hostnames and TEST-NET IPs (`192.0.2.x`), like the labs.
- **State** the learner builds up (e.g. "logged in to the fake SSH") goes in
  the progress row's `state` via `req.ctf.mergeState` / `req.ctf.getState`
  (see `nexacorp-active/sim/router.js`). It is never sent to the frontend, and
  `POST .../reset` clears it (the solve, score and hints stay).
- **Objectives:** when the learner reaches a goal, call
  `await req.ctf.complete("<id>")` with an id from `"objectives"` (an unknown
  id throws, so a typo shows up the first time you play it). It is stored in
  `state` (`"objective:<id>": true`), so it's per scope and reset clears it.
  The play page refreshes the checklist after every `simApi()` call.
- Each simulated challenge needs a UI in the frontend (section 13). Reuse one
  across challenges where you can. A simulated **website** needs no new
  screen: answer `GET /sim/info` (`{ host, start }`) and `GET /sim/page?path=`
  (`{ url, status, type, body }`) like `robots-know-best`, and register
  `<BrowserChallenge slug="..." name="..." />` (`components/arena/browser/`).

### Terminal challenges (`ctf/terminal/`)

Linux and networking challenges played in a terminal in the browser
(`first-steps` is the first). The shell runs on the server: the browser only
sends the typed line and shows the text that comes back, so files, passwords
and the flag never reach the browser before they're earned. Nothing is
executed; every command reads a fake machine.

```
ctf/terminal/
  index.js      terminalRouter() (the /sim/terminal routes), checkSolvable() (ctf:check)
  shell.js      parsing (quotes, $VARS, ~, wildcards, | ; &&), su / sudo / exit, password prompts, Tab
  commands.js   ls cd pwd cat head tail grep find wc sort uniq file chmod whoami id ps env echo
                which history uname hostname date help, ./script and bash script
  machine.js    builds the machine: users, /etc/passwd, /etc/shadow, /etc/sudoers, home folders
  vfs.js        files, folders and permissions (rwx for owner / group / others, root reads anything)
  random.js     per-learner values from the learner's seed
```

A terminal challenge is a normal `simulated` challenge with a dynamic flag and two files:

```js
// sim/router.js
const { terminalRouter } = require("../../../terminal");
module.exports = (challenge) => terminalRouter(challenge, require("./machine"));

// sim/machine.js
module.exports = {
    build: ({ flag, rand }) => ({
        hostname: "training-01",
        user: "maya",                                       // logged in as
        users: { maya: { password: rand.hex("pw", 12) }, root: { password: "..." } },
        files: {
            "/home/maya/flag.txt": `${flag}\n`,             // owner: the home folder's user
            "/root/personal/flag.txt": { content: flag, mode: 0o600 },
            "/home/maya/run.sh": { mode: 0o644, content: "#!/bin/bash\n...", run: () => flag }
        },
        sudoers: [{ user: "maya", commands: ["/usr/bin/cat"], nopasswd: true }],
        processes: [{ user: "root", cmd: "/opt/backup --token=..." }],
        facts: { flagPath: "/home/maya/flag.txt" }          // for objectives and solve(), never shown
    }),
    objectives: { "read-flag": (event, machine) => event.type === "read" && event.path === machine.facts.flagPath },
    solve: (machine) => ["ls", "cat flag.txt"]
};
```

- **Randomize per learner** with `rand.pick("label", list)`, `rand.int("label", min, max)`,
  `rand.hex("label", n)`, `rand.shuffle("label", list)`. The values come from
  `seedFor()` in `ctf/flags.js` (HMAC of the challenge, account and event with
  `CTF_FLAG_SECRET`), so the same learner always gets the same machine and
  nothing is stored. Use a new label for each value.
- **Objectives** test the events of each command: `read` (cat, head, tail,
  grep: `path`), `list` (ls: `path`, `hidden`), `cd` (`path`), `user` (su /
  sudo became `user`), `exec` (`path`), `chmod` (`path`, `mode`), `sudo` (`path`, `args`).
- **`solve()`** lists the commands that solve it (a password typed after `su`
  is just the next line). `npm run ctf:check` plays it for three test learners
  and fails unless each one sees their own flag and reaches every objective.
- What the learner changes (folder, user, chmod, history) is saved in the
  progress `state` under `term`; Reset machine clears it.
- `machine.commands` (`{ name: (args, ctx) => ({ out, err, code }) }`) adds
  commands of the challenge's own.
- **Network tools** (`network.js`): give the machine a `network` and it gets
  `ping`, `nmap` (default scan = ports 1-1024 and a few common ones; `-p`,
  `-p-`, `-sV`, `/24`), `nc`, `curl` (`-I`, `-i`, `-v`, `-o`), `wget` (`-S`,
  `-O`), `ftp` (an interactive mode with its own prompt: login, `ls`, `cd`,
  `get`), `traceroute`, `ip a`, `ifconfig`, `host`, `nslookup`, `dig`. Hosts,
  ports, banners, web pages, FTP files and routes are plain data in the
  machine (see the comment at the top of `network.js`). Files downloaded with
  `get` / `wget` / `curl -o` are kept in `term.files` until Reset. Events:
  `scan`, `connect`, `http`, `ftp-login`, `download`, `trace`, `ping`.
- **CVE challenges (discover-it)**: the learner finds a version, then
  `searchsploit` (an offline Exploit-DB in `exploitdb.js`, a base command on
  every machine) turns it into a CVE. Three vuln primitives exist, used by
  `cve-sudo-bypass`, `cve-ftp-backdoor`, `cve-apache-traversal`:
  - **CVE-2019-14287** (sudo): a sudoers rule with `runasNotRoot: true` prints
    `(ALL, !root)`; `sudo -u#-1 <cmd>` runs it as root anyway. Set
    `sudoVersion: "1.8.27"`. Events: `sudo-list`, `sudo { viaBug }`.
  - **CVE-2011-2523** (vsftpd): an ftp service with `backdoor: true`; a USER
    ending in `:)` opens a `shell` port (`open: (session) => ...`), which `nc`
    drops into. Events: `ftp-backdoor`, `shell`.
  - **CVE-2021-41773** (Apache): an http port with `traversal: { alias, files }`;
    `curl --path-as-is` + encoded dots reads a file. Event: `traversal { path }`.
- Frontend: one line in `components/arena/registry.ts`:
  `"<slug>": lazy(() => import("./terminal/TerminalLab").then((m) => m.terminalScreen("<slug>", "Training server"))),`

## 7. Adding a challenge, step by step

1. **Pull** `ctf-arena` and copy `ctf/challenges/_template/` to
   `ctf/challenges/<your-slug>/`.
2. **Write** `challenge.json`, `README.md`, `solution.md`, and the files or
   `sim/router.js`. Delete what your type doesn't use.
3. **Static flag?** `npm run ctf:hash -- "CTF{...}"` → `flag.sha256`.
4. **Check:** `npm run ctf:check` lists every challenge and ends with ✅.
5. **Play it** with the backend running (`npm run dev`), as a test account:
   open it, download or browse, submit the flag. Have someone else solve it
   from the README alone before enabling it.
6. **Commit only your folder** (plus a frontend panel if it needs a new one),
   push to `ctf-arena`, and check the run is green
   (`gh run list --branch ctf-arena --limit 1`).

## 8. API

**Players** (signed in, under `/api/ctf`). Every challenge route exists twice:
in the Cyber Range, `/challenges/:slug/...`, and inside an event,
`/events/:eventId/challenges/:slug/...` (same handlers; event progress and
flags are separate).

| Method | Path | What |
|---|---|---|
| GET | `/challenges` | the Cyber Range: listed challenges (incl. released event-only ones), solve counts, my progress |
| GET | `…/challenges/:slug` | description, file links, hints (text only once revealed), objectives (with `done`); opening starts it |
| GET | `…/challenges/:slug/progress` | `{ progress, objectives }` only; read-only, for refreshing the checklist |
| GET | `…/challenges/:slug/files/:name` | download a listed handout |
| POST | `…/challenges/:slug/hints/:index` | reveal the next hint (409 if out of order) |
| POST | `…/challenges/:slug/submit` | `{ "flag": "CTF{...}" }` → `{ correct, progress }`; 30 attempts per 15 min per account |
| POST | `…/challenges/:slug/reset` | clears the challenge's state (simulated logins); solve, score and hints stay |
| POST | `/challenges/:slug/replay` | play a solved challenge again: new machine, new flag, no points (Range only; `409` if not solved or static flag, `403` in an event) |
| * | `…/challenges/:slug/sim/...` | the challenge's own simulated routes |
| GET | `/scoreboard` | Cyber Range: top 100 by score (ties: who got there first) and my rank |
| GET | `/events` | published events I may see: phase (upcoming / live / ended), registered, my score, reached the certificate score |
| GET | `/events/:eventId` | the event; its challenges with my progress once it has started (`null` before) |
| POST | `/events/:eventId/register` | join, before or during the event |
| GET | `/events/:eventId/scoreboard` | the event's scoreboard |
| POST | `/events/:eventId/certificate` | `{ "name"? }` claim the event certificate: registered, at least one solve and the event's minimum score; during or after the event. Claiming again returns it (`409` if revoked) |

Inside an event: challenges need registration and a started event
(`403 EVENT_NOT_REGISTERED` / `EVENT_NOT_STARTED`); hints, flags, reset and
sim only while it's live (`403 EVENT_ENDED`); after it ends challenges stay
viewable. A draft, or another college's event, is a 404.

**Admins** (`adminProtect`, any admin, under `/api/admin/ctf`). Body fields
are text (`Middleware/validateInput.js`): `challenges` is `"slug-a,slug-b"`
in display order, `minScore` is `"300"`, dates are ISO 8601, `organizationId`
is an organization id or empty for everyone.

| Method | Path | What |
|---|---|---|
| GET | `/challenges` | the whole library for the picker: visibility, flag kind, `sharesRangeFlag` |
| GET | `/organizations` | active organizations, for a college-only event |
| GET / POST | `/events` | list / create a draft (`title`, `startsAt`, `endsAt` required) |
| GET / PATCH / DELETE | `/events/:id` | read / edit / delete |
| POST | `/events/:id/publish`, `/events/:id/unpublish` | publish (needs a challenge and a future end) / back to draft before it starts |
| GET | `/events/:id/results` | full scoreboard with who reached the certificate score |

Every event response carries `warnings` (e.g. a shared-flag Range
challenge). Editing: everything while draft or upcoming; live: title,
description, end time; ended: title, description. A started event can't be
unpublished or deleted.

Score = points − hint costs revealed before solving, fixed at the first
correct submission. Solving again changes nothing.

## 9. Database

- `ctf_progress` (008): one row per account per Range challenge (status,
  hints revealed, hint penalty, attempts, score, state, started/solved time).
- `ctf_submissions` (008, `event_id` from 009): every attempt (account,
  challenge, answer hash, correct, event or NULL for the Range).
- `ctf_events`, `ctf_event_challenges`, `ctf_event_participants`,
  `ctf_event_progress` (009): events, their challenges, registrations and
  per-event progress (same columns as `ctf_progress`). Deleting an event
  removes all of them.
- `services/ctfProgressService.js` works in both scopes (`RANGE` or
  `{ eventId }`). Counters change in a single SQL statement each, so parallel
  requests can't lose an attempt or charge a hint twice.
- Deleting an account deletes its rows in all of these (admin delete in
  `adminUsersController.js`).
- Scoreboards add up solved rows in code. Fine for hundreds of learners;
  move to a `GROUP BY` when there are thousands of solves.

## 10. Decisions

- **Two places** (agreed Nov 20, section 14): the **Cyber Range** (`/range`) is
  the always-open library of challenges; the **CTF Arena** (`/ctf`) holds
  limited-time **events** that admins build from those challenges.
- **Solo**, not teams. Every account type (learner, organisation,
  professionals) can play.
- **Fixed points** per challenge, no decay as more people solve it.
- **The NexaCorp labs moved into the arena** (section 12).
- **Audience:** college students, college faculty, working professionals and
  general learners. They map onto the existing account types: `organisation`
  (student, faculty), `professionals` (professional, recruiter), `learner`.

## 11. Status and what's next (Nov 2026)

| Part | Status |
|---|---|
| Loader, validator (`ctf:check`, also in CI), flags, migration, API, scoreboard, state | done |
| Challenges: `welcome-to-the-arena` (static), `robots-know-best`, `nexacorp-passive`, `nexacorp-active` (simulated, dynamic flags) | done |
| Frontend: `/arena/play` (generic page + NexaCorp screens) | done |
| Events, steps 1–5 (section 14) | **now** |
| The three pillars (section 15) | after events |
| Frontend: full-screen play workspace with objectives; `BrowserLab` (in-browser HTTP client) for `robots-know-best` | done (Nov 23) |
| Terminal challenges: shared engine (`ctf/terminal/`), `TerminalLab`, per-learner machines, solve tests in `ctf:check`; `first-steps` | done (Nov 24) |
| Linux series: `now-you-see-me`, `lost-and-found`, `needle-in-a-haystack`, `root-by-guesswork`, `history-repeats`, `ask-nicely`, `not-executable`, `running-secrets` | done (Nov 24) |
| Networking tools in the terminal (`nmap`, `nc`, `ftp`, `curl`, `wget`, `traceroute`, `ping`...) and `knock-knock`, `anonymous-visitor`, `read-the-headers`, `breadcrumbs` | done (Nov 24) |
| Replays (Play again: new machine and flag, no points) | done (Nov 24) |
| CVE series (discover-it): `searchsploit` + `cve` card; `cve-sudo-bypass` (CVE-2019-14287), `cve-ftp-backdoor` (CVE-2011-2523), `cve-apache-traversal` (CVE-2021-41773) | done (Nov 24) |
| Drop the old `lab_progress` table (a later migration) | once 008 has run everywhere and the copied progress is checked |
| Large handouts via object storage | when a challenge needs it |
| `instance` runner (Docker VM, per-learner containers, cleanup) | later; plan in section 16 |
| Teams, decaying points, first-blood badges | later, if wanted |

## 12. The NexaCorp labs moved here

| Before | Now |
|---|---|
| `backend/labs/nexacorp-*/` (`metadata.json`, `router.js`, mock data) | `ctf/challenges/nexacorp-*/` (`challenge.json`, `sim/router.js`, `sim/mock*.js`) |
| `/api/labs/:slug/...` | `/api/ctf/challenges/:slug/...` (tools under `/sim/...`) |
| `lab_progress`, `completed` | `ctf_progress`, `solved`; migration 008 copied every learner's NexaCorp rows |
| one flag for everyone, plaintext in `metadata.json` (`FLAG{...}`) | per-learner `CTF{...}` flags; an old `FLAG{...}` is rejected |
| `/learn/lab-nexacorp-passive` / `-active` | `/arena/play?c=nexacorp-passive` / `-active` (old links redirect, `netlify.toml`) |
| certificate requirement `{ type: "lab" }` | `{ type: "challenge", slug }` in `certifications/tracks.js`; a certificate's challenge must stay enabled or the backend won't start |

Same slugs, same hints and points, so completions, scores and certificates
carry over. The Learn page still shows both as cards, now linking to the arena.

## 13. Frontend

```
frontend/app/range/page.tsx          /range: RangeScreen, the challenge library (Cyber Range)
frontend/app/ctf/page.tsx            /ctf: CtfArenaScreen, the events (CTF Arena)
frontend/app/ctf/event/page.tsx      /ctf/event?id=<id>: EventScreen, one event
frontend/app/arena/play/page.tsx     /arena/play?c=<slug>[&event=<id>]: plays any challenge, in the Range or an event
frontend/components/arena/
  ArenaPlayScreen.tsx                picks the challenge's own screen, else GenericChallenge (full screen, no app sidebar)
  registry.ts                        slug -> own screen (like the courses' registry.ts)
  ChallengeFrame.tsx                 the workspace: top bar, brief (description, objectives, flag box, hints, related), lab pane; challengeApi(), simApi()
  GenericChallenge.tsx               ChallengeFrame + downloads (static challenges)
  nexacorp/                          the NexaCorp screens
  browser/                           BrowserLab: in-browser HTTP client for simulated websites (robots-know-best)
frontend/lib/arena.ts                types, challengeHref()
frontend/app/admin/ctf/page.tsx      /admin/ctf: AdminCtfScreen, events (create, edit, publish, results) + library
frontend/app/admin/login/page.tsx    /admin/login: admin sign-in (password, emailed code)
frontend/lib/admin.ts                adminApi(): /api/admin calls with the admin session cookie
```

- **The play page is a full-screen workspace** (Launch on `/range` or an event
  opens it): a top bar (back to the Range or the event, title, Solved /
  points available, event countdown), the brief on the left and the
  challenge's own UI on the right in a dark pane. Below 960px they stack.
- A **static** challenge needs no frontend change: the generic page shows its
  description, objectives, downloads, hints and flag box.
- A **simulated** challenge needs a screen: wrap it in `ChallengeFrame`, call
  its target with `simApi(slug, "/page?...")`, and add one line to
  `components/arena/registry.ts`. The screen's children are shown as an app
  window (`.nxl-frame`) in the lab pane; the brief comes from README.md.
- **Events need nothing extra.** `ArenaPlayScreen` sets the event from
  `?event=` (`setChallengeEvent`) before the challenge renders, so every
  `challengeApi()` / `simApi()` call goes to `/api/ctf/events/<id>/challenges/...`
  by itself; `ChallengeFrame` then shows the event countdown and locks the
  flag box once the event has ended.

## 14. Events: the CTF Arena (agreed Nov 20, being built)

```
 CYBER RANGE  /range  (always open)          CTF ARENA  /ctf  (events)
 the library of every challenge;             limited-time competitions an admin
 practise any time; own progress             builds from challenges; own scoreboard
                                             and certificate
```

**Admin (`/admin/ctf`, platform admins; college faculty later):**
1. Create an event: title, description, start and end time, audience
   (everyone or one college), **minimum score for the certificate**.
2. Pick challenges: a **mix** of existing Range challenges and new
   **event-only** ones (hidden from the Range; the admin releases them to the
   Range after the event).
3. Save as draft, preview, publish; follow results.

**Players (`/ctf`):** events listed as Upcoming / Live / Ended. An event page
shows its challenges, a countdown, its scoreboard and the certificate status.
Challenges are played on `/arena/play` in the event's context.

**Rules:**
- **Event progress is separate** from the Range: attempts, hints and scores
  in an event don't mark the challenge solved in the Range, and the reverse.
- **Flags depend on the event.** A dynamic flag is computed from challenge +
  account + event, so a Range flag doesn't work in an event.
- **Static-flag Range challenges leak into events:** whoever solved one in the
  Range knows its flag. The admin page warns when one is added; prefer
  dynamic-flag challenges or new event-only ones.
- **Certificate:** reaching the event's minimum score during the event lets
  the player claim the event certificate, on the event page, during or after
  the event (same serial verification and PDF as CCSF). It is stored with the
  other certificates in MongoDB (`services/certificateService.js`, `kind:
  "event"`): serial `CTF-XXXX-XXXX-XXXX`, code `CTF-` + the event id's first 8
  characters (one per account per event), title = the event's title at
  claim time, plus the score. Admins revoke / reinstate it like any
  certificate; deleting the account revokes it.
- **Certificate design:** an admin can upload the event's own design (a
  landscape A4 image) at `/admin/ctf/certificate?id=<event>` and place the
  printed fields on it (name and serial always; title, score, date optional).
  New certificates of the event are printed on it; each keeps the design
  version it was issued with. Without one, the standard CyberThulir design is
  used. The player downloads the PDF on the event page, from the event card in
  `/ctf`, or on `/certificates`.

**Build order:**

| Step | What | Status |
|---|---|---|
| 1 | Library moves to the Cyber Range (`/range`); `/ctf` becomes the events page | done |
| 2 | Events backend: tables (events, event challenges, registrations, event progress), event-dependent flags, admin API, player API (section 8) | done |
| 3 | Admin event page (`/admin/ctf`, sign-in at `/admin/login`): form, challenge picker with the shared-flag warning, publish, results, challenge library | done |
| 4 | Arena events: `/ctf` (live / upcoming / past, countdowns, register), `/ctf/event?id=` (challenges once started, my progress to the certificate score, scoreboard), challenges played in the event at `/arena/play?c=&event=` | done |
| 5 | Event certificates: claim on the event page at the minimum score (during or after the event), serial `CTF-…`, same verification and PDF as tracks, listed on `/certificates` | done |
| 6 | Faculty events for their own college | later |

## 15. The three pillars (agreed approach, for after events)

What makes CyberThulir's Range different from other CTF platforms. Every
challenge should serve all three.

**1. The learn path and challenges work as one.**
- Each challenge says which topics it practises: `"learn": ["6-1", "6-2"]`.
- Finishing a module unlocks / recommends its challenges; a stuck learner is
  pointed back to the topic ("Review: 6.1 Ports") before spending on hints.
- After solving, the **writeup** (`solution.md`) unlocks: the intended path
  and why each step works.

**2. One story, played as attacker and defender.**
- Challenges belong to campaigns: `"story": { "campaign": "nexacorp", "chapter": 3 }`,
  `"side": "red" | "blue"`.
- Operation NexaCorp: 1 Recon Lab (red, exists) → 2 Recon Console (red,
  exists) → 3 "Who scanned us?" (blue: the firewall/SSH logs of the
  learner's own chapter-2 attack) → 4 Customer Portal (red, web) →
  5 Incident report (blue).
- Blue chapters are mostly static challenges (logs to download), so they're
  cheap to build. The Range gets a campaign view next to the category view.

**3. Skill you can trust.**
- A skill profile per category, built from verified solves (per-learner
  flags, attempts and hints recorded), shown next to certificates.
- Faculty: class progress, assigned challenge sets with deadlines, college
  events (section 14). Recruiters: verified skill profiles, with consent.

**Baseline:** everything runs in the browser, no VPN or VM, which matters for
college labs and slow connections. Docker machines come later as an
advanced tier.

## 16. `instance` challenges: the Docker plan (proposed Nov 23, not started)

How the arena will run real vulnerable machines, one per learner. This is the
agreed direction; nothing here is built yet, and the open decisions are at
the end.

**Scope.** Docker is only for `instance` challenges: real SQL injection,
command injection, privilege escalation, binary exploitation. Most
challenges stay `static` or `simulated` (section 2), which cost nothing to run
and scale to any number of learners.

**No Kubernetes for now.** Start with one Docker VM and a small runner service.

| | One Docker VM + runner service | Kubernetes |
|---|---|---|
| Setup and upkeep | a few days, then little to maintain | weeks to learn, then ongoing maintenance |
| Cost | one VM, about $40–80/month | cluster plus nodes, usually several times more |
| Capacity | about 50–60 learners at once per 8 CPU / 16 GB VM | thousands, with autoscaling |

Move to Kubernetes (e.g. Google's open-source kCTF) only when we regularly need
3 or more runner VMs or automatic scaling. The runner sits behind an API, so
that switch doesn't change the backend or the frontend.

### How it works

```
Browser ──► Backend (existing) ──API + secret──► Runner VM (new, separate)
                                                  ├─ runner service (Node): start / stop / status
                                                  ├─ Docker + gVisor
                                                  ├─ Caddy/Traefik: <random-id>.lab.<our domain>
                                                  └─ containers, one per learner
```

1. The learner clicks **Start machine**. The backend checks the account and
   asks the runner to start the challenge's image.
2. The runner starts the container with the learner's dynamic flag (section 5)
   in an environment variable. A flag copied from someone else, or from the
   Range into an event, is still rejected.
3. The learner reaches the machine in the browser, with no VPN: web
   challenges open at a random per-instance subdomain; shell challenges use a
   web terminal (xterm.js over a websocket).
4. The runner deletes the container when its time runs out.

### Resource limits

- **Per container:** 0.25–0.5 CPU, 128–256 MB memory, a process-count limit,
  read-only filesystem with a small temporary area, all Linux capabilities
  dropped.
- **Per learner:** one running machine at a time. 45 minutes, extendable;
  stopped after 15 idle minutes.
- **Per VM:** a hard cap on running containers (about 50 on 8 CPU / 16 GB).
  When full, learners queue ("You're #3, about 2 min").
- **Events:** add a second runner VM before a big event; the backend sends
  each start to the least busy runner. This manual step is what Kubernetes
  would automate later.
- **Images:** built in advance and kept on the VM, so a machine starts in a
  few seconds.

### Security

These extend the rules in section 2.

- The runner VM holds no database credentials and no `.env`. A learner who
  escapes a container finds nothing of value.
- gVisor runs containers in an extra sandbox, which makes escapes much harder.
- Containers have no internet access, and each one gets its own network, so
  learners can't reach each other.
- The backend calls the runner with a shared secret. Learners never reach the
  runner directly, only the proxy.

### Build order

| Step | What |
|---|---|
| 1 | Runner service on local Docker: start, stop, status, time limits, cleanup |
| 2 | Backend: `instance` in the loader, start/stop routes, per-learner flag passed in |
| 3 | Frontend: Start / Extend / Stop panel with a countdown; opens the instance in the browser |
| 4 | First challenge, e.g. `sqli-login-bypass` (web) |
| 5 | Web terminal, for Linux privilege-escalation challenges |
| 6 | Deploy on a cloud VM, plus monitoring and the queue |

### Open decisions

1. **Hosting** for the runner VM: Hetzner is cheapest; DigitalOcean or AWS
   cost more. Depends on where the backend runs.
2. **Expected peak:** how many learners at once during a college event. This
   sets the VM size.
3. **First challenge:** web (SQL injection) is the simplest start; Linux
   shell challenges need the web terminal (step 5) first.

## 17. Red vs Blue: live attack / defence matches (design agreed Nov 25, not built)

How `/red-vs-blue` matches will run. Nothing here is built yet: the page is a
preview on sample data (`frontend/lib/redVsBlue.ts`, labelled "Preview").

### The idea

Each match generates a small fictional company network (e.g. "Acme Retail": a
web shop, an FTP server, a Linux box) with **2–3 hidden weaknesses** and some
normal customer traffic. Two players share it:

- **Red** attacks with the Range's existing terminal and browser and tries to
  reach an **objective** (read a secret, dump a table, get root).
- **Blue** defends from a new **SOC console**: a live log feed, alerts and
  response actions.
- **The link:** every Red action becomes log lines in Blue's feed; every Blue
  action changes the world Red is attacking (an IP blocked, a service patched,
  a password reset).

**Roles are fixed for the whole match.** A Red player is Red from the first
question to the result; there is no swap at half time.

### A duel (~15 min)

```
0:00   MCQ round      3 min   Red answers attacker questions, Blue defender questions
3:00   Briefing       30 s    Red sees the target company; Blue its network map and sensors
3:30   Live round     10 min  Red attacks, Blue defends, no swap
13:30  Results        1 min   score, SR change, replay of key moments ("blocked at 6:42")
```

**The MCQ round prepares each side; it isn't a head-to-head quiz.** The two
players get different questions, drawn from the vulnerability types in this
match's scenario, so it also warms them up for the live round. The score buys
starting resources:

| MCQ score | Red gets | Blue gets |
|---|---|---|
| 8–10 correct | 2 intel cards (e.g. "the FTP server runs an old version") | 2 sensors placed at the start + 1 instant response |
| 5–7 correct | 1 intel card | 1 sensor |
| 0–4 | nothing extra | nothing extra |

### Attack stages and response windows

Each weakness is a chain of stages. Each stage has an **alert delay** (how
soon Blue's feed shows it) and some have a **landing time** (a progress bar
Red must wait out; Blue can interrupt it). Example, a web shop SQL injection:

| Stage | Red does | Blue sees it after | Blue's correct response | Landing time |
|---|---|---|---|---|
| 1 Recon | `nmap`, browse the site | 2–5 s (scans are noisy) | block the scanning IP (Red can switch IP after a 15 s cooldown) | instant |
| 2 Probe | `' OR 1=1--` on the login form | 8–15 s | WAF rule on that endpoint | instant |
| 3 Exploit | working injection, dump users | 10–20 s | patch the endpoint, or disable the DB account | 25 s |
| 4 Objective | log in as admin, read the secret | 20–40 s (looks like a normal login) | reset the admin password, kill the session | 15 s |

- **Blocked:** Blue applies the right response for that stage before its
  landing time ends. Blue scores; Red has to find another path.
- **Landed:** the landing time ends first. Red scores; the next stage opens.
- Quiet actions (valid-credential logins, reading files) alert late or only
  when Blue searches the logs, which rewards stealth on one side and attention
  on the other.
- **Responses cost something,** so Blue can't block everything: blocking an
  IP is instant, a WAF rule takes 10 s, a patch takes 30 s with the service
  down meanwhile. The normal traffic is real data: blocking a customer or
  keeping the shop down loses uptime (SLA) points.

### Winning and scoring

- **Red wins early** by reaching the main objective (ends the match, big bonus).
- **Blue wins early** by stopping every attack chain (all routes closed).
- **Otherwise at 10:00 points decide:**

| Red scores for | Blue scores for |
|---|---|
| each stage reached (later stages worth more) | each stage blocked (earlier is worth more) |
| the objective (bonus) | uptime: every 30 s the services stay up |
| stages Blue never noticed (stealth bonus) | minus false positives (blocking normal users) |

### Fairness without swapping

- **A rating per side:** every player has a **Red SR** and a **Blue SR**;
  matchmaking pairs a Red SR with a similar Blue SR. The page's Red Team /
  Blue Team boards rank these; Overall is the average.
- **A par per scenario:** each scenario has an expected score, calibrated from
  bot runs and then real matches. Rating moves by how far a player beats or
  misses par, not only by the result, so a Blue who blocks 2 of 3 attacks on an
  attacker-friendly scenario can still gain SR.
- **Choosing a side:** queue as Red, Blue or "either" (fastest). Placements
  need at least 2 matches on each side.

### How each match differs

1. **Scenario pool**, ~8 templates built from vulnerabilities the engine
   already simulates (sudo CVE-2019-14287, vsftpd backdoor CVE-2011-2523,
   Apache traversal CVE-2021-41773) plus new ones in the same style (SQLi
   login, IDOR API, SSRF to cloud metadata, weak SSH credentials, exposed
   `.git`). A match picks 2–3, weighted by tier: Bronze gets single-step bugs,
   Diamond gets chains (SSRF → credentials → sudo).
2. **A seed per match:** the existing `rand.*` helpers (section 6), seeded per
   match instead of per learner, randomize hostnames, IPs, ports, users,
   passwords, which endpoint is vulnerable, accepted payload variants,
   versions, decoy services and the normal traffic.
3. **Flags per match and player** (HMAC, section 5): flags and walkthroughs
   from earlier matches are useless; the shared-flag alerts catch copying.

### How it fits the code

- **Red:** `ctf/terminal/` and the browser sims, unchanged. Their events
  (`scan`, `connect`, `http`, `ftp-login`, `sudo`, `traversal`, `shell`...)
  feed a new **telemetry layer** that turns them into log lines after the
  alert delay.
- **Blue:** a SOC screen; each response is an API call that changes the
  **shared match state** (e.g. firewall rules that `network.js` checks
  before answering Red's `nmap` or `curl`).
- **Live updates:** the SSE stream + Redis used by Squads.
- **Match clock:** one process owns each match (Redis lock) and runs the
  timers, so landings and blocks are decided on the server, never in the
  browser.
- **No Docker** for version 1: everything is simulated and costs nothing per
  match. Real machines (section 16) can be a later "Pro" tier.
- **Bots:** a Red bot plays a scenario's `solve()` chain with human-like
  delays; a rules-based Blue bot defends. They power Practice and fill
  matchmaking when the queue is empty.
- **Rating:** Elo-style SR per side; 5 placement matches.

### Procedural generation ("No Man's Sky" style)

We never write matches; we write **building blocks** and the generator combines
them. Like No Man's Sky, one number (the seed) rebuilds the same world every
time, so nothing is stored and a replay or dispute can regenerate the exact
match:

```
season seed ─► match seed ─► company ─► hosts ─► services ─► vulnerabilities ─► values (names, IPs, passwords, flags)
```

| Block | Examples | About |
|---|---|---|
| Company themes | retail shop, hospital, college, bank, game studio, logistics | 20 |
| Host roles | web, FTP, mail, database, file share, dev box, jump box, camera | 15 |
| Vulnerability primitives | weak / default creds, traversal, SQLi, IDOR, vsftpd backdoor, sudo bypass, exposed `.git`, writable cron, SSRF, password reuse | 12 |
| Objectives | customer database, payroll file, admin panel, source code, root | 8 |
| Decoys and noise | patched services with old-looking banners, fake admin pages, normal user traffic | many |

**Chains build themselves from needs and yields.** Each primitive declares
what it needs and what it yields (exposed `.git` → yields a DB password;
password reuse → needs any password, yields an SSH login; sudo bypass → needs
an SSH login, yields root). Linking yields to needs produces chains nobody
wrote by hand. Rough count: 20 themes × 1,365 host sets (4 of 15) × a few
hundred chains × 8 objectives = tens of millions of networks, before the seed
randomizes names, IPs, passwords, paths and flags.

**Generate, then test.** Variety alone isn't fun (No Man's Sky's lesson at
launch), so the blocks stay hand-made and every generated match is checked
before anyone sees it: the Red bot must solve the chain within par, the Blue
bot must be able to block every stage, and the difficulty score must fit the
players' tiers. A failed seed is discarded and re-rolled (milliseconds).

### Difficulty matched to rank

Each block has a weight; a match's difficulty is the sum.

| Factor | Easy | Hard |
|---|---|---|
| Primitive | weak / default creds (1) | SSRF, sudo CVE (3–4) |
| Chain length | 1 step | 3–4 steps |
| Stealth (Blue) | noisy, alerts in 2 s | quiet, alerts in 30 s+ |
| Chains at once (Blue) | 1 | 2–3 in parallel |
| Decoys | none | several convincing ones |
| Normal traffic | light | heavy, hiding the attack |

| Tier | Score | Feels like |
|---|---|---|
| Bronze | 2–4 | one short chain, loud attacks, no decoys |
| Silver / Gold | 4–9 | 2-step chains, a decoy or two |
| Platinum / Diamond | 9–16 | 3-step chains, quiet steps, 2 chains at once |
| Elite | 16+ | long chains, heavy noise, convincing decoys |

- **Separate knobs per side:** chain complexity follows the **Red** player's
  tier; noise, stealth and parallel attacks follow the **Blue** player's tier.
- **Never more than one tier above** the lower-ranked player, and never far
  below the higher one (no rating to gain from an easy match).
- Placements start in the Bronze / Silver band.
- Weights self-correct: combinations that keep ending far from par are
  re-weighted from real results.

### MCQs generated from the scenario

Question templates are filled with the match's own details, e.g. Red: "The
Acme Retail login form shows a database error when you type `'`. What does
that suggest?"; Blue: "Your logs show `GET /download?file=..%2f..%2fetc%2fpasswd`
from 192.0.2.44. What is this?". Each primitive has 3–5 templates per side,
filled by the seed, so a few dozen templates give thousands of questions; the
wrong options come from the other primitives.

**Spoiler rule:** about 60% of questions come from the match's real
primitives and 40% from ones not in it, so Red can't read the answer off the
quiz.

### Making it fun

- **Race tension:** Red's "exploit landing… 18 s" bar against Blue's alert feed.
- **Real choices:** Red picks fast-and-loud or slow-and-quiet; Blue picks
  block now or confirm first (blocking a customer costs points), and patch now
  (offline) or keep the service up.
- **Bluffing:** Red can make noise on a decoy while the real attack runs
  quietly elsewhere; Blue learns to separate noise from signal.
- **Comebacks:** a blocked route isn't the end; other chains stay open.
- **Short, varied, ranked:** 15 minutes, a new network each time, seasons,
  tiers, MVP moments.
- **Watchable:** at college events, project Red's terminal and Blue's console
  side by side.

### Making it teach

- **Before:** MCQs from the scenario introduce the concepts about to be used.
- **During:** short explanations when something happens ("Blocked: your
  `nmap -T4` scan was loud. Defenders see port scans in seconds.").
- **After: the two-sided replay**, the core learning feature. Red sees how
  the attack looked from the defender's side; Blue sees the real commands
  behind each alert:

  ```
  4:12  RED   curl "http://shop.acme.test/download?file=..%2f..%2fetc%2fpasswd"
  4:20  BLUE  ⚠ alert: path traversal pattern from 192.0.2.44
  4:31  BLUE  ✔ WAF rule on /download          → BLOCKED (exploit was 11 s from landing)
  ```

  Each step is tagged with its technique (e.g. MITRE ATT&CK T1190) and linked
  to the matching learn-path topic (section 15, pillar 1), plus a short
  write-up of the intended attack and the ideal defence.
- **Playtests measure learning, not just fun:** a few questions before and
  after a match, "play again" rate, and time to the first meaningful action.

### Similar platforms (checked Nov 25, 2026)

| Platform | What it does | Difference |
|---|---|---|
| Hack The Box Battlegrounds: Cyber Mayhem / Server Siege | attack/defence on real VMs (1v1 up to 4v4) / race to own machines | real VMs over VPN, for experienced players; both teams attack and defend at once |
| Hack The Box Threat Range | team defence exercise for SOC / DFIR | defence only; the attack is scripted |
| TryHackMe King of the Hill | everyone attacks one box, then holds it | free-for-all, not for beginners |
| TryHackMe SOC Simulator | gamified alert triage in Splunk / Elastic / Sentinel | defence only, pre-recorded scenarios, business product |
| SecGen (Leeds Beckett University) | procedurally generated vulnerable VMs from building blocks | the generation idea, but single-player VMs, not live matches |
| Microsoft CyberBattleSim | simulated network, attacker vs defender | for training AI agents, not a game for people |

**What's new here** is the combination: two humans with fixed, opposite
roles where Blue's logs come from what Red is doing right now; beginner
friendly and entirely in the browser; a generated network matched to rank in
every match; and learning built in (scenario MCQs, the two-sided replay,
links to the learn path).

### Cost and capacity (measured Nov 25, 2026)

Measured on a laptop (Ryzen 5 5600H) with the existing engine: building a
randomized terminal machine **and** playing its whole solution takes about
**0.55 ms** (about 1,800 per second on one core); `npm run ctf:check` checks
all 20 challenges in 1.2 s including Node startup.

Estimates from that: generating and testing one match (a bigger network, up
to ~10 re-rolls) is about 30 ms, once at the start. During play each command
costs well under 1 ms, so 1,000 matches at once (~500 commands/s) use roughly
a quarter of one core; connections and database writes would be the limit
first. **A normal 2–4 vCPU / 4–8 GB server is enough** (the backend's pm2
cluster). Real Docker machines (section 16) are what's heavy, and Red vs Blue
doesn't use them. Load-test before a big event.

### Risks and build order

| Risk | Level | Answer |
|---|---|---|
| Technology | low | the pieces exist and are fast (measured above) |
| Fun and balance | **main risk** | build one scenario and playtest with the team and a few students first |
| Enough players online at once | **high at first** | bots fill empty queues; scheduled "arena hours" and college events (section 14) |
| Scope | medium | don't build the generator first |

1. **Version 1:** one hand-made scenario (Apache traversal or vsftpd backdoor,
   whose sims exist) plus a seed; SOC console, telemetry, match clock, scoring.
   Answers "is it fun?".
2. **Version 2:** 3–4 hand-made scenarios, scenario MCQs, per-side SR,
   rank-based matchmaking, bots, the two-sided replay.
3. **Version 3:** the procedural generator (needs / yields blocks), once
   version 1–2 matches are proven fun. Each step is useful on its own.

### Open decisions

1. Match length: 15 minutes (above) or 20 with a longer live round.
2. First scenario: the Apache traversal or vsftpd backdoor (their sims exist,
   so only the SOC side, telemetry and match clock are new).
3. Team Battle (6v6): roles inside each side (recon, exploit / SOC analyst,
   incident responder) and whether both teams attack and defend at once.
