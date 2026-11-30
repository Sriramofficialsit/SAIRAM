# Solution: Linux: History Repeats

Never served to learners.

The admin account's name and password are different for every learner (e.g.
`deploy` / `Monsoon@42`).

1. `history` (or `cat ~/.bash_history`, found with `ls -a`) lists the previous
   owner's commands. Among them:
   ```
   su deploy
   Monsoon@42
   ```
   They typed the password as a command after `su` had already failed.
2. `ls /home` shows the account; `ls /home/deploy` is Permission denied.
3. `su deploy`, then type `Monsoon@42`.
4. `cd ~`, `cat flag.txt`.

What it teaches: `~/.bash_history` keeps what was typed, passwords included;
never type secrets on the command line.
