# Solution: Linux: Lost & Found

Never served to learners.

The path is different for every learner:
`~/Documents/projects/<project>/<folder>/<folder>/flag.txt`, among look-alike
folders.

1. `cd Documents`, `ls`, `cd projects`, `ls`... and follow the folders, or
2. `find ~ -name flag.txt` prints the full path at once.
3. `cat <that path>` prints the flag.

What it teaches: moving around with `cd`, `ls` and `pwd`; searching with `find`.
