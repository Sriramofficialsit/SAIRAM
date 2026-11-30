# Solution: NexaCorp Recon Lab (passive)

Never served to learners. Formerly the `nexacorp-passive` lab; its UI is
`frontend/components/arena/nexacorp/NexacorpPassiveLab.tsx`.

1. **DNS** (`dig nexacorp.test`): the zone lists `staging.nexacorp.test`,
   which nothing on the public site links to.
2. **Jobs:** NexaCorp's DevOps Engineer posting says the staging environment
   runs an old, unpatched **Jenkins 2.x**.
3. **People:** search NexaCorp → **Priya Raman, DevOps Engineer at NexaCorp**.
   Her profile's contact info: `PasteBucket: @praman_ops`. (Decoy: another
   Priya Raman at Kestrel Analytics, `@praman_data`.)
4. **Pastes:** author `praman_ops` → "notes (personal)":
   `staging.nexacorp.test`, `ci-admin / Stg-Deploy!2026`, job
   `customer-portal-deploy`. (Decoy: `jmorrison_ops` has `ci-admin / changeme123`
   for an unrelated test box.)
5. **Target Site:** open `staging.nexacorp.test`, sign in to Jenkins with
   `ci-admin / Stg-Deploy!2026`, open `customer-portal-deploy` → build **#214**
   → console: `export DEPLOY_TOKEN=CTF{...}`.

Flag: per learner (`"kind": "dynamic"`), shown in the build #214 console by
`sim/router.js` via `req.ctf.flag()` (different again inside each event).

What it teaches: correlating several harmless-looking public sources into
access; credentials in public pastes; unlinked hosts are still findable in DNS.
Companion: `nexacorp-active` (scanning the same staging host).
