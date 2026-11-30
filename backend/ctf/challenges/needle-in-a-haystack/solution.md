# Solution: Linux: Needle in a Haystack

Never served to learners.

`/var/log/webapp/server.log` has 3000 lines; the flag is on one of them (a
different line for every learner). `cat` prints too much (the output is cut
off), and `grep flag` matches the decoy "feature flag" lines too.

1. Optional: `head /var/log/webapp/server.log`, `wc -l /var/log/webapp/server.log`.
2. `grep CTF /var/log/webapp/server.log` prints the one line with the flag.
   (`cat /var/log/webapp/server.log | grep CTF` works too.)

What it teaches: `grep` to search a file; `head`, `tail` and `wc` for big files.
