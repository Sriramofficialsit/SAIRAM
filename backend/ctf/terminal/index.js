// Terminal challenges: a fake Linux machine the learner drives from a terminal
// in the browser. The whole shell runs here, on the server; the browser only
// sends the typed line and shows the text that comes back, so the machine's
// files, passwords and the flag never reach the browser before they're earned.
//
// A challenge needs two files (see ctf/notes.md, "Terminal challenges"):
//   sim/machine.js   module.exports = {
//                      build: ({ flag, rand }) => ({ user, users, files, ... }),   // the machine (machine.js)
//                      objectives: { "<id>": (event, machine) => true/false },     // optional
//                      solve: (machine) => ["ls", "cat flag.txt"]                  // the commands that solve it (ctf:check)
//                    }
//   sim/router.js    module.exports = (challenge) => terminalRouter(challenge, require("./machine"));
//
// Routes (under .../challenges/<slug>/sim):
//   GET  /terminal            { banner, prompt, ask }      open the terminal
//   POST /terminal            { cmd, cancel? }  -> { output, prompt, ask, clear }
//   POST /terminal/complete   { line }          -> { line, options }   (Tab)

const express = require("express");
const { createMachine } = require("./machine");
const { makeRandom } = require("./random");
const { Session } = require("./shell");

// Rate limiting: every .../sim request goes through ctfSimLimiter (routes/ctfRoutes.js)

// The learner's machine: the same every time for the same learner and scope
const buildMachine = (mod, { flag, seed }) => createMachine(mod.build({ flag, rand: makeRandom(seed) }));

// Objective ids the session's events reached, that weren't reached before
const reachedObjectives = (mod, machine, session) => {
    const done = new Set(session.term.done || []);
    const reached = [];
    for (const [id, test] of Object.entries(mod.objectives || {})) {
        if (done.has(id)) continue;
        if (session.events.some((event) => test(event, machine))) reached.push(id);
    }
    return reached;
};

// Checks a machine module against its challenge.json when the backend starts
const validateModule = (challenge, mod) => {
    if (!mod || typeof mod.build !== "function") {
        throw new Error("sim/machine.js must export build({ flag, rand })");
    }
    if (typeof mod.solve !== "function") {
        throw new Error("sim/machine.js must export solve(machine): the commands that solve it, checked by npm run ctf:check");
    }
    const known = new Set((challenge.manifest.objectives || []).map((o) => o.id));
    for (const [id, test] of Object.entries(mod.objectives || {})) {
        if (!known.has(id)) throw new Error(`sim/machine.js objective "${id}" isn't in challenge.json "objectives"`);
        if (typeof test !== "function") throw new Error(`sim/machine.js objective "${id}" must be a function (event, machine) => boolean`);
    }
    if (challenge.manifest.flag.kind !== "dynamic") {
        throw new Error('a terminal challenge needs "flag": { "kind": "dynamic" } (its flag is shown inside the machine)');
    }
};

const terminalRouter = (challenge, mod) => {
    validateModule(challenge, mod);
    const router = express.Router();

    const open = async (req) => {
        const machine = buildMachine(mod, { flag: req.ctf.flag(), seed: req.ctf.seed() });
        const state = await req.ctf.getState();
        return new Session(machine, state.term);
    };

    const reply = (session, extra = {}) => ({
        prompt: session.prompt(),
        ask: session.ask(),
        ...extra
    });

    // Saves the terminal and ticks the objectives this command reached
    const save = async (req, session) => {
        const reached = reachedObjectives(mod, session.machine, session);
        if (reached.length) session.term.done = [...(session.term.done || []), ...reached];
        await req.ctf.mergeState({ term: session.term });
        for (const id of reached) await req.ctf.complete(id);
    };

    router.get("/terminal", async (req, res) => {
        const session = await open(req);
        res.json(reply(session, { banner: session.banner() }));
    });

    router.post("/terminal", async (req, res) => {
        const body = req.body || {};
        const session = await open(req);
        if (body.cancel === "1" || body.cancel === "true") {
            const output = session.cancel();
            await save(req, session);
            return res.json(reply(session, { output, clear: false }));
        }
        if (typeof body.cmd !== "string") {
            return res.status(400).json({ message: "Send the command as { cmd: \"...\" }" });
        }
        const result = session.run(body.cmd);
        await save(req, session);
        res.json(reply(session, { output: result.output, clear: Boolean(result.clear) }));
    });

    router.post("/terminal/complete", async (req, res) => {
        const session = await open(req);
        res.json(session.complete(typeof (req.body || {}).line === "string" ? req.body.line : ""));
    });

    return router;
};

// npm run ctf:check: plays solve() on a fresh machine for a few made-up
// learners (and one replay) and checks each one ends up seeing their own flag.
// -> list of problems (empty = solvable)
const checkSolvable = (challenge, mod, { flagFor, seedFor }) => {
    const problems = [];
    const learner = (n) => ({ accountType: "learner", userId: `ctf-check-${n}` });
    const runs = [
        { user: learner(1), replay: 0 },
        { user: learner(2), replay: 0 },
        { user: learner(3), replay: 0 },
        { user: learner(1), replay: 1 }
    ];
    if (flagFor(challenge, learner(1), null, 1) === flagFor(challenge, learner(1), null, 0)) {
        problems.push("a replay has the same flag as the first solve");
    }
    for (const { user, replay } of runs) {
        const flag = flagFor(challenge, user, null, replay);
        const machine = buildMachine(mod, { flag, seed: seedFor(challenge, user, null, replay) });
        const session = new Session(machine, null);
        const done = new Set();
        let output = "";
        for (const line of mod.solve(machine)) {
            // Without colours: grep highlights the match, which splits the flag
            output += session.run(line).output.replace(/\u001b\[[0-9;]*m/g, "");
            for (const id of reachedObjectives(mod, machine, session)) done.add(id);
            session.term.done = [...done];
            session.events = [];
        }
        if (!output.includes(flag)) {
            problems.push(`solve() didn't reveal the flag for test learner ${user.userId}${replay ? ` (replay ${replay})` : ""}. Last output:\n${output.trim().split("\n").slice(-6).join("\n")}`);
            break;
        }
        const missing = Object.keys(mod.objectives || {}).filter((id) => !done.has(id));
        if (missing.length) {
            problems.push(`solve() never reached objective(s): ${missing.join(", ")}`);
            break;
        }
    }
    return problems;
};

module.exports = { terminalRouter, buildMachine, checkSolvable, Session };
