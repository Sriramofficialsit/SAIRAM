// npm run ctf:hash -- "CTF{the_flag}"
// Prints the SHA-256 to put in a static challenge's challenge.json
// ("flag": { "kind": "static", "sha256": "<this>" }). The flag itself never
// goes in challenge.json.

const { sha256 } = require("../ctf/flags");

const flag = process.argv[2];

if (!flag) {
    console.error('Usage: npm run ctf:hash -- "CTF{the_flag}"');
    process.exit(1);
}

console.log(sha256(flag.trim()));
