// Flags: how a challenge's answer is stored and checked.
//
//   { "kind": "static",  "sha256": "<hex>" }   one flag for everyone; only its
//                                              hash is in the repo
//   { "kind": "dynamic", "prefix": "CTF" }     a different flag per learner:
//                                              CTF{<hmac of slug + account>}
//
// Dynamic flags can't be shared: a learner who submits someone else's flag
// gets "wrong", and the submission is logged (ctf_submissions.answer_hash).
// The challenge itself (simulated router, later a container) shows the
// learner their flag with flagFor().

const crypto = require("crypto");

const sha256 = (text) => crypto.createHash("sha256").update(String(text), "utf8").digest("hex");

// Read on use, not at require time, so `npm run ctf:check` works without it
const secret = () => {
    const value = process.env.CTF_FLAG_SECRET || "";
    if (value.length < 32) {
        throw new Error("CTF_FLAG_SECRET must be set in backend/.env (at least 32 characters)");
    }
    return value;
};

// The flag this account must submit for a dynamic challenge. Inside an event
// (scope.eventId) the flag is different again, so a Cyber Range flag, or one
// from another event, doesn't work there. After a replay (Cyber Range,
// replay > 0) it changes again, so an earlier flag doesn't solve the replay;
// replay 0 is the original flag.
const scopeSuffix = (scope, replay) =>
    (scope && scope.eventId ? `:event:${scope.eventId}` : "") + (replay > 0 ? `:replay:${replay}` : "");

const dynamicFlag = (challenge, user, scope, replay = 0) => {
    const { prefix = "CTF" } = challenge.manifest.flag;
    const mac = crypto
        .createHmac("sha256", secret())
        .update(`${challenge.slug}:${user.accountType}:${user.userId}${scopeSuffix(scope, replay)}`)
        .digest("hex")
        .slice(0, 24);
    return `${prefix}{${mac}}`;
};

// A secret per learner (and scope) for randomizing a simulated machine:
// passwords, folder names, ports (ctf/terminal/random.js). Never sent to the
// browser. Signed differently from the flag, so neither reveals the other.
// Each replay gets a new machine.
const seedFor = (challenge, user, scope, replay = 0) => {
    return crypto
        .createHmac("sha256", secret())
        .update(`seed:${challenge.slug}:${user.accountType}:${user.userId}${scopeSuffix(scope, replay)}`)
        .digest("hex");
};

// The flag to show this learner (simulated routers use req.ctf.flag(), which
// calls this with the right scope). Static flags can't be recovered from
// their hash, so a static challenge puts its flag in its own files instead.
const flagFor = (challenge, user, scope, replay = 0) => {
    if (challenge.manifest.flag.kind !== "dynamic") {
        throw new Error(`${challenge.slug}: flagFor() only works for dynamic flags`);
    }
    return dynamicFlag(challenge, user, scope, replay);
};

const safeEqual = (a, b) => {
    const left = Buffer.from(a, "utf8");
    const right = Buffer.from(b, "utf8");
    return left.length === right.length && crypto.timingSafeEqual(left, right);
};

// true when `answer` is this account's flag for the challenge (in this scope,
// and for the current replay)
const checkFlag = (challenge, user, answer, scope, replay = 0) => {
    const { flag } = challenge.manifest;

    if (flag.kind === "static") {
        return safeEqual(sha256(answer), flag.sha256.toLowerCase());
    }

    return safeEqual(answer, dynamicFlag(challenge, user, scope, replay));
};

module.exports = { sha256, checkFlag, flagFor, seedFor };
