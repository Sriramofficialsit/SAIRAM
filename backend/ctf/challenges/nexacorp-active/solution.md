# Solution: NexaCorp Recon Console (active)

Never served to learners. Formerly the `nexacorp-active` lab; its UI is
`frontend/components/arena/nexacorp/NexacorpActiveLab.tsx`.

1. **Scan** `staging.nexacorp.test` (203.0.113.42). The common preset (1–1024)
   finds 21, 22, 80, 443 (3306 closed). Scan the full range: **8080** and
   **31337** are open too.
2. **Banners:** 21 (FTP) says outright it is a decoy; 8080 is Jenkins 2.19.1
   (a lead, no flag); **31337** leaks `opsbackup / B4ckup#2026`.
3. **SSH** on 22 with `opsbackup / B4ckup#2026` → files `backup.txt`,
   `notes.txt`.
4. `cat backup.txt` → the flag on its last line.

Flag: per learner (`"kind": "dynamic"`), put into `backup.txt` by
`sim/router.js` via `req.ctf.flag()` (different again inside each event).

What it teaches: why a full port sweep matters (31337 is outside common
ranges), reading banners, recognising decoys, credential reuse across
services. Companion: `nexacorp-passive`.
