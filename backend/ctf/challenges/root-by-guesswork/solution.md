# Solution: Linux: Root by Guesswork

Never served to learners.

The company name and founding year are different for every learner, so the
password is too (e.g. `brightleaf2019`).

1. The login banner (and `/etc/motd`) says e.g. "Brightleaf Systems: internal
   server. Serving our customers since 2019."
2. `cat it-note.txt`: the standard root password is the company name followed
   by the founding year, all lowercase.
3. `ls /root` and `cat /root/personal/flag.txt`: Permission denied.
4. `su` (or `su root`), then type `brightleaf2019` (nothing is shown while typing).
   The prompt turns into `root@...#`.
5. `cd /root/personal`, `ls`, `cat flag.txt`.

What it teaches: `su`, root and its folder `/root`, and why default or
guessable passwords are dangerous.
