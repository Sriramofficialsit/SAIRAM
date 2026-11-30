# Solution: Linux: Now You See Me

Never served to learners.

The hidden file's name is different for every learner (`.secret_flag`,
`.hidden_note`, `.do_not_read`, `.private` or `.backup_key`).

1. `ls` shows only `music  photos  todo.txt  where-is-it.txt`.
2. `ls -a` also shows the dotfiles: `.bashrc`, `.profile`, `.cache` and the hidden flag file.
3. `cat .secret_flag` (or whichever name it is) prints the flag.

What it teaches: names starting with `.` are hidden; `ls -a` shows them.
