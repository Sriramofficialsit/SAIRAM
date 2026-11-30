# Solution: Welcome to the Arena

Never served to learners.

1. `welcome.txt` contains `Q1RGe3czbGMwbWVfdDBfdGgzXzRyM240fQ==`.
2. The character set (A–Z, a–z, 0–9, +, /) and the `==` padding mean Base64.
3. Decode it: `echo Q1RGe3czbGMwbWVfdDBfdGgzXzRyM240fQ== | base64 -d`
   (PowerShell: `[Text.Encoding]::UTF8.GetString([Convert]::FromBase64String("Q1RGe3czbGMwbWVfdDBfdGgzXzRyM240fQ=="))`).

Flag: `CTF{w3lc0me_t0_th3_4r3n4}`

What it teaches: encoding is not encryption; recognising Base64 on sight.
