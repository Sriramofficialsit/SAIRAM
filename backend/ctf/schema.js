// What a challenge folder must contain, and what its challenge.json may say.
// validateChallenge() returns a list of problems (empty = valid). Used by the
// loader at startup and by `npm run ctf:check`. See ctf/notes.md for the format.

const fs = require("fs");
const path = require("path");

const CATEGORIES = ["web", "crypto", "forensics", "osint", "reversing", "pwn", "linux", "network", "misc"];
const DIFFICULTIES = ["easy", "medium", "hard", "insane"];
const TYPES = ["static", "simulated", "instance"];

// Types the platform can run today. "instance" (a container per learner)
// is phase 2; such a challenge may exist but must stay "enabled": false.
const RUNNABLE_TYPES = ["static", "simulated"];

const KEYS = ["slug", "title", "category", "difficulty", "type", "points", "flag", "hints", "objectives", "files", "author", "tags", "related", "visibility", "enabled", "cve"];

const CVE_ID_RE = /^CVE-\d{4}-\d{4,7}$/;

// Objectives: the checklist shown next to the lab. A simulated target ticks
// one with req.ctf.complete(id); solving the challenge ticks them all.
const MAX_OBJECTIVES = 8;
const OBJECTIVE_ID_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

// "range" (default): listed in the Cyber Range. "event": hidden until an event
// uses it; it joins the Range once every published event using it has ended.
const VISIBILITIES = ["range", "event"];

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
// Handout names: no folders, no leading dot, so they can't escape files/
const FILE_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/;
const SHA256_RE = /^[0-9a-fA-F]{64}$/;
const PREFIX_RE = /^[A-Za-z][A-Za-z0-9_]{0,15}$/;

const isInt = (value) => Number.isInteger(value);
const isText = (value, max) => typeof value === "string" && value.trim().length > 0 && value.length <= max;

const validateFlag = (flag, type, problems) => {
    if (!flag || typeof flag !== "object") {
        problems.push('"flag" must be an object, e.g. { "kind": "static", "sha256": "..." }');
        return;
    }

    if (flag.kind === "static") {
        if (!SHA256_RE.test(flag.sha256 || "")) {
            problems.push('"flag.sha256" must be the 64-character SHA-256 hex of the flag (npm run ctf:hash -- "<flag>")');
        }
        if (flag.value !== undefined || flag.flag !== undefined) {
            problems.push('"flag" must not contain the plaintext flag, only its sha256');
        }
    } else if (flag.kind === "dynamic") {
        if (type === "static") {
            problems.push('a "static" challenge can\'t use a dynamic flag: its handout files are the same for everyone');
        }
        if (flag.prefix !== undefined && !PREFIX_RE.test(flag.prefix)) {
            problems.push('"flag.prefix" must be letters, digits or _ (max 16), e.g. "CTF"');
        }
    } else {
        problems.push('"flag.kind" must be "static" or "dynamic"');
    }
};

const validateHints = (hints, points, problems) => {
    if (!Array.isArray(hints)) {
        problems.push('"hints" must be an array (it may be empty)');
        return;
    }

    let total = 0;
    hints.forEach((hint, i) => {
        if (!hint || !isInt(hint.cost) || hint.cost < 0 || !isText(hint.text, 500)) {
            problems.push(`hints[${i}] must be { "cost": <integer >= 0>, "text": "<up to 500 characters>" }`);
            return;
        }
        total += hint.cost;
    });

    if (isInt(points) && total > points) {
        problems.push(`hints cost ${total} in total, more than the challenge's ${points} points`);
    }
};

const validateObjectives = (objectives, problems) => {
    if (objectives === undefined) {
        return;
    }
    if (!Array.isArray(objectives) || objectives.length === 0 || objectives.length > MAX_OBJECTIVES) {
        problems.push(`"objectives" must be an array of 1-${MAX_OBJECTIVES} items (or left out)`);
        return;
    }

    const seen = new Set();
    objectives.forEach((objective, i) => {
        const keys = objective && typeof objective === "object" ? Object.keys(objective) : [];
        if (!objective || keys.some((k) => k !== "id" && k !== "text")
            || typeof objective.id !== "string" || !OBJECTIVE_ID_RE.test(objective.id) || objective.id.length > 40
            || !isText(objective.text, 120)) {
            problems.push(`objectives[${i}] must be { "id": "<lowercase-words, max 40>", "text": "<up to 120 characters>" }`);
            return;
        }
        if (seen.has(objective.id)) {
            problems.push(`objectives: id "${objective.id}" is used twice`);
        }
        seen.add(objective.id);
    });
};

