# SQL migrations

**These files are the only way a database is built.** An empty database runs
all of them in name order, starting with `000_baseline.sql` (the full schema as
of 007); an existing one runs only the ones it hasn't had yet. Every database,
on every machine and in CI, is built the same way.

```bash
cd backend
npm run db:setup                   # after every git pull: build / update / offer a rebuild
npm run db:migrate -- --status     # just list applied / pending, change nothing
```

Each file is recorded in the `schema_migrations` table, so it's safe to run any
time. The backend refuses to start while a migration is pending:

```text
[SCHEMA] Database is behind the code (not applied: 008_example.sql). Run: npm run db:setup
```

**A local database the migrations can't bring up to date** (an old one, or one
built some other way) isn't repaired by hand: `npm run db:setup` shows what's
wrong and offers to rebuild it (local only, asks first, backs up to
`../backups/`). Local data is test data; `npm run db:seed` re-creates the test
accounts. A shared or production database is never rebuilt: it only gets new
migrations.

**Databases from before `db:migrate` existed** have no `schema_migrations` table.
For those, 000–004 are detected by the table or column each one adds and recorded
without running again, so `002` doesn't clear pending logins a second time.
`005a`, `006` and `007` repair databases where that detection was wrong (built
by the old Prisma migrations).

Checksums ignore line endings, so a CRLF checkout on Windows doesn't trigger
the "changed after it was applied" warning.

**Changing the schema?** In one commit:

