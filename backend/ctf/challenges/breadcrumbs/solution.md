# Solution: Network: Breadcrumbs

Never served to learners.

The pieces (from the learner's own flag) and where they sit on the route are
different for every learner.

1. `ping far-away.test` answers (the TTL hints at how many hops away it is).
2. `traceroute far-away.test` lists about ten hops; four are named
   `crumb1-xxxxxx.relay.test` ... `crumb4-xxxxxx.relay.test`, between
   ordinary routers and one hop that doesn't answer (`* * *`).
3. The flag is `CTF{` + the four 6-character pieces in order + `}`, e.g.
   `crumb1-a86a63`, `crumb2-15bb54`, `crumb3-3c4d72`, `crumb4-5a1aaa` gives
   `CTF{a86a6315bb543c4d725a1aaa}`.

`traceroute -n` shows only IP addresses, so the pieces are hidden.

What it teaches: packets travel through routers (hops); `traceroute`, `ping`.
