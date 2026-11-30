const path = require("path");
const { CHALLENGES, findChallenge } = require("../ctf");
const { sha256, checkFlag, flagFor, seedFor } = require("../ctf/flags");
const progress = require("../services/ctfProgressService");
const events = require("../services/ctfEventService");
const certificates = require("../services/certificateService");
const integrity = require("../services/ctfIntegrityService");
const { findDisplayNames } = require("../services/accountService");
const { toMillis } = require("../utils/dbTime");

// Challenges are played in one of two scopes (backend/ctf/notes.md):
//   Cyber Range   /api/ctf/challenges/:slug/...                req.scope = progress.RANGE
//   CTF event     /api/ctf/events/:eventId/challenges/:slug/... req.scope = { eventId }
// The same handlers serve both; middleware sets req.scope (and req.ctfEvent).

const SCOREBOARD_SIZE = 100;

const isEvent = (req) => Boolean(req.scope && req.scope.eventId);

// Where this challenge's API lives in the current scope
const challengeBase = (req, slug) =>
    isEvent(req) ? `/api/ctf/events/${req.scope.eventId}/challenges/${slug}` : `/api/ctf/challenges/${slug}`;

// Only revealed hints carry their text
const hintsFor = (manifest, row) => {
    const revealed = row ? row.hintsRevealed : 0;
    return manifest.hints.map((hint, i) => ({
        cost: hint.cost,
        text: i < revealed ? hint.text : null
    }));
};

// A simulated target ticks objective <id> by setting state["objective:<id>"]
// (top-level keys, so mergeState's shallow merge never drops another one).
// Solving the challenge ticks them all.
const objectiveKey = (id) => `objective:${id}`;

// During a replay they're ticked one by one again.
const objectivesFor = (manifest, row) => {
    const solved = Boolean(row && row.status === "solved") && !progress.isReplaying(row);
    const state = (row && row.state) || {};
    return (manifest.objectives || []).map((objective) => ({
        id: objective.id,
        text: objective.text,
        done: solved || state[objectiveKey(objective.id)] === true
    }));
};

const summary = (challenge, solves) => {
    const m = challenge.manifest;
    return {
        slug: m.slug,
        title: m.title,
        summary: challenge.summary,
        category: m.category,
        difficulty: m.difficulty,
        type: m.type,
        points: m.points,
        tags: m.tags || [],
        author: m.author,
        hintCount: m.hints.length,
        solves: solves || 0,
        // Based on a real CVE (grouped under "CVE" in the Range). Just the fact,
        // not the id/details — those stay hidden until solved (see getChallenge).
        cve: Boolean(m.cve)
    };
};

const solveCounts = (rows) => {
    const counts = {};
    for (const row of rows) {
        counts[row.challengeSlug] = (counts[row.challengeSlug] || 0) + 1;
    }
    return counts;
};

// Challenges listed in the Cyber Range: "visibility": "range" ones, plus
// event-only ones whose events have all ended
const rangeChallenges = async () => {
    const hidden = CHALLENGES.filter((c) => c.manifest.visibility === "event");
    const released = hidden.length > 0 ? await events.releasedSlugs() : new Set();
    return CHALLENGES.filter((c) => c.manifest.visibility !== "event" || released.has(c.slug));
};

// ---------- scope middleware ----------

const rangeScope = (req, res, next) => {
    req.scope = progress.RANGE;
    req.ctfEvent = null;
    next();
};

// :eventId -> req.ctfEvent, if this account may see it (else 404)
const loadEvent = async (req, res, next) => {
    const event = await events.getEvent(req.params.eventId);
    const organizationId = event ? await events.organizationOf(req.user) : null;

    if (!event || !events.canSee(event, organizationId)) {
        return res.status(404).json({ message: "Event not found" });
    }

    req.ctfEvent = event;
    req.eventPhase = events.phaseOf(event);
    req.scope = { eventId: event.id };
    next();
};

