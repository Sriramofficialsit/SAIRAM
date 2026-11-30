# Solution: Linux: Running Secrets

Never served to learners.

The program's name is different for every learner (`backup-agent`,
`sync-daemon`, `metrics-collector` or `cloud-uploader`).

1. `ps` shows only your own shell and `ps` itself.
2. `ps aux` lists every process; one of root's reads e.g.
   `/usr/local/bin/backup-agent --server 192.0.2.40 --token CTF{...}`.
   (`ps aux | grep token` narrows it down; `ps -ef` works too.)

What it teaches: processes and `ps`; any user can see every process's command
line, so secrets must never be passed as arguments.