// Optional CVE card: shown on the solved screen (what the learner exploited).
// { id, cvss?, affected?, fixed?, advisory? }
const validateCve = (cve, problems) => {
    if (cve === undefined) return;
    const allowed = ["id", "cvss", "affected", "fixed", "advisory"];
    if (!cve || typeof cve !== "object" || Array.isArray(cve) || Object.keys(cve).some((k) => !allowed.includes(k))) {
        problems.push(`"cve" must be an object with only: ${allowed.join(", ")}`);
        return;
    }
    if (!CVE_ID_RE.test(cve.id || "")) problems.push('"cve.id" must look like "CVE-2021-41773"');
    if (cve.cvss !== undefined && (typeof cve.cvss !== "number" || cve.cvss < 0 || cve.cvss > 10)) {
        problems.push('"cve.cvss" must be a number from 0 to 10');
    }
    for (const key of ["affected", "fixed", "advisory"]) {
        if (cve[key] !== undefined && !isText(cve[key], 200)) problems.push(`"cve.${key}" must be a short string`);
    }
    if (cve.advisory !== undefined && !/^https?:\/\//.test(cve.advisory)) problems.push('"cve.advisory" must be an http(s) URL');
};

const validateFiles = (files, dir, problems) => {
    if (!Array.isArray(files)) {
        problems.push('"files" must be an array of names in files/ (it may be empty)');
        return;
    }

    const seen = new Set();
    for (const name of files) {
        if (typeof name !== "string" || !FILE_RE.test(name)) {
            problems.push(`files: "${name}" is not a plain file name (letters, digits, . _ -)`);
            continue;
        }
        if (seen.has(name)) {
            problems.push(`files: "${name}" is listed twice`);
        }
        seen.add(name);
        if (!fs.existsSync(path.join(dir, "files", name))) {
            problems.push(`files: "${name}" is listed but files/${name} doesn't exist`);
        }
    }
};

// manifest: parsed challenge.json; dir: the challenge folder
const validateChallenge = (manifest, dir) => {
    const problems = [];
    const folder = path.basename(dir);

    if (!manifest || typeof manifest !== "object" || Array.isArray(manifest)) {
        return ["challenge.json must be a JSON object"];
    }

    for (const key of Object.keys(manifest)) {
        if (!KEYS.includes(key)) {
            problems.push(`unknown field "${key}" (allowed: ${KEYS.join(", ")})`);
        }
    }

    if (!SLUG_RE.test(manifest.slug || "") || manifest.slug.length > 60) {
        problems.push('"slug" must be lowercase words joined by hyphens, max 60 characters');
    } else if (manifest.slug !== folder) {
        problems.push(`"slug" is "${manifest.slug}" but the folder is "${folder}"; they must match`);
    }

    if (!isText(manifest.title, 80)) problems.push('"title" is required (max 80 characters)');
    if (!CATEGORIES.includes(manifest.category)) problems.push(`"category" must be one of: ${CATEGORIES.join(", ")}`);
    if (!DIFFICULTIES.includes(manifest.difficulty)) problems.push(`"difficulty" must be one of: ${DIFFICULTIES.join(", ")}`);
    if (!TYPES.includes(manifest.type)) problems.push(`"type" must be one of: ${TYPES.join(", ")}`);
    if (!isInt(manifest.points) || manifest.points < 10 || manifest.points > 1000) {
        problems.push('"points" must be an integer from 10 to 1000');
    }
    if (!isText(manifest.author, 60)) problems.push('"author" is required (who to ask about this challenge)');
    if (manifest.tags !== undefined && (!Array.isArray(manifest.tags) || !manifest.tags.every((t) => isText(t, 30)))) {
        problems.push('"tags" must be an array of short strings');
    }
    // Slugs of companion challenges (shown as links); that they exist is checked by the loader
    if (manifest.related !== undefined && (!Array.isArray(manifest.related) || !manifest.related.every((s) => SLUG_RE.test(s)))) {
        problems.push('"related" must be an array of challenge slugs');
    }
    if (manifest.visibility !== undefined && !VISIBILITIES.includes(manifest.visibility)) {
        problems.push(`"visibility" must be one of: ${VISIBILITIES.join(", ")} (default "range")`);
    }
    if (typeof manifest.enabled !== "boolean") problems.push('"enabled" must be true or false');

    validateFlag(manifest.flag, manifest.type, problems);
    validateHints(manifest.hints, manifest.points, problems);
    validateObjectives(manifest.objectives, problems);
    validateCve(manifest.cve, problems);
    validateFiles(manifest.files, dir, problems);

    // Files every challenge needs
    const readme = path.join(dir, "README.md");
    if (!fs.existsSync(readme) || fs.readFileSync(readme, "utf8").trim() === "") {
        problems.push("README.md (the description learners see) is missing or empty");
    }
    if (!fs.existsSync(path.join(dir, "solution.md"))) {
        problems.push("solution.md (the writeup, never served) is missing");
    }

    if (manifest.type === "simulated" && !fs.existsSync(path.join(dir, "sim", "router.js"))) {
        problems.push('a "simulated" challenge needs sim/router.js');
    }
    if (manifest.type === "instance" && !fs.existsSync(path.join(dir, "docker", "Dockerfile"))) {
        problems.push('an "instance" challenge needs docker/Dockerfile');
    }
    if (manifest.enabled === true && TYPES.includes(manifest.type) && !RUNNABLE_TYPES.includes(manifest.type)) {
        problems.push(`"${manifest.type}" challenges can't run yet; keep "enabled": false until the instance runner exists`);
    }

    return problems;
};

module.exports = { CATEGORIES, DIFFICULTIES, TYPES, RUNNABLE_TYPES, VISIBILITIES, validateChallenge };
