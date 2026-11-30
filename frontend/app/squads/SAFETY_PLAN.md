# Squads: safety and moderation plan

Status (Nov 25, 2026): **"before public launch" and "next" items built**;
see "Built" at the end. Decided: messages are kept (no automatic deletion),
no AI moderation for now. Squads is the
group chat (`/squads`, backend `services/chatService.js`; the code and API
still say "group").

## What happens today

| Topic | Current behaviour |
| --- | --- |
| Storage | Every squad and DM message is stored in MongoDB `chat_messages`, **forever** (no expiry) |
| Edit | Old text is **overwritten**, no history |
| Delete | Text is **erased for good**; only "deleted by whom" is kept |
| Account deleted | Its messages are blanked |
| Reporting | **None** in chat (community posts have reports and an admin queue) |
| Admins | **Can't see chat at all**; only squad owners/moderators moderate their own squad (delete, kick, ban) |
| User tools | Block in DMs; per-account rate limits on messages and squad creation |

**Biggest gap:** someone can bully and then delete before anyone reports,
and no evidence is left. Members can't report, and admins have no view.

## 1. Flag and solution sharing during events

Already in place:

- Flags are **per player** (and different again per event and per replay),
  so a copied flag is simply wrong for anyone else.
- Every submission is logged as a hash (`ctf_submissions.answer_hash`).
- Challenge machines are randomized per player.

To do:

1. **Shared-flag alert.** When a wrong flag equals *another player's* flag
   for that challenge, alert admins about both accounts (near-proof).
   Today the hash is logged but nobody checks it.
2. **Method sharing** can't be blocked technically (people can also use
   WhatsApp/Discord); make it not worth it:
   - randomize more than the flag: paths, ports, passwords, CVE variant
   - flag suspicious timing: same hard solve within a minute, same command
     sequence (terminal state is saved per player)
3. **Event lockdown** (per-event admin setting): during a live event either
   block messages matching the flag pattern (`CTF{...}`) or challenge
   keywords, with a warning, or make Squads read-only for participants.
4. **Rules + consequences:** honour code accepted at event registration;
   disqualification and certificate revocation (revoking already exists).
5. Never use **static-flag** challenges (one flag for everyone) in events.

## 2. Bullying, harassment, hate, scams, spam, doxxing, harmful links

1. **Report button** on every message (squad and DM) and member. The report
   stores a **copy of the message at that moment**, so deleting it can't
   destroy evidence. Reports go to an admin queue (reuse the community one).
2. **Keep evidence after delete/edit:** original text kept in a restricted
   store for ~90-180 days, visible only to admins handling a report.
3. **Admin moderation:** see the reported message with context; warn, mute
   for a time, suspend from chat, ban, remove a squad; every admin action in
   an audit log. Admins see **only reported conversations**, never browse
   DMs freely (privacy).
4. **Automatic filters:**
   - blocklist of slurs/abuse, including Tamil and Tanglish spellings
   - new accounts can't post links; URL shorteners blocked
   - warn when a phone number, email or address is posted (doxxing)
   - later: an AI moderation model scoring messages
5. **Trust levels / spam:** new accounts can't DM strangers until some XP or
   account age; DMs from people you share no squad with arrive as
   **requests**; limits on mass DMs.
6. **User controls:** DM privacy (everyone / squadmates / nobody), mute a
   squad, blocked users hidden inside squads too (today blocking covers DMs
   only).
7. **Squad controls:** squad rules, slow mode, approval before joining;
   faculty moderate college squads.
8. **Policy:** community guidelines + terms accepted at signup; consequence
   ladder (warning -> 24 h mute -> 7-day suspension -> ban) with an appeal;
   no discussing attacks on real systems (platform challenges only).

## 3. Privacy and law

- **No end-to-end encryption** for chat: it would make moderation and
  evidence impossible.
- **Retention:** e.g. auto-delete messages after a year unless reported;
  state it in the privacy policy.
- **India (confirm with a lawyer):** IT Rules 2021 expect a grievance officer
  and action on complaints within set deadlines (and, as understood, keeping
  removed content 180 days for investigations). DPDP Act 2023 needs
  verifiable parental consent for under-18 users (some college students
  are 17).

## Order

| Priority | Items |
| --- | --- |
| **Before public launch** | guidelines + terms at signup; report button with message copy; evidence kept after delete/edit; admin chat moderation queue (warn/mute/ban); shared-flag alerts |
| **Next** | event lockdown + flag-pattern blocking; word filter; link limits + new-account trust; DM requests and privacy |
| **Later** | AI moderation; suspicious-solve detection; automatic retention cleanup |

## Built (Nov 25, 2026)

| Item | Where |
| --- | --- |
| Report button on squad and DM messages (reason + details); a copy of the message and ~15 surrounding messages is saved; deleted messages can still be reported | `ChatScreen.tsx` (ReportDialog), `POST /api/chat/messages/:id/report` |
| Evidence kept after edit/delete: old text stored 180 days (MongoDB `chat_message_history`, auto-expires) | `services/chatModerationService.js` |
| Admin queue `/admin/squads`: reported message, its text before edits, history, surrounding messages, reporters; remove or dismiss; warn / mute 1 h, 24 h, 7 d / suspend; lift; audit log | `AdminSquadsScreen.tsx`, `/api/admin/squads/*` |
| Sanctions: muted or suspended members can read but not post, react, create squads or start DMs; they see a banner with the reason | `chat_sanctions`, `chat_notices` |
| Shared-flag alerts: a wrong answer that is another player's flag (same challenge, same scope) alerts admins with both names; the submitter only sees "Not the flag" | `services/ctfIntegrityService.js`, "Flag sharing" tab |
| Report rate limit: 20 per hour per account | `chatReportLimiter` |
| Community Guidelines page (`/guidelines`, version 1); accepted at signup (box no longer pre-ticked) and required before posting in Squads | `app/guidelines`, `GUIDELINES_VERSION`, migration 013 |
| Flag-pattern blocking (`PREFIX{...}` can't be posted in Squads) | `backend/moderation/contentRules.js` |
| Word filter: slurs and strong abuse in English, Hindi and Tamil (Tanglish), with leetspeak/stretching undone; Squads messages, squad and channel names, Community posts and comments | `contentRules.js` |
| Links: shorteners always blocked; accounts younger than 3 days can't post links | `contentRules.js`, `NEW_ACCOUNT_DAYS` |
| Event lockdown: per-event switch; while live, registered players can read Squads but not post | `ctf_events.chat_lockdown`, admin event editor |
| DM privacy (everyone / squadmates / nobody) and message requests: people who share no squad send one message, the recipient accepts or declines (declining blocks) | `account_profiles.dm_privacy`, Settings → Public profile |
| New conversations per day: 5 for new accounts, 20 otherwise | `DM_REQUESTS_PER_DAY` |
| Block from a squad's member list; blocked members' squad messages are hidden ("Show" to reveal) | `blockMember`, `blockedUids` |

Still open: AI moderation (decided: not now), suspicious-solve detection,
retention cleanup (decided: keep messages), real Terms of Service and
Privacy Policy pages (signup mentions them but they don't exist yet; they
need a lawyer).
