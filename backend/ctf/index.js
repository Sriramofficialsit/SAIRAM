// The CTF Arena registry: every enabled, valid challenge in ctf/challenges/.
// A broken challenge stops the backend at startup with the reason, the same
// message `npm run ctf:check` prints, instead of half-working in the arena.

const { loadAll, formatErrors } = require("./loader");

const { challenges, errors } = loadAll();

if (Object.keys(errors).length > 0) {
    throw new Error(`[CTF] Invalid challenge(s), fix them or run npm run ctf:check:\n${formatErrors(errors)}`);
}

// Disabled challenges are validated but never served
const CHALLENGES = challenges.filter((challenge) => challenge.manifest.enabled);

const findChallenge = (slug) => CHALLENGES.find((challenge) => challenge.slug === slug) || null;

module.exports = { CHALLENGES, findChallenge };