// Event challenges: only for registered players, once the event has started
const requireEventPlayer = async (req, res, next) => {
    if (req.eventPhase === "upcoming") {
        return res.status(403).json({ message: "This event hasn't started yet", code: "EVENT_NOT_STARTED" });
    }
    if (!(await events.isRegistered(req.ctfEvent.id, req.user))) {
        return res.status(403).json({ message: "Register for this event to play its challenges", code: "EVENT_NOT_REGISTERED" });
    }
    next();
};

// Anything that changes progress (hints, flags, simulated logins): in an
// event, only while it's live. The Range is always open.
const requireLive = (req, res, next) => {
    if (isEvent(req) && req.eventPhase !== "live") {
        return res.status(403).json({ message: "This event has ended", code: "EVENT_ENDED" });
    }
    next();
};

// :slug -> req.challenge, if it's playable in this scope (else 404)
const loadChallenge = async (req, res, next) => {
    const challenge = findChallenge(req.params.slug);
    let playable = Boolean(challenge);

    if (playable && isEvent(req)) {
        playable = req.ctfEvent.challenges.includes(challenge.slug);
    } else if (playable && challenge.manifest.visibility === "event") {
        playable = (await events.releasedSlugs()).has(challenge.slug);
    }

    if (!playable) {
        return res.status(404).json({ message: "Challenge not found" });
    }

    req.challenge = challenge;
    next();
};

// Which replay of the challenge is being played (0 = the original). Only
// the Cyber Range has replays; it changes the flag and the machine.
const replayOf = (req, row) => (isEvent(req) || !row ? 0 : row.replays || 0);

// req.ctf for simulated routers: flag, state and objectives in the current scope
const simContext = async (req, res, next) => {
    const { challenge, scope, user } = req;
    const objectiveIds = (challenge.manifest.objectives || []).map((o) => o.id);
    const replay = isEvent(req) ? 0 : replayOf(req, await progress.getProgress(user, challenge.slug, scope));
    req.ctf = {
        scope,
        replay,
        flag: () => flagFor(challenge, user, scope, replay),
        // Per-learner secret for randomizing the target (ctf/terminal/random.js)
        seed: () => seedFor(challenge, user, scope, replay),
        getState: () => progress.getState(user, challenge.slug, scope),
        mergeState: (patch) => progress.mergeState(user, challenge.slug, patch, scope),
        clearState: () => progress.clearState(user, challenge.slug, scope),
        // Ticks an objective from challenge.json; an unknown id is a bug in the router
        complete: (id) => {
            if (!objectiveIds.includes(id)) {
                throw new Error(`${challenge.slug}: req.ctf.complete("${id}"), but challenge.json has no objective with that id`);
            }
            return progress.mergeState(user, challenge.slug, { [objectiveKey(id)]: true }, scope);
        }
    };
    next();
};

// Runs the challenge's own sim/router.js
const runSim = (req, res, next) => {
    if (!req.challenge.router) {
        return res.status(404).json({ message: "This challenge has no simulated target" });
    }
    req.challenge.router(req, res, next);
};

// ---------- challenges (both scopes) ----------

// GET /api/ctf/challenges - the Cyber Range library with the learner's progress
const listChallenges = async (req, res) => {
    const [list, rows, solves] = await Promise.all([
        rangeChallenges(),
        progress.listProgress(req.user),
        progress.listSolves()
    ]);
    const mine = Object.fromEntries(rows.map((row) => [row.challengeSlug, row]));
    const counts = solveCounts(solves);

    res.json({
        challenges: list.map((challenge) => ({
            ...summary(challenge, counts[challenge.slug]),
            progress: progress.toPublic(mine[challenge.slug])
        }))
    });
};

