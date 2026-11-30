# Solution: Robots Know Best

Never served to learners.

1. The home page links only to public pages.
2. `/robots.txt` has `Disallow: /staff-backup/`.
3. `/staff-backup/` is a directory listing with `notes.txt`.
4. `/staff-backup/notes.txt` contains the flag.

The flag is **per learner** (`"kind": "dynamic"`): `sim/router.js` puts
`req.ctf.flag()` in the page, so a flag copied from someone else
is rejected.

What it teaches: `robots.txt` is a public list of places the owner would rather
you didn't look; it is not access control.
