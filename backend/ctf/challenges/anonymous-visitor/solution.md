# Solution: Network: Anonymous Visitor

Never served to learners.

The flag file's name and folder are different for every learner (e.g.
`/pub/backup/access-code.txt`).

1. `nmap files.test`: `21/tcp ftp`, `22/tcp ssh`, `80/tcp http`.
2. `ftp files.test`, Name: `anonymous`, Password: anything (e.g. `guest@example.test`):
   `230 Login successful.`
3. `ls`, `cd pub`, `ls`, `cd backup`, `ls`.
4. `get access-code.txt` downloads it to your home folder (`get access-code.txt -`
   prints it instead).
5. `bye`, then `cat access-code.txt`.

What it teaches: FTP, anonymous login as a misconfiguration, downloading files.
