# CyberThulir Platform

A cybersecurity learning platform: networking learn path, a **Cyber Range** of
hands-on challenges (and time-limited **CTF Arena** events), certificates,
public profiles with achievements, community and Squads (group chat), plus an
admin portal.

| Folder | What it is | Docs |
| --- | --- | --- |
| `backend/` | Express API, PostgreSQL + MongoDB (Docker) | [backend/README.md](backend/README.md) |
| `frontend/` | Next.js web app; the networking course is in `frontend/components/courses/networking/`, one folder per topic | [frontend/README.md](frontend/README.md) |
| `backend/ctf/` | Cyber Range / CTF Arena: one folder per challenge, a simulated Linux terminal engine, flags | [backend/ctf/notes.md](backend/ctf/notes.md) |
| `postman/` | Postman collection + local environment for the admin API | [postman/README.md](postman/README.md) |

### Cyber Range & CTF Arena

The `/range` library and `/ctf` events run on a **simulated terminal** that
lives on the server (`backend/ctf/terminal/`), so files, passwords and flags
never reach the browser until they're earned, and nothing real is attacked.
Challenges are randomized per learner (so walkthroughs can't be copied) and
cover Linux basics, networking tools (`nmap`, `nc`, `curl`, `ftp`,
`traceroute`…) and a **discover-it CVE series** of real, patched
vulnerabilities (CVE-2019-14287, CVE-2011-2523, CVE-2021-41773), grouped under
a "CVE" tab. A solved Range challenge can be replayed on a fresh machine with a
new flag for practice (no extra points). Adding a challenge is a new folder —
see [backend/ctf/notes.md](backend/ctf/notes.md); `npm run ctf:check` validates
and solve-tests every one.

Reaching an event's minimum score earns its **certificate**: the player claims it
on the event page and downloads the PDF there, from the event card in `/ctf`, or
on `/certificates`. Anyone can check a serial at `/verify`. An admin can give an
event its own certificate design (an uploaded image with the printed fields placed
on it).

### Red vs Blue

Live attack / defence matches (`/red-vs-blue`). **Designed, not built yet:** the
page is a preview on sample data (`frontend/lib/redVsBlue.ts`, labelled "Preview").

- Two players share a generated company network with 2–3 hidden weaknesses.
  **Red** attacks it in the Range's simulated terminal and browser; **Blue**
  defends it from a SOC console (live logs, alerts, responses).
- **Roles are fixed for the whole match.** A duel is about 15 minutes: a 3-minute
  MCQ round for your role (a good score buys intel cards or sensors), then a
  10-minute live round.
- Each Red step shows up in Blue's logs after a delay (seconds for noisy scans,
  longer for quiet logins); exploits take 15–25 s to land, and Blue blocks them
  by applying the right response first. Blue also loses points for downtime and
  for blocking normal users.
- Every match is different: scenarios from a pool, randomized per match
  (hosts, credentials, vulnerable endpoint, flags). Separate Red and Blue
  ratings, plus a per-scenario par, keep it fair without swapping sides.
- Later, networks are **generated from building blocks** (No Man's Sky style:
  one seed rebuilds a whole match), every match is bot-tested before play,
  difficulty is matched to each side's rank, and the MCQs are generated from
  the match itself. After each match, a **two-sided replay** shows Red how the
  attack looked to Blue and Blue the commands behind each alert.
- It runs on simulation, not VMs: measured at about 0.5 ms to build and solve
  a machine, so a normal small server is enough. Built in steps: one scenario
  first (playtest for fun), then 3–4, then the generator.

