# Solution: Linux: Ask Nicely

Never served to learners.

The allowed command is different for every learner: `cat`, `head`, `tail` or `grep`.

1. `cat /root/flag.txt`: Permission denied.
2. `sudo -l` shows e.g. `(root) NOPASSWD: /usr/bin/tail`: no password needed.
3. `sudo tail /root/flag.txt` (or `sudo cat ...`, `sudo head ...`,
   `sudo grep CTF /root/flag.txt`) prints the flag. Any other command under
   sudo is refused.

What it teaches: `sudo`, `sudo -l`, and that a sudo rule for a file-reading
command lets you read any file on the machine.
