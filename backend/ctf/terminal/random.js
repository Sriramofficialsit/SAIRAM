// Per-learner randomness for terminal challenges. Every value comes from the
// learner's secret seed (ctf/flags.js seedFor) and a label, so:
//   - the same learner always gets the same machine (nothing is stored),
//   - two learners get different passwords, folders, ports...,
//   - adding a new rand.pick("x", ...) never changes the other values.

const crypto = require("crypto");

const makeRandom = (seed) => {
    const bytes = (label) => crypto.createHmac("sha256", String(seed)).update(String(label)).digest();
    // A number in [0, n), from 48 bits (bias is negligible for small n)
    const below = (label, n) => bytes(label).readUIntBE(0, 6) % n;

    return {
        // rand.int("port", 20000, 40000): an integer from min to max (inclusive)
        int: (label, min, max) => min + below(label, max - min + 1),
        // rand.pick("user", ["maya", "arjun"])
        pick: (label, list) => list[below(label, list.length)],
        // rand.hex("id", 6): 6 lowercase hex characters
        hex: (label, length) => bytes(label).toString("hex").slice(0, length),
        // rand.shuffle("order", list): a copy in a per-learner order
        shuffle: (label, list) => list
            .map((item, i) => ({ item, key: bytes(`${label}:${i}`).readUIntBE(0, 6) }))
            .sort((a, b) => a.key - b.key)
            .map((entry) => entry.item)
    };
};

module.exports = { makeRandom };
