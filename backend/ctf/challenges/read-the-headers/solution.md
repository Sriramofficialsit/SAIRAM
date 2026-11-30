# Solution: Network: Read the Headers

Never served to learners.

The header's name is different for every learner (`X-Debug-Token`,
`X-Backend-Note`, `X-Secret-Flag` or `X-Dev-Comment`).

1. `curl http://shop.test` prints the HTML; an HTML comment says to remove
   the debug header before launch.
2. `curl -I http://shop.test` (or `curl -i`, `curl -v`, `wget -S`) shows the
   response headers, one of them e.g. `X-Debug-Token: CTF{...}`.

What it teaches: HTTP responses have headers as well as a body; `curl`.
