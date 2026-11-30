# Postman: admin API

Postman files for trying the backend's admin API directly. The admin portal
(`/admin/...` in the frontend) uses most of these endpoints (users, organizations,
certificates, community moderation, Squads safety, CTF events); the collection lets
you call them, and the ones no page uses yet (admin creation), without the UI.
Full endpoint list and rules:
[backend README → Admin](../backend/README.md#admin-postgresql-via-prisma).

| File | What it is |
| --- | --- |
| `CyberThulir_Admin_API.postman_collection.json` | the requests (collection "CyberThulir Platform") and their variables |
| `CyberThulir_Local.postman_environment.json` | "CyberThulir Local Environment": only `baseUrl` = `http://localhost:5001` |

The environment holds nothing but `baseUrl` on purpose: an environment variable
overrides a collection variable of the same name, so anything else there would
hide the values the test scripts save (such as `testUserId`).

## Setup

1. Start the backend (`docker compose up -d`, `npm run db:setup`, `npm run dev` in `backend/`).
2. In Postman: **Import** both files, then pick **CyberThulir Local Environment**
   in the environment dropdown (top right). If you imported them before, import
   again and choose **Replace**.
3. Open the collection → **Variables** and set the two passwords. Everything
   else already points at the test accounts from `npm run db:seed`:

   | Variable | Value |
   | --- | --- |
   | `adminEmail` | `cyberthulirdev+admin@gmail.com` (`devadmin`, superior admin) — preset |
   | `adminPassword` | `SEED_PASSWORD` from `backend/.env` — **set this** |
   | `userEmail` | `devlearner` (or `devstudent`, `devpro`, ...) — preset |
   | `userPassword` | `SEED_PASSWORD` from `backend/.env` — **set this** |
   | `challengeSlug` | `nexacorp-passive` — preset (any CTF Arena challenge, e.g. `welcome-to-the-arena`) |

## Logging in

Login is two requests, in **Authentication**:

1. **Admin Login** sends the password. Its test script saves the returned
   `loginToken` to `adminLoginToken`, and a 6-digit code is emailed to the
   admin (the seeded accounts' codes arrive in the team inbox).
2. Put that code in the `adminOtp` variable, then send **Admin Verify OTP**.

That sets the `ct_admin_session` cookie, and Postman's cookie jar sends it with
every later `/api/admin` request. Requests that change something carry the
`X-CSRF-Protection: 1` header the backend requires with cookie sessions; add it
to any request you create yourself, or you get 403.

The learner requests (**Other Existing APIs**: colleges, CTF Arena, profile) work the
same way with **User Login** / **User Verify OTP** and `userOtp`, which sets
`ct_session`. The two sessions don't overwrite each other.

## Variables the requests fill in

| Variable | Saved by | Used by |
| --- | --- | --- |
| `adminLoginToken`, `adminId` | Admin Login / Admin Verify OTP | Admin Verify OTP |
| `userLoginToken`, `userId` | User Login / User Verify OTP | User Verify OTP |
| `testUserId` | List Users - All, Create User | Get / Update / 2FA / Reset Password / Delete User |
| `testOrgId` | List Organizations - All | Get Organization |
| `createdOrgId` | Create Organization - College | Update / Delete Organization |
| `reportedPostId`, `reportedCommentId` | Moderation Queue (first reported post / comment) | Moderate Post / Comment |
| `announcementId` | Create Announcement | Pin / Unpin Announcement |
| `certSerial` | List Certificates (first certificate) | Revoke / Reinstate Certificate |
| `adminSetupToken` | **you** (see below) | Set Password Using Token |

So run the list or create request of a folder before the requests that act on
one item. If the list is empty (no reports, no certificates yet), the variable
stays empty and the item requests answer 404.

**`adminSetupToken`:** after **Create Admin**, the backend terminal prints the
setup email's link (`[EMAIL] ... Local link`). Copy the `token` value from that
link into `adminSetupToken`.

## What's in it

| Folder | Covers | Needs |
| --- | --- | --- |
| Authentication | admin and learner login + OTP, logout, a check that the session is gone after logout (expects 401) | — |
| Users | list with filters, sort and paging; CSV export; get, create (student, faculty, professional, recruiter, learner), update, 2FA toggle, reset password, delete | `superior_admin` |
| Organizations | list, filter, get, create (incl. a duplicate → 409), inactivate / reactivate (cascades to members), delete | `superior_admin` |
| Other Existing APIs | colleges, CTF Arena challenges (list, get, hint, submit, reset), learner profile and change password | learner session |
| Admin Management | create admin / superior admin, duplicate (409), unauthorized (401/403), set password with valid, expired and invalid tokens | `superior_admin` for create |
| Moderation & Certificates | moderation queue; remove / restore / dismiss a reported post or comment; create, pin and unpin an announcement; list, revoke and reinstate certificates | any admin |

`devadmin` is a superior admin, so everything works with it.

## Troubleshooting

| You see | Cause | Fix |
| --- | --- | --- |
| `Could not send request` / `ECONNREFUSED` | backend not running, or no environment selected (`{{baseUrl}}` unresolved) | start the backend; pick **CyberThulir Local Environment** |
| Login: 400 "Email/username and password are required" or 401 "Invalid email or password" | `adminPassword` / `userPassword` not set, or wrong | set it to `SEED_PASSWORD` from `backend/.env` |
| 401 on every admin request | not logged in, or the session was revoked (logout, password change) | run **Admin Login** + **Admin Verify OTP** again |
| 403 on a `POST` / `PUT` / `PATCH` / `DELETE` | missing `X-CSRF-Protection: 1`, or the admin isn't a `superior_admin` | add the header; log in as `devadmin` |
| A `{{testUserId}}`-style variable stays empty although the list request ran | an old environment that still defines it overrides the collection variable | re-import the environment (it should only have `baseUrl`) |
| 404 on a moderation or certificate request | nothing reported / issued yet, so the id variable is empty | report a post as a learner in the app, or claim a certificate, then run the list request again |
| 429 Too Many Requests | rate limit on login, OTP or `/api/admin` | wait a few minutes, or restart the backend (local counters are in memory) |
| OTP "invalid or expired" | the code is older than 5 minutes, used, or 5 wrong tries | send the login request again for a new code |
