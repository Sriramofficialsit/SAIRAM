# Solution: Linux: Not Executable

Never served to learners.

The script's name is different for every learner (`get_flag.sh`, `unlock.sh`,
`reveal.sh` or `show_code.sh`).

1. `ls -l` shows `-rw-r--r-- ... unlock.sh`: no `x`, so it can't be run.
2. `./unlock.sh`: `Permission denied`.
3. `chmod +x unlock.sh` (`ls -l` now shows `-rwxr-xr-x`).
4. `./unlock.sh` prints the flag.

`bash unlock.sh` also works without chmod (bash reads the file instead of
running it); that's real Linux behaviour and fine.

What it teaches: read / write / execute permissions, `ls -l`, `chmod +x`, `./`.