// GET .../challenges/:slug - opening a challenge starts it (not in an ended event)
const getChallenge = async (req, res) => {
    const { manifest, description, slug } = req.challenge;
    const readOnly = isEvent(req) && req.eventPhase !== "live";
    const [row, solves] = await Promise.all([
        readOnly ? progress.getProgress(req.user, slug, req.scope) : progress.startChallenge(req.user, slug, req.scope),
        progress.listSolves(req.scope)
    ]);

    res.json({
        ...summary(req.challenge, solveCounts(solves)[slug]),
        description,
        files: manifest.files.map((name) => ({ name, url: `${challengeBase(req, slug)}/files/${name}` })),
        // Related links lead into the Range, so they're left out inside an event
        related: isEvent(req)
            ? []
            : (manifest.related || [])
                .map(findChallenge)
                .filter(Boolean)
                .map((c) => ({ slug: c.slug, title: c.manifest.title, category: c.manifest.category })),
        hints: hintsFor(manifest, row),
        objectives: objectivesFor(manifest, row),
        progress: progress.toPublic(row),
        // The CVE card is only sent once solved, so "discover it" isn't spoiled
        cve: row && row.status === "solved" ? manifest.cve || null : null,
        // Can be played again once solved (POST .../replay): Range, per-learner flags
        replayable: !isEvent(req) && manifest.flag.kind === "dynamic",
        event: isEvent(req)
            ? { id: req.ctfEvent.id, title: req.ctfEvent.title, phase: req.eventPhase, endsAt: req.ctfEvent.endsAt }
            : null
    });
};

// GET .../challenges/:slug/progress - progress and objectives only, for the
// play page to refresh after each action in a simulated target. Read-only.
const getChallengeProgress = async (req, res) => {
    const row = await progress.getProgress(req.user, req.challenge.slug, req.scope);
    res.json({
        progress: progress.toPublic(row),
        objectives: objectivesFor(req.challenge.manifest, row)
    });
};

// GET .../challenges/:slug/files/:name - a handout, only if listed in challenge.json
const downloadFile = (req, res) => {
    const { manifest, dir } = req.challenge;
    const name = req.params.name;

    if (!manifest.files.includes(name)) {
        return res.status(404).json({ message: "File not found" });
    }

    res.download(path.join(dir, "files", name), name, { dotfiles: "deny" }, (error) => {
        if (error && !res.headersSent) {
            res.status(404).json({ message: "File not found" });
        }
    });
};

// POST .../challenges/:slug/hints/:index - reveal the next hint (costs points)
const revealHint = async (req, res) => {
    const { manifest } = req.challenge;
    const index = Number(req.params.index);

    if (!Number.isInteger(index) || index < 0 || index >= manifest.hints.length) {
        return res.status(400).json({ message: "Invalid hint" });
    }

    const row = await progress.revealHint(req.user, req.challenge.slug, index, manifest.hints[index].cost, req.scope);

    if (row.hintsRevealed <= index) {
        return res.status(409).json({ message: "Reveal the earlier hints first" });
    }

    res.json({ hints: hintsFor(manifest, row), progress: progress.toPublic(row) });
};

// POST .../challenges/:slug/submit { flag }
const submitFlag = async (req, res) => {
    const answer = String((req.body && req.body.flag) || "").trim();

    if (!answer) {
        return res.status(400).json({ message: "Enter a flag" });
    }
    if (answer.length > 200) {
        return res.status(400).json({ message: "That's too long to be a flag" });
    }

    const before = await progress.getProgress(req.user, req.challenge.slug, req.scope);
    const correct = checkFlag(req.challenge, req.user, answer, req.scope, replayOf(req, before));
    let row = await progress.recordSubmission(req.user, req.challenge.slug, {
        correct,
        points: req.challenge.manifest.points,
        answerHash: sha256(answer)
    }, req.scope);

    // A wrong answer that is another player's flag means the two shared it:
    // alert the admins (after answering; the submitter isn't told)
    if (!correct) {
        const { challenge, user, scope } = req;
        setImmediate(() => integrity.checkSharedFlag(challenge, user, answer, scope)
            .catch((error) => console.error("Shared-flag check failed:", error.message)));
    }

    // A replay's flag: solved again, for nothing (score and solve time stay)
    if (correct && !isEvent(req) && progress.isReplaying(before)) {
        row = (await progress.markReplaySolved(req.user, req.challenge.slug)) || row;
    }

    res.json({
        correct,
        message: correct ? undefined : "Not the flag. Keep going.",
        progress: progress.toPublic(row),
        objectives: objectivesFor(req.challenge.manifest, row),
        // Reveal the CVE card the moment it's solved
        cve: row && row.status === "solved" ? req.challenge.manifest.cve || null : null
    });
};

