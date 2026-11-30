// Needle in a Haystack: the flag is on one line of a 3000-line server log.
// grep CTF finds it; reading it with cat doesn't work (the output is cut off).
// Randomized per learner: user, host, the log's lines and the flag's line.

const { NAMES } = require("../../../terminal/data");

const LOG = "/var/log/webapp/server.log";
const LINES = 3000;

const MESSAGES = [
    (r) => ["INFO", "http", `GET /api/books?page=${1 + Math.floor(r() * 40)} 200 ${5 + Math.floor(r() * 90)}ms`],
    (r) => ["INFO", "http", `GET /static/app.${Math.floor(r() * 9000 + 1000)}.js 304 2ms`],
    (r) => ["INFO", "http", `POST /api/cart 201 ${20 + Math.floor(r() * 60)}ms`],
    (r) => ["INFO", "auth", `login ok user_id=${1000 + Math.floor(r() * 8999)}`],
    (r) => ["WARN", "auth", `login failed user_id=${1000 + Math.floor(r() * 8999)} (wrong password)`],
    (r) => ["INFO", "cache", `refreshed ${Math.floor(r() * 400)} keys`],
    (r) => ["WARN", "db", `slow query ${500 + Math.floor(r() * 900)}ms: SELECT * FROM orders`],
    (r) => ["INFO", "worker", `job ${Math.floor(r() * 99999)} done`],
    (r) => ["INFO", "config", `feature flag '${["dark-mode", "new-checkout", "beta-search"][Math.floor(r() * 3)]}' is ${r() < 0.5 ? "on" : "off"}`],
    (r) => ["ERROR", "mail", `could not send receipt: timeout after ${Math.floor(r() * 20) + 10}s`]
];

// A small fast PRNG (mulberry32): 3000 lines without 3000 HMACs per command
const prng = (seed) => () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const two = (n) => String(n).padStart(2, "0");

module.exports = {
    build: ({ flag, rand }) => {
        const user = rand.pick("user", NAMES);
        const r = prng(rand.int("log", 1, 2 ** 31 - 1));
        const flagLine = rand.int("flag-line", 700, 2700);
        const lines = [];
        for (let i = 0; i < LINES; i += 1) {
            const seconds = 8 * 3600 + i * 9;
            const time = `2026-11-20 ${two(Math.floor(seconds / 3600))}:${two(Math.floor(seconds / 60) % 60)}:${two(seconds % 60)}`;
            const [level, area, text] = i === flagLine
                ? ["DEBUG", "auth", `leftover debug output: ${flag}`]
                : MESSAGES[Math.floor(r() * MESSAGES.length)](r);
            lines.push(`${time} ${level.padEnd(5)} [${area}] ${text}`);
        }
        return {
            hostname: `web-${rand.int("host", 10, 99)}`,
            user,
            users: { [user]: { password: rand.hex("password", 20) } },
            files: {
                [`/home/${user}/README.txt`]: `The web server writes its log to ${LOG}.\nIt's big. Don't try to read all of it.\n`,
                "/var/log/webapp": { type: "dir" },
                [LOG]: `${lines.join("\n")}\n`,
                "/var/log/webapp/server.log.1": "(yesterday's log, already checked: nothing in it)\n"
            },
            facts: { log: LOG }
        };
    },

    objectives: {
        "open-log": (event, machine) => event.type === "read" && event.path === machine.facts.log,
        "search-log": (event, machine) => event.type === "read" && event.path === machine.facts.log && event.via === "grep"
    },

    solve: (machine) => [`head ${machine.facts.log}`, `grep CTF ${machine.facts.log}`]
};
