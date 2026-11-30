// Finds every challenge folder in ctf/challenges/, validates it and builds
// the registry. Adding a challenge = adding a folder; no shared file lists
// challenges. Folders starting with "_" (like _template) are skipped.

const fs = require("fs");
const path = require("path");
const { validateChallenge } = require("./schema");

const CHALLENGES_DIR = path.join(__dirname, "challenges");

// The README's first paragraph as plain text, for list cards (max ~160 chars)
const summarize = (markdown) => {
    const first = markdown.trim().split(/\n\s*\n/)[0] || "";
    const text = first.replace(/[*`_]/g, "").replace(/\s+/g, " ").trim();
    return text.length > 160 ? `${text.slice(0, 157).replace(/\s+\S*$/, "")}…` : text;
};

// One challenge folder -> { challenge, problems }
const loadOne = (dir) => {
    const problems = [];
    let manifest;

    try {
        manifest = JSON.parse(fs.readFileSync(path.join(dir, "challenge.json"), "utf8"));
    } catch (error) {
        const reason = error.code === "ENOENT" ? "challenge.json is missing" : `challenge.json is not valid JSON (${error.message})`;
        return { challenge: null, problems: [reason] };
    }

    problems.push(...validateChallenge(manifest, dir));
    if (problems.length > 0) {
        return { challenge: null, problems };
    }

    const description = fs.readFileSync(path.join(dir, "README.md"), "utf8");
    const challenge = {
        slug: manifest.slug,
        dir,
        manifest,
        description,
        summary: summarize(description),
        router: null
    };

    // A simulated challenge's router module exports (challenge) => express.Router()
    if (manifest.type === "simulated") {
        try {
            const makeRouter = require(path.join(dir, "sim", "router.js"));
            if (typeof makeRouter !== "function") {
                throw new Error("sim/router.js must export a function (challenge) => express.Router()");
            }
            challenge.router = makeRouter(challenge);
        } catch (error) {
            return { challenge: null, problems: [`sim/router.js failed to load: ${error.message}`] };
        }
    }

    return { challenge, problems };
};

// Every folder, valid or not. errors: { [folder]: [problem, ...] }
const loadAll = () => {
    const challenges = [];
    const errors = {};

    const folders = fs.existsSync(CHALLENGES_DIR)
        ? fs.readdirSync(CHALLENGES_DIR, { withFileTypes: true })
            .filter((entry) => entry.isDirectory() && !/^[_.]/.test(entry.name))
            .map((entry) => entry.name)
            .sort()
        : [];

    for (const folder of folders) {
        const { challenge, problems } = loadOne(path.join(CHALLENGES_DIR, folder));
        if (problems.length > 0) {
            errors[folder] = problems;
        } else {
            challenges.push(challenge);
        }
    }

    // "related" must name challenges that loaded
    const slugs = new Set(challenges.map((c) => c.slug));
    for (const challenge of challenges) {
        const missing = (challenge.manifest.related || []).filter((slug) => !slugs.has(slug) || slug === challenge.slug);
        if (missing.length > 0) {
            errors[challenge.slug] = [`"related" names unknown challenge(s): ${missing.join(", ")}`];
        }
    }

    return { challenges: challenges.filter((c) => !errors[c.slug]), errors };
};

const formatErrors = (errors) =>
    Object.entries(errors)
        .map(([folder, problems]) => `  ctf/challenges/${folder}:\n${problems.map((p) => `    - ${p}`).join("\n")}`)
        .join("\n");

module.exports = { CHALLENGES_DIR, loadAll, formatErrors };