// POST .../challenges/:slug/reset - sign out of the simulated services.
// Solve, score and hints are kept.
const resetChallenge = async (req, res) => {
    await progress.clearState(req.user, req.challenge.slug, req.scope);
    res.json({ ok: true });
};

// POST /api/ctf/challenges/:slug/replay - play a solved challenge again, on a
// new machine with a new flag. Earns nothing: score, solve time and revealed
// hints stay. Cyber Range only, per-learner (dynamic) flags only.
const replayChallenge = async (req, res) => {
    if (isEvent(req)) {
        return res.status(403).json({ message: "Challenges can't be replayed inside an event", code: "REPLAY_NOT_IN_EVENT" });
    }
    if (req.challenge.manifest.flag.kind !== "dynamic") {
        return res.status(409).json({ message: "This challenge has the same flag every time, so it can't be replayed", code: "REPLAY_STATIC_FLAG" });
    }

    const row = await progress.startReplay(req.user, req.challenge.slug);

    if (!row) {
        return res.status(409).json({ message: "Solve the challenge first, then you can replay it", code: "REPLAY_NOT_SOLVED" });
    }

    res.json({
        progress: progress.toPublic(row),
        objectives: objectivesFor(req.challenge.manifest, row)
    });
};

// ---------- scoreboards ----------

// Solved rows -> ranked entries (total score; ties go to whoever got there
// first). `name` is the public nickname; withUsername adds the private login
// username, for admin screens only.
const rankSolves = async (solves, { limit = SCOREBOARD_SIZE, withUsername = false } = {}) => {
    const totals = new Map();

    for (const row of solves) {
        const id = `${row.accountType}:${row.accountId}`;
        const entry = totals.get(id) || { accountId: row.accountId, accountType: row.accountType, score: 0, solves: 0, lastSolve: 0 };
        entry.score += row.score || 0;
        entry.solves += 1;
        entry.lastSolve = Math.max(entry.lastSolve, toMillis(row.solvedAt) || 0);
        totals.set(id, entry);
    }

    const ranked = [...totals.values()].sort((a, b) => b.score - a.score || a.lastSolve - b.lastSolve);
    const shown = limit ? ranked.slice(0, limit) : ranked;
    const names = await findDisplayNames(shown.map((e) => ({ accountType: e.accountType, id: e.accountId })));
    const infoOf = (e) => names.get(`${e.accountType}:${e.accountId}`);

    return {
        ranked,
        entries: shown.map((e, i) => ({
            rank: i + 1,
            accountId: e.accountId,
            accountType: e.accountType,
            name: infoOf(e) ? infoOf(e).nickname : "(deleted account)",
            avatar: infoOf(e) ? infoOf(e).avatar : null,
            ...(withUsername ? { username: infoOf(e) ? infoOf(e).username : null } : {}),
            score: e.score,
            solves: e.solves,
            lastSolveAt: e.lastSolve ? new Date(e.lastSolve).toISOString() : null
        }))
    };
};

// GET /api/ctf/scoreboard (Range) and /api/ctf/events/:eventId/scoreboard
const scoreboard = async (req, res) => {
    if (isEvent(req) && req.eventPhase === "upcoming") {
        return res.json({ entries: [], me: null });
    }

    const { ranked, entries } = await rankSolves(await progress.listSolves(req.scope));
    const isMe = (e) => e.accountId === req.user.userId && e.accountType === req.user.accountType;
    const myIndex = ranked.findIndex(isMe);

    res.json({
        entries: entries.map(({ accountId, accountType, ...e }) => ({ ...e, isMe: isMe({ accountId, accountType }) })),
        me: myIndex === -1 ? null : { rank: myIndex + 1, score: ranked[myIndex].score, solves: ranked[myIndex].solves }
    });
};

// ---------- events (players) ----------