Full design: [backend/ctf/notes.md → section 17](backend/ctf/notes.md#17-red-vs-blue-live-attack--defence-matches-design-agreed-nov-25-not-built).

### Admin portal

Sign in at `/admin/login` (password, then an emailed code). Pages that work on
real data:

| Page | What it does | Who |
| --- | --- | --- |
| `/admin` | Platform overview: members, activity, reports, certificates, CTF, system health | any admin |
| `/admin/users` | every account: search, filters, details, enable / disable, reset password, delete | superior admin |
| `/admin/organizations` | colleges and companies, each on its own page with members and private CTF events | superior admin |
| `/admin/certificates` | every issued certificate: PDF, revoke, reinstate | any admin |
| `/admin/ctf` | CTF Arena events, results, and each event's certificate design | any admin |
| `/admin/community`, `/admin/squads` | moderation queues, sanctions, shared-flag alerts, the audit log | any admin |

The other admin pages (labs, cert tracks, submissions, live events…) are still
design mock-ups. Admin actions are recorded in the audit log (Squads safety →
Audit log). Details: [backend/README.md → Admin](backend/README.md#admin-postgresql-via-prisma).

## Quick start

You need **Node.js 24** (see `.nvmrc`; minimum 20.19 or 22.12), **Docker Desktop**
(running), and **Git**.

```bash
# 1. Databases (PostgreSQL :5433, MongoDB :27018)
cd backend
docker compose up -d

# 2. Backend (terminal 1)
npm install
npm run db:setup            # builds or updates the database; run after every git pull
npm run dev                 # http://localhost:5001

# 3. Frontend (terminal 2, from the repo root)
cd frontend
npm install
npm run dev                 # http://localhost:10300
```

`backend/.env` is committed to this **private** repo, so there's nothing to
configure. The frontend needs no env file; it calls `http://localhost:5001` by
default.

**`npm run db:setup`** is the one database command. It builds an empty database
from the migrations and adds test accounts, brings an existing one up to date,
and if a local database is too old or out of sync to update, says why and offers
to rebuild it (it asks first and saves a backup). Local data is only test data,
so rebuilding is always safe. See [backend/database/migrations/README.md](backend/database/migrations/README.md).

> **Test accounts** (all verified, password `SEED_PASSWORD` in `backend/.env`):
> `devlearner`, `devstudent`, `devfaculty`, `devpro`, `devrecruiter`, and the admin
> `devadmin`. Their emails are `cyberthulirdev+learner@gmail.com` and so on, so login
> codes arrive in the team inbox. Other members see them by their **nicknames**
> (`CipherCat`, `PacketPilot`, `ProfFirewall`, `ShellShock`, `TalentScout`): the login
> username is never shown publicly (backend README → Public profiles). `npm run db:seed` adds them again; `npm run db:reset`
> rebuilds the local database from scratch.
>
> **First admin:** see "Run" in [backend/README.md](backend/README.md) (`npm run create-admin`).

## Something not working?

Run **`npm run doctor`** in `backend/` first. It checks Node, `.env`, Docker, both
databases, the schema (migrations applied, and the database matching
`prisma/contract.prisma`), Gmail and the ports, and prints ✅ / ⚠️ / ❌ per check
with the fix.

The backend checks its setup before it starts. Problems are printed one per line,
tagged by category:

| You see | Cause | Fix |
| --- | --- | --- |
| `[CONFIG] ...` | a value in `backend/.env` is missing, a placeholder, or too short (`JWT_SECRET`) | set it in `backend/.env` |
| `[DATABASE] Postgres not reachable` | Postgres container not running | `docker compose up -d` in `backend/` (Docker Desktop running) |
| `[DATABASE] Wrong Postgres user or password` | Postgres volume was created with a different password | see backend README → Troubleshooting |
| `[SCHEMA] Database is behind the code` | database is older than the code | `npm run db:setup` in `backend/` |
| `[CONTRACT] The database ... disagree` / `... doesn't describe: <name>` | the database differs from `backend/prisma/contract.prisma` (each line says how), usually an older local database | `npm run db:setup` in `backend/`; say yes to rebuilding it. Changed the schema yourself? See backend README → Changing the database schema |
| `[MONGO] MongoDB not reachable` / `rejected the login` | Mongo container down, or volume created with different `MONGO_*` passwords | `docker compose up -d`; see backend README → Troubleshooting |
| `[EMAIL] ...` (warning; the API still runs) | Gmail app password wrong or revoked, or no connection | check `SMTP_*` in `backend/.env` |
| Verification / reset email never arrives (login codes do) | company mail filters can delay or block emails with `http://localhost` links | open the link printed in the backend terminal (`[EMAIL] ... Local link`) |
| `[PORT] 5001 is in use` | another backend is already running | close it, or find it with `Get-NetTCPConnection -LocalPort 5001 -State Listen` and run `Stop-Process -Id <pid>` |

Other things you might see:

| You see | Cause | Fix |
| --- | --- | --- |
| `Missing script: "dev"` / `"db:setup"` / `"doctor"` | old `package.json` | `git pull` |
| Backend: `Error: Cannot find module 'bcrypt'` | a package was added (Nov 25: native `bcrypt` replaced `bcryptjs`) | `npm install` in `backend/` |
| `Could not find a production build` | old frontend `start` script (`next start`) | `git pull`, then use `npm run dev` |
| `EADDRINUSE ... :10300` | the frontend is already running | close it, or `Get-NetTCPConnection -LocalPort 10300 -State Listen` then `Stop-Process -Id <pid>` |
| Frontend: "Backend not running at http://localhost:5001" | backend isn't running | start `npm run dev` in `backend/` |
| Frontend: red **"Dev check: backend problems"** box, bottom-right (dev only) | a backend check failed (Postgres, schema, MongoDB or email) | the box says which; fix it as above |
| Frontend: "Sign in to track your progress" | not logged in | sign up / log in |
| Browser console shows a CORS error | app opened via an address the backend doesn't allow (a public IP, another port) | open `http://localhost:10300`, or from another device on your Wi-Fi `http://<this PC's Wi-Fi IP>:10300` (allowed in development) |
| Other devices can't open the site (phone, another PC) | wrong IP: `192.168.56.x` is VirtualBox's host-only network, which only VMs can reach | run `ipconfig` and use the **Wi-Fi** adapter's IPv4 address, e.g. `http://192.168.1.7:10300` |
| Frontend: "Can't resolve '@vercel/turbopack-next/internal/font/google/font'" | old code that loaded fonts from Google | stop `npm run dev`, `git pull`, delete `frontend/.next`, start again |
| Frontend: "Can't resolve '@/components/screens/networking/...'" | code from before the course moved to `components/courses/networking/` | `git pull`; see "Where to put a topic's files" in the frontend README |
| Frontend: `Cannot find module '.../app/learn/modules/networking/2-1/visualize/page.js'` (from `tsc` or `npm run dev`) | old generated types for the per-topic routes removed on Nov 18 | stop `npm run dev`, delete `frontend/.next`, start again |
| 404 at `/learn/modules/networking/2-1/visualize` (or any `<id>/visualize`) | old link: every topic is now at `/learn/modules/networking/lesson?topic=2-1&stage=visualize` | use the course map, or that URL |
| `[SEED] SEED_PASSWORD is not set` | old `backend/.env` | `git pull` |

Full list: [backend/README.md#troubleshooting](backend/README.md#troubleshooting) and
[frontend/README.md#troubleshooting](frontend/README.md#troubleshooting).

## Branches

**Everyone pushes to `Learn`. Changes reach `main` only through a pull request, which the
project lead merges once the checks pass.**

```
your work ──push──► Learn ─────PR─────┐
                                      ▼
                                     main ──(release)──► live ──► live site
                                      ▲
CTF work ──push──► ctf-arena ───PR────┘

after each merge: main ──merge──► the other branch (Learn or ctf-arena)
```

| Branch / tag | What it is |
| --- | --- |
| `Learn` | **Where everyone works.** Push your changes here |
| `ctf-arena` | CTF Arena module. Reaches `main` by pull request, like `Learn` |
| `main` | Checked, working code. Changed only by merging a pull request. Don't push to it |
| `live` | What the live website runs. Only ever moved forward to `main` by the project lead (see "Going live"). Never commit or open a PR into it |
| `module-2`, `Version-2` | content and visualization work up to Nov 16 (included in `Learn` and `main`) |
| `archive/main-2026-10-07` tag | the old `main` (admin work up to Oct 7) before it was replaced on Nov 18; its content is in `main` |
| `archive/*` tags | old branches kept for reference (`git switch -c <name> archive/<name>`) |

**`Learn` was called `Finale` until Nov 20.** If you still have `Finale` checked out, switch
over once (a push to `Finale` would quietly create a new, separate branch):

```bash
git fetch --prune
git branch -m Finale Learn
git branch -u origin/Learn Learn
```

### Working on `Learn`

Start of the day, and again right before you push:

```bash
git switch Learn
git pull
(cd backend && npm run db:setup)   # applies new migrations (offers a rebuild if your local database is off)
```

Then:

```bash
git add <your files>
git commit -m "2.4 visualize: add routing table step"   # say what changed
git pull                                                 # get everyone else's work first
(cd frontend && npx tsc --noEmit)                        # must print nothing
git push
```

Rules:

1. **Pull before you start and again right before you push.** If `git push` is rejected,
   run `git pull` and push again. **Never use `git push --force`** on `Learn`: it deletes
   other people's work.
2. **Run `npx tsc --noEmit` in `frontend/` before pushing.** A type error breaks
   `npm run build` for everyone.
3. **Stay in your own folder.** A new topic gets a new folder
   (`frontend/components/courses/networking/module-N/N-M-<name>/`) plus **one line** in
   `frontend/components/courses/networking/registry.ts`, and nothing else: no route page
   under `app/`, no redirect in `LessonScreen.tsx`, no case in `stageHref()` (frontend
   README → "Adding a topic's screen"). Don't move or rename existing folders without
   telling the team first.
4. **Shared files: small edits, tell the team first.** Everyone touches these, so they are
   where conflicts happen:
   - `frontend/components/courses/networking/registry.ts` (one line per topic; add yours, don't reorder others)
   - `frontend/components/courses/networking/lesson/LessonScreen.tsx` (the lesson player; topics don't need changes here)
   - `frontend/lib/learn.ts`, `backend/learn/curriculum.js`
   - `backend/database/migrations/` + `backend/prisma/contract.prisma` (schema changes, see the backend README)
   - `README.md`, `TODO.md`
5. **Don't commit `package-lock.json`** unless you added or removed a package
   (`git restore frontend/package-lock.json backend/package-lock.json`). Run `npm install`
   only inside `backend/` or `frontend/`: at the repo root it creates a stray
   `package-lock.json`.
6. **Scope your CSS** to your topic (`.vz41 .row`, not `.row`); see the frontend README.
7. **If `git pull` reports a conflict:** keep both sides' lines where both are needed, run the
   app, and ask the other person if unsure. Never resolve it by deleting someone else's work.
8. **Commit only what you changed.** Check `git status` / `git diff --staged` before
   committing: a file you didn't mean to edit (often an old local copy) silently undoes
   someone else's work. `git restore <file>` puts it back.
9. **Check GitHub after you push.** Every push to `Learn` runs the checks in
   `.github/workflows/checks.yml` (database built with `db:setup` + `db:check`, backend
   syntax, frontend type check + build). See the result in the repo's **Actions** tab, or
   `gh run list --branch Learn --limit 3`. A red ❌ means your push broke something: fix it first.

### Releasing to `main` (project lead)

`main` changes only through a pull request (PR), never a direct push. Use the same steps for
`Learn` and `ctf-arena`. Below, `<branch>` is the branch you're releasing and `<other>` is
the other one.

1. **Check the branch locally.**

   ```bash
   git switch <branch> && git pull
   (cd backend && npm run db:setup)
   (cd frontend && npx tsc --noEmit && npm run build)
   ```

2. **Open a PR and wait for its checks.** The PR starts its own run of the GitHub checks.

   ```bash
   gh pr create --base main --head <branch> --fill
   gh run list --branch <branch> --limit 1  # wait for the "pull_request" run to say "completed success"
   ```

3. **Merge the PR** with a normal merge. Don't squash, so `main` and the branch keep a shared
   history. Keep the branch: don't delete it after merging.

   ```bash
   gh pr merge <number> --merge
   ```

4. **Bring `main` into both branches.** Afterwards, both branches match `main`.

   ```bash
   git fetch
   git switch <branch> && git merge origin/main && git push   # picks up the PR's merge commit
   git switch <other> && git pull && git merge origin/main
   (cd frontend && npx tsc --noEmit)                          # code can clash without a conflict
   git push
   ```

Rules:

- **Never merge `Learn` and `ctf-arena` into each other.** Changes travel between them only
  through `main`, so either one can be released without the other's unfinished work.
- **Land changes to shared code on `main` first.** This covers `registry.ts`, auth, shared
  components and `backend/.env`. Release them in a small PR, then bring `main` into both
  branches.
- **Release small and often.** The longer the two branches go without a sync, the bigger the
  conflicts.

GitHub's free plan doesn't enforce branch protection on private repos, so nothing on GitHub
stops a direct push to `main` or `live`. To block mistakes on your own computer, add a
`pre-push` hook. Save this as `.git/hooks/pre-push` (it isn't committed, so set it up on each
computer):

```sh
#!/bin/sh
# main: never pushed directly. Merge to main via a GitHub PR.
# live: only fast-forwarded to exactly origin/main:
#   git fetch origin && git push origin origin/main:live
# Override deliberately (e.g. a rollback) with: git push --no-verify
zero=0000000000000000000000000000000000000000
while read local_ref local_sha remote_ref remote_sha; do
  case "$remote_ref" in
    refs/heads/main)
      echo "✋ Direct push to main is blocked. Open a PR instead." >&2
      exit 1 ;;
    refs/heads/live)
      main_sha=$(git rev-parse -q --verify refs/remotes/origin/main)
      if [ "$local_sha" = "$zero" ]; then
        echo "✋ Deleting live is blocked." >&2; exit 1
      fi
      if [ "$local_sha" != "$main_sha" ]; then
        echo "✋ live can only be set to origin/main." >&2
        echo "   Run: git fetch origin && git push origin origin/main:live" >&2
        exit 1
      fi
      if [ "$remote_sha" != "$zero" ] && ! git merge-base --is-ancestor "$remote_sha" "$local_sha"; then
        echo "✋ This would not be a fast-forward of live. Rollbacks: see README (Going live)." >&2
        exit 1
      fi ;;
  esac
done
exit 0
```

To create and merge PRs, `gh` needs a token with **Pull requests: Read and write**
permission.

### Going live (project lead)

The live website runs the `live` branch. Merging to `main` doesn't change the live site;
moving `live` forward does.

**Release:** when `main` is ready (its latest check is green and the pages work):

```bash
git fetch origin
gh run list --branch main --limit 1          # must say "completed success"
git push origin origin/main:live             # fast-forward live to main
```

Then deploy on the server (below). The `pre-push` hook above refuses anything else: setting
`live` to a commit that isn't `origin/main`, a non-fast-forward, or deleting it.

**Roll back** to the previous release (only if the live site is broken):

```bash
git fetch origin
git log --oneline origin/live -5                       # pick the commit to go back to
git push --no-verify --force origin <commit>:live      # the one case that needs --force
```

Then fix the problem on a branch and release it through `main` as usual. The next normal
release moves `live` forward again.

**The server** pulls `live` with a read-only GitHub **deploy key** (the repo is private):

1. On the server: `ssh-keygen -t ed25519 -C "cyberthulir-live"`.
2. GitHub → repo Settings → Deploy keys → Add: paste the `.pub` file, **leave "Allow write
   access" off**. A deploy key opens only this repo, read-only, so a compromised server
   can't push code or reach other repos. Don't use a personal SSH key or access token.
3. Clone once: `git clone -b live git@github.com:cyberthulirdev/Cyberthulir-Platform.git`.
   Then install pm2 (`npm install -g pm2@7.0.4`), start Redis
   (`docker compose --profile cluster up -d` in `backend/`, or a managed Redis), and start
   the API as one process per CPU core:
   `CYBERTHULIR_ENV_FILE=/etc/cyberthulir/backend.env npm run cluster`, then `pm2 save` and
   `pm2 startup` so it comes back after a reboot. See "Running several processes" in
   [backend/README.md](backend/README.md).
4. Each deploy, in the clone: `git pull`, then in `backend/` run `npm ci` and
   `npm run db:migrate` (never `db:setup`, `db:reset` or `db:seed` on the live database),
   and `npm run cluster:reload` (replaces the processes one by one, so the site stays up).

**Production secrets stay off the repo.** `backend/.env` is committed with development
values, so a `git pull` on the server would overwrite a production `.env` there. Keep the
production settings in a file outside the clone (e.g. `/etc/cyberthulir/backend.env`, readable
only by the user running the API), passed to pm2 with `CYBERTHULIR_ENV_FILE` as above, with
**new** values for every secret: database password, JWT secret, `CTF_FLAG_SECRET`, mail
credentials. Set `REDIS_URL` there too.

**Netlify** builds the frontend from `live` (Site configuration → Build & deploy → Branches:
production branch `live`). It connects through its GitHub app, so it needs no key.

**If you still have the old `main` (from before Nov 18) checked out:** `git fetch`, then
`git switch main` and `git reset --hard origin/main` once (commit or stash your own
changes first), then `git switch Learn` to work.