1. Add the next numbered file here (safe to re-run: `IF NOT EXISTS`, inside
   `BEGIN`/`COMMIT`, no psql `\` commands).
2. Make the same change in `../../prisma/contract.prisma`, then
   `npx prisma contract emit`. Use the same kind of object as the migration (a
   `UNIQUE` constraint, not a unique index; that mismatch is what `005` fixes).
3. `npm run db:setup` must end with ✅, and so must `npm run db:reset` (a new
   database gets it too). GitHub builds a new database the same way on every push.

Never edit a migration that has been pushed, `000_baseline.sql` included;
`db:migrate` warns when an applied file's contents change. If a fix must run
before an already-pushed file, give it a letter (`005a_...` runs after `005_...`
and before `006_...`).

## What each file does

| File | Changes | Data impact |
| --- | --- | --- |
| `000_baseline.sql` | the full schema as of `007` (the former `schema.sql` + `004`). Runs only on an empty database; a database that already has tables records it without running it | none |
| `001_sync_schema_constraints.sql` | removes single-table foreign keys on `password_reset_tokens` / `user_profiles`, adds `professionals.linkedin_profile`, re-creates check constraints | none |
| `002_security_hardening.sql` | hashes tokens and OTPs, adds `login_otps.attempts/resend_count/login_token_hash/last_sent_at`, adds `token_version` columns, converts every `TIMESTAMP` column to `TIMESTAMPTZ`, adds indexes, adds case-insensitive unique usernames | **deletes** pending login OTPs, email-verification links, password-reset links and admin verification links, and clears pending email changes. Accounts are kept. Fails (and rolls back) if two usernames differ only by case |
| `003_lab_progress.sql` | creates the `lab_progress` table | none |
| `004_organizations.sql` | creates `organizations` and `organization_suspended_members`, adds `organisation.organization_id` (foreign key to `organizations`) | none |
| `005_login_token_hash_constraint.sql` | makes `login_otps.login_token_hash` a `UNIQUE` constraint, as in the baseline (the former `schema.sql`; `002` created it as a unique index). Does nothing where the constraint already exists | none |
| `005a_restore_columns_skipped_by_002.sql` | for databases where `002` was recorded without running: adds the `professionals` email-change columns, makes `login_otps.otp` `TEXT` and `login_token_hash` `NOT NULL`. Runs before `006`, which needs those columns. No change on other databases | where `otp` was still `VARCHAR(6)`: deletes pending login codes |
| `006_repair_prisma_baseline_databases.sql` | repairs databases created by the old Prisma migrations: `TIMESTAMP` → `TIMESTAMPTZ`, drops their `ck_<name>_v1_<hash>` checks and re-creates the baseline ones, `organisation.current_status` `NOT NULL`, adds 002's indexes. No change on a database built from the baseline (or the former `schema.sql`) | sets a `NULL` `organisation.current_status` to `'active'`. Fails (and rolls back) if a row breaks a check or two usernames differ only by case |
| `007_restore_organization_checks.sql` | where the old Prisma migrations created `organizations` (so `004` was recorded without running): restores `004`'s `ck_organization_type_v1` / `ck_organization_status_v1` checks (`006` drops their hashed versions), the `fk_organisation_organization_id` foreign key and `organisation_organization_id_idx`. No change on other databases | none |
| `008_ctf_arena.sql` | creates `ctf_progress` (one row per account per CTF challenge: hints, attempts, score, state, solved time) and `ctf_submissions` (every flag attempt, answer stored as a SHA-256 hash). See `backend/ctf/notes.md` | copies NexaCorp rows from `lab_progress` into `ctf_progress` (`completed` becomes `solved`); `lab_progress` is not changed |
| `009_ctf_events.sql` | CTF Arena events: creates `ctf_events`, `ctf_event_challenges`, `ctf_event_participants` and `ctf_event_progress` (per-event progress, kept apart from `ctf_progress`); adds `ctf_submissions.event_id` | none |
| `010_ctf_replays.sql` | adds `ctf_progress.replays` and `replay_solved_at` (replaying a solved Cyber Range challenge on a new machine) | none |
| `011_account_profiles.sql` | creates `account_profiles` (public nickname, unique ignoring case; private certificate name; profile visibility and section toggles), one row per account | gives every existing account its current username as nickname (on a clash between account tables, the newer one gets a short suffix) |
| `012_account_avatars.sql` | adds `account_profiles.avatar_updated_at` (profile pictures live in MongoDB `avatars`; this versions their URL) | none |
| `013_squads_safety.sql` | adds `account_profiles.guidelines_version`, `guidelines_accepted_at`, `dm_privacy` (everyone / squadmates / nobody) and `ctf_events.chat_lockdown` | none (existing members accept the guidelines the next time they post in Squads) |
| `014_profile_visibility_squadmates.sql` | allows `account_profiles.visibility` = `squadmates` (profile visible only to members who share a squad with the owner) next to `public` and `private` | none |

Each file runs in a transaction. If one fails, nothing from it is kept and
`db:migrate` stops with the error (`db:setup` then offers to rebuild a local database).

> Every branch that uses the same local database is affected. Code that still
> stores plaintext tokens, or expects `TIMESTAMP` columns, may stop working
> after `002`.

## Back up first (optional)

`db:setup` (before a rebuild) and `db:reset` back up automatically to
`database/backups/<database>-<time>.sql` (gitignored); restore one with the
commands below, using that file instead of `backup.sql`. To back up by hand
(worth doing whenever the database holds data you care about), run from
`backend/`; `backup.sql` is gitignored.

```bash
docker exec cybersecurity-postgres pg_dump -U cyberuser -d cybersecurity_db > backup.sql
```

Restore:

```bash
docker exec -i cybersecurity-postgres psql -U cyberuser -d postgres -c "DROP DATABASE cybersecurity_db WITH (FORCE);" -c "CREATE DATABASE cybersecurity_db OWNER cyberuser;"
docker exec -i cybersecurity-postgres psql -U cyberuser -d cybersecurity_db < backup.sql
```

## Applying by hand (fallback)

If `npm run db:setup` / `db:migrate` can't be used, apply the files in order with
`psql` (Git Bash; in PowerShell use `Get-Content <file> -Raw | docker exec -i ...`).
On an **empty** database start with `000_baseline.sql`; on an existing one skip it
(it would fail, the tables already exist). A later `npm run db:migrate` detects
000–004 and records them; 005 onward are recorded only when `db:migrate` runs them,
which is harmless because each is safe to run again.

```bash
# empty database only:
docker exec -i cybersecurity-postgres psql -U cyberuser -d cybersecurity_db -v ON_ERROR_STOP=1 < database/migrations/000_baseline.sql
# then:
docker exec -i cybersecurity-postgres psql -U cyberuser -d cybersecurity_db -v ON_ERROR_STOP=1 < database/migrations/001_sync_schema_constraints.sql
docker exec -i cybersecurity-postgres psql -U cyberuser -d cybersecurity_db -v ON_ERROR_STOP=1 < database/migrations/002_security_hardening.sql
docker exec -i cybersecurity-postgres psql -U cyberuser -d cybersecurity_db -v ON_ERROR_STOP=1 < database/migrations/003_lab_progress.sql
docker exec -i cybersecurity-postgres psql -U cyberuser -d cybersecurity_db -v ON_ERROR_STOP=1 < database/migrations/004_organizations.sql
docker exec -i cybersecurity-postgres psql -U cyberuser -d cybersecurity_db -v ON_ERROR_STOP=1 < database/migrations/005_login_token_hash_constraint.sql
docker exec -i cybersecurity-postgres psql -U cyberuser -d cybersecurity_db -v ON_ERROR_STOP=1 < database/migrations/005a_restore_columns_skipped_by_002.sql
docker exec -i cybersecurity-postgres psql -U cyberuser -d cybersecurity_db -v ON_ERROR_STOP=1 < database/migrations/006_repair_prisma_baseline_databases.sql
docker exec -i cybersecurity-postgres psql -U cyberuser -d cybersecurity_db -v ON_ERROR_STOP=1 < database/migrations/007_restore_organization_checks.sql
docker exec -i cybersecurity-postgres psql -U cyberuser -d cybersecurity_db -v ON_ERROR_STOP=1 < database/migrations/008_ctf_arena.sql
docker exec -i cybersecurity-postgres psql -U cyberuser -d cybersecurity_db -v ON_ERROR_STOP=1 < database/migrations/009_ctf_events.sql
docker exec -i cybersecurity-postgres psql -U cyberuser -d cybersecurity_db -v ON_ERROR_STOP=1 < database/migrations/010_ctf_replays.sql
docker exec -i cybersecurity-postgres psql -U cyberuser -d cybersecurity_db -v ON_ERROR_STOP=1 < database/migrations/011_account_profiles.sql
docker exec -i cybersecurity-postgres psql -U cyberuser -d cybersecurity_db -v ON_ERROR_STOP=1 < database/migrations/012_account_avatars.sql
docker exec -i cybersecurity-postgres psql -U cyberuser -d cybersecurity_db -v ON_ERROR_STOP=1 < database/migrations/013_squads_safety.sql
docker exec -i cybersecurity-postgres psql -U cyberuser -d cybersecurity_db -v ON_ERROR_STOP=1 < database/migrations/014_profile_visibility_squadmates.sql
```