// GET /api/ctf/events - published events this account may see
const listEvents = async (req, res) => {
    const [all, organizationId, registrations, scores, myCertificates] = await Promise.all([
        events.listEvents({ publishedOnly: true }),
        events.organizationOf(req.user),
        events.registrationsOf(req.user),
        events.scoresOf(req.user),
        certificates.eventCertificatesOf(req.user)
    ]);
    const now = Date.now();

    res.json({
        events: all
            .filter((event) => events.canSee(event, organizationId))
            .map((event) => {
                const mine = scores.get(event.id) || { score: 0, solves: 0 };
                return {
                    ...events.toPublic(event, now),
                    registered: registrations.has(event.id),
                    myScore: mine.score,
                    mySolves: mine.solves,
                    reachedMinScore: mine.score >= event.minScore && mine.solves > 0,
                    // My certificate for the event, once claimed: { serial, status }
                    certificate: myCertificates.get(event.id) || null
                };
            })
    });
};

// GET /api/ctf/events/:eventId - the event, and its challenges once it has started
const getEvent = async (req, res) => {
    const event = req.ctfEvent;
    const [registered, rows, solves, certificate] = await Promise.all([
        events.isRegistered(event.id, req.user),
        progress.listProgress(req.user, req.scope),
        progress.listSolves(req.scope),
        certificates.findEventCertificate(req.user, event.id)
    ]);
    const mine = Object.fromEntries(rows.map((row) => [row.challengeSlug, row]));
    const counts = solveCounts(solves);
    const myScore = rows.filter((r) => r.status === "solved").reduce((sum, r) => sum + (r.score || 0), 0);
    const mySolves = rows.filter((r) => r.status === "solved").length;

    res.json({
        ...events.toPublic(event),
        registered,
        myScore,
        mySolves,
        reachedMinScore: mySolves > 0 && myScore >= event.minScore,
        // The event certificate, once claimed
        certificate,
        totalPoints: event.challenges.map(findChallenge).filter(Boolean).reduce((sum, c) => sum + c.manifest.points, 0),
        // Hidden until the event starts, so event-only challenges stay secret
        challenges: req.eventPhase === "upcoming"
            ? null
            : event.challenges
                .map(findChallenge)
                .filter(Boolean)
                .map((challenge) => ({
                    ...summary(challenge, counts[challenge.slug]),
                    progress: progress.toPublic(mine[challenge.slug])
                }))
    });
};

// POST /api/ctf/events/:eventId/register - before or during the event
const registerEvent = async (req, res) => {
    if (req.eventPhase === "ended") {
        return res.status(403).json({ message: "This event has ended", code: "EVENT_ENDED" });
    }
    await events.register(req.ctfEvent.id, req.user);
    res.json({ ok: true, registered: true });
};

// POST /api/ctf/events/:eventId/certificate { name? } - claim the event
// certificate once this account's event score reaches the minimum (during
// or after the event). Claiming again returns the same certificate.
const claimEventCertificate = async (req, res) => {
    if (req.eventPhase === "upcoming") {
        return res.status(403).json({ message: "This event hasn't started yet", code: "EVENT_NOT_STARTED" });
    }
    if (!(await events.isRegistered(req.ctfEvent.id, req.user))) {
        return res.status(403).json({ message: "Only players registered for this event can claim its certificate", code: "EVENT_NOT_REGISTERED" });
    }

    const solved = (await progress.listProgress(req.user, req.scope)).filter((r) => r.status === "solved");
    const result = { score: solved.reduce((sum, r) => sum + (r.score || 0), 0), solves: solved.length };
    const name = req.body && req.body.name ? req.body.name : null;

    try {
        const claimed = await certificates.claimEvent(req.user, req.ctfEvent, name, result);
        res.status(claimed.created ? 201 : 200).json(claimed);
    } catch (error) {
        if (error instanceof certificates.CertificateError) {
            return res.status(error.status).json({ message: error.message });
        }
        throw error;
    }
};

module.exports = {
    claimEventCertificate,
    rangeScope,
    loadEvent,
    requireEventPlayer,
    requireLive,
    loadChallenge,
    simContext,
    runSim,
    listChallenges,
    getChallenge,
    getChallengeProgress,
    downloadFile,
    revealHint,
    submitFlag,
    resetChallenge,
    replayChallenge,
    scoreboard,
    rankSolves,
    listEvents,
    getEvent,
    registerEvent
};
