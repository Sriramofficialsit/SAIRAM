# Solution: Network: Knock Knock

Never served to learners.

The hidden port and the server's IP are different for every learner; the
port is never one nmap scans by default.

1. `nmap door.test`: only `22/tcp ssh` and `80/tcp http`.
2. `curl http://door.test`: "the real door isn't one of the usual ones".
3. `nmap -p- door.test`: a third port, e.g. `41873/tcp open unknown`.
4. `nc door.test 41873`: the service says "Knock knock!" and prints the flag.

What it teaches: ports and services, nmap's default scan vs `-p-`, banner
grabbing with `nc`.
