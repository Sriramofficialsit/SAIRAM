// npm run ctf:check
// Validates every challenge in ctf/challenges/ (the same checks the backend
// runs at startup) and lists them. Terminal challenges (sim/machine.js) are
// also played: their solve() commands must reveal the flag for a few test
// learners and reach every objective. Exits 1 if anything fails.

process.env.DOTENV_CONFIG_QUIET = "true";
require("dotenv").config({ quiet: true });

const fs = require("fs");
const path = require("path");
const { loadAll, formatErrors } = require("../ctf/loader");

const { challenges, errors } = loadAll();

for (const { manifest } of challenges) {
    const state = manifest.enabled ? "" : "  (disabled)";
    console.log(`  ✓ ${manifest.slug.padEnd(32)} ${manifest.category.padEnd(10)} ${manifest.type.padEnd(10)} ${String(manifest.points).padStart(4)} pts${state}`);
}

const usesDynamic = challenges.some((c) => c.manifest.enabled && c.manifest.flag.kind === "dynamic");
const secretOk = (process.env.CTF_FLAG_SECRET || "").length >= 32;

if (Object.keys(errors).length > 0) {
    console.error(`\n❌ Invalid challenge(s):\n${formatErrors(errors)}`);
    process.exit(1);
}

if (usesDynamic && !secretOk) {
    console.error("\n❌ A challenge uses a dynamic flag but CTF_FLAG_SECRET (32+ characters) isn't set in backend/.env");
    process.exit(1);
}

// Terminal challenges: play the solution
const terminal = challenges.filter((c) => fs.existsSync(path.join(c.dir, "sim", "machine.js")));
if (terminal.length > 0) {
    const { checkSolvable } = require("../ctf/terminal");
    const { flagFor, seedFor } = require("../ctf/flags");
    const unsolvable = {};
    for (const challenge of terminal) {
        const problems = checkSolvable(challenge, require(path.join(challenge.dir, "sim", "machine.js")), { flagFor, seedFor });
        if (problems.length) unsolvable[challenge.slug] = problems;
        else console.log(`  ✓ ${challenge.slug} is solvable (solve() played for 3 test learners and a replay)`);
    }
    if (Object.keys(unsolvable).length > 0) {
        console.error(`\n❌ Terminal challenge(s) that can't be solved:\n${formatErrors(unsolvable)}`);
        process.exit(1);
    }
}

console.log(`\n✅ ${challenges.length} challenge(s) valid`);
