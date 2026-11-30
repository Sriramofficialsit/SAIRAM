const pool = require("../../config/db");
const { CHALLENGES, findChallenge } = require("../../ctf");
const events = require("../../services/ctfEventService");
const progress = require("../../services/ctfProgressService");
const { rankSolves } = require("../ctfController");
const { toIso } = require("../../utils/dbTime");

// Admin: CTF Arena events (backend/ctf/notes.md section 14).
// Draft -> publish -> live -> ended. What may change depends on the phase:
//   draft, or published but not started   everything
//   published and live                     title, description, end time
//   published and ended                    title, description
// A started event can't be unpublished or deleted, so its results are kept.

const MAX_CHALLENGES = 50;

// A Range challenge with one flag for everyone: whoever solved it in the
// Range already knows the flag
const sharesRangeFlag = (challenge) =>
    challenge.manifest.flag.kind === "static" && challenge.manifest.visibility !== "event";

const challengeInfo = (challenge) => ({
    slug: challenge.slug,
    title: challenge.manifest.title,
    summary: challenge.summary,
    category: challenge.manifest.category,
    difficulty: challenge.manifest.difficulty,
    type: challenge.manifest.type,
    points: challenge.manifest.points,
    flagKind: challenge.manifest.flag.kind,
    visibility: challenge.manifest.visibility || "range",
    sharesRangeFlag: sharesRangeFlag(challenge)
});

const warningsFor = (slugs) =>
    slugs.flatMap((slug) => {
        const challenge = findChallenge(slug);
        if (!challenge) {
            return [`${slug} no longer exists or is disabled; players won't see it`];
        }
        if (sharesRangeFlag(challenge)) {
            return [`${challenge.manifest.title} has one flag for everyone and is in the Cyber Range: whoever solved it there knows the flag. Prefer a per-learner-flag or an event-only challenge.`];
        }
        return [];
    });

const totalPoints = (slugs) =>
    slugs.map(findChallenge).filter(Boolean).reduce((sum, c) => sum + c.manifest.points, 0);

const toAdmin = (event) => ({
    id: event.id,
    title: event.title,
    description: event.description,
    startsAt: toIso(event.startsAt),
    endsAt: toIso(event.endsAt),
    status: event.status,
    phase: events.phaseOf(event),
    organizationId: event.organizationId,
    minScore: event.minScore,
    chatLockdown: event.chatLockdown,
    totalPoints: totalPoints(event.challenges),
    challenges: event.challenges.map((slug) => {
        const challenge = findChallenge(slug);
        return challenge ? challengeInfo(challenge) : { slug, missing: true };
    }),
    participants: event.participants,
    publishedAt: toIso(event.publishedAt),
    createdAt: toIso(event.createdAt),
    updatedAt: toIso(event.updatedAt),
    warnings: warningsFor(event.challenges)
});

// Validates a create/update body. `allowed` limits which fields may be set.
// Returns { fields, challenges, errors }; only fields present in the body are set.
const parseBody = async (body, { allowed, current }) => {
    const errors = [];
    const fields = {};
    let challenges;
    const has = (key) => body[key] !== undefined;
    const locked = Object.keys(body).filter((key) => ["title", "description", "startsAt", "endsAt", "organizationId", "minScore", "challenges", "chatLockdown"].includes(key) && !allowed.includes(key));

    if (locked.length > 0) {
        errors.push(`These can't change once the event has started: ${locked.join(", ")}`);
        return { fields, challenges, errors };
    }

    if (has("title")) {
        const title = String(body.title).trim();
        if (!title || title.length > 120) errors.push("Title is required (up to 120 characters)");
        fields.title = title;
    }
    if (has("description")) {
        const description = String(body.description || "").trim();
        if (description.length > 5000) errors.push("Description is too long (up to 5000 characters)");
        fields.description = description;
    }
    for (const key of ["startsAt", "endsAt"]) {
        if (has(key)) {
            const date = new Date(body[key]);
            if (!body[key] || Number.isNaN(date.getTime())) errors.push(`${key} must be a date and time (ISO 8601)`);
            fields[key] = date;
        }
    }
    if (has("organizationId")) {
        const id = body.organizationId || null;
        if (id && !events.isUuid(id)) {
            errors.push("organizationId must be an organization's id, or null for everyone");
        } else if (id) {
            const { rows } = await pool.query("SELECT 1 FROM public.organizations WHERE id = $1", [id]);
            if (rows.length === 0) errors.push("That organization doesn't exist");
        }
        fields.organizationId = id;
    }
    // Every field is text: "true" / "false"
    if (has("chatLockdown")) {
        if (!["true", "false"].includes(String(body.chatLockdown))) errors.push("chatLockdown must be true or false");
        fields.chatLockdown = String(body.chatLockdown) === "true";
    }
    if (has("minScore")) {
        const minScore = String(body.minScore).trim() === "" ? NaN : Number(body.minScore);
        if (!Number.isInteger(minScore) || minScore < 0) errors.push("minScore must be a whole number, 0 or more");
        fields.minScore = minScore;
    }
    // Every API field is text (Middleware/validateInput.js), so the challenges
    // come as "slug-a,slug-b" in display order
    if (has("challenges")) {
        challenges = [...new Set(String(body.challenges || "").split(",").map((s) => s.trim()).filter(Boolean))];
        if (challenges.length > MAX_CHALLENGES) {
            errors.push(`An event can have up to ${MAX_CHALLENGES} challenges`);
        }
        const unknown = challenges.filter((slug) => !findChallenge(slug));
        if (unknown.length > 0) errors.push(`Unknown or disabled challenges: ${unknown.join(", ")}`);
    }

    // Checks across fields, against the values the event will have
    const startsAt = fields.startsAt || (current && current.startsAt);
    const endsAt = fields.endsAt || (current && current.endsAt);
    if (startsAt && endsAt && new Date(endsAt) <= new Date(startsAt)) {
        errors.push("The event must end after it starts");
    }
    const slugs = challenges || (current ? current.challenges : []);
    const minScore = fields.minScore !== undefined ? fields.minScore : current ? current.minScore : 0;
    if (slugs.length > 0 && Number.isInteger(minScore) && minScore > totalPoints(slugs)) {
        errors.push(`The certificate score (${minScore}) is more than all the challenges are worth (${totalPoints(slugs)})`);
    }

    return { fields, challenges, errors };
};

// Fields an admin may change in the event's current state
const editableFields = (event) => {
    const phase = events.phaseOf(event);
    if (event.status === "draft" || phase === "upcoming") {
        return ["title", "description", "startsAt", "endsAt", "organizationId", "minScore", "challenges", "chatLockdown"];
    }
    // Lockdown can be switched any time, even during the event
    return phase === "live" ? ["title", "description", "endsAt", "chatLockdown"] : ["title", "description", "chatLockdown"];
};

// ---------- handlers ----------

// :id -> req.ctfEvent (any status)
const loadEvent = async (req, res, next) => {
    const event = await events.getEvent(req.params.id);
    if (!event) {
        return res.status(404).json({ message: "Event not found" });
    }
    req.ctfEvent = event;
    next();
};

// GET /api/admin/ctf/challenges - the library, for the event's challenge picker
const listChallenges = (req, res) => {
    res.json({ challenges: CHALLENGES.map(challengeInfo) });
};

// GET /api/admin/ctf/organizations - for the event's audience picker (any admin;
// the full organization admin is superior_admin only)
const listOrganizations = async (req, res) => {
    const { rows } = await pool.query(
        "SELECT id, name, type FROM public.organizations WHERE status = 'active' ORDER BY name"
    );
    res.json({ organizations: rows });
};

// GET /api/admin/ctf/events
const listEvents = async (req, res) => {
    res.json({ events: (await events.listEvents()).map(toAdmin) });
};

// POST /api/admin/ctf/events - creates a draft
const createEvent = async (req, res) => {
    const body = req.body || {};
    const required = ["title", "startsAt", "endsAt"].filter((key) => body[key] === undefined || body[key] === "");
    if (required.length > 0) {
        return res.status(400).json({ message: `Required: ${required.join(", ")}` });
    }

    const { fields, challenges, errors } = await parseBody(body, { allowed: editableFields({ status: "draft" }) });
    if (errors.length > 0) {
        return res.status(400).json({ message: errors[0], errors });
    }

    const event = await events.createEvent(
        { description: "", organizationId: null, minScore: 0, chatLockdown: false, ...fields },
        challenges || [],
        req.admin.adminId
    );
    res.status(201).json({ event: toAdmin(event) });
};

// GET /api/admin/ctf/events/:id
const getEvent = (req, res) => {
    res.json({ event: toAdmin(req.ctfEvent) });
};

// PATCH /api/admin/ctf/events/:id
const updateEvent = async (req, res) => {
    const event = req.ctfEvent;
    const { fields, challenges, errors } = await parseBody(req.body || {}, { allowed: editableFields(event), current: event });
    if (errors.length > 0) {
        return res.status(400).json({ message: errors[0], errors });
    }

    const updated = await events.updateEvent(event.id, fields, challenges);
    res.json({ event: toAdmin(updated) });
};

// POST /api/admin/ctf/events/:id/publish
const publishEvent = async (req, res) => {
    const event = req.ctfEvent;
    if (event.status === "published") {
        return res.status(409).json({ message: "The event is already published" });
    }
    if (event.challenges.length === 0) {
        return res.status(400).json({ message: "Add at least one challenge before publishing" });
    }
    if (new Date(event.endsAt).getTime() <= Date.now()) {
        return res.status(400).json({ message: "The event's end time has passed; move it before publishing" });
    }
    const missing = event.challenges.filter((slug) => !findChallenge(slug));
    if (missing.length > 0) {
        return res.status(400).json({ message: `Remove challenges that no longer exist: ${missing.join(", ")}` });
    }

    res.json({ event: toAdmin(await events.setStatus(event.id, "published")) });
};

// POST /api/admin/ctf/events/:id/unpublish - only before it starts
const unpublishEvent = async (req, res) => {
    const event = req.ctfEvent;
    if (event.status !== "published") {
        return res.status(409).json({ message: "The event isn't published" });
    }
    if (events.phaseOf(event) !== "upcoming") {
        return res.status(409).json({ message: "The event has started; it can't be unpublished" });
    }
    res.json({ event: toAdmin(await events.setStatus(event.id, "draft")) });
};

// DELETE /api/admin/ctf/events/:id - drafts, or published events that haven't started
const deleteEvent = async (req, res) => {
    const event = req.ctfEvent;
    if (event.status === "published" && events.phaseOf(event) !== "upcoming") {
        return res.status(409).json({ message: "The event has started; it's kept with its results" });
    }
    await events.deleteEvent(event.id);
    res.json({ ok: true });
};

// GET /api/admin/ctf/events/:id/results - full scoreboard; who reached the certificate score
const getResults = async (req, res) => {
    const event = req.ctfEvent;
    const { entries } = await rankSolves(await progress.listSolves({ eventId: event.id }), { limit: 0, withUsername: true });

    res.json({
        event: { id: event.id, title: event.title, phase: events.phaseOf(event), minScore: event.minScore, participants: event.participants },
        entries: entries.map((e) => ({ ...e, reachedMinScore: e.score >= event.minScore }))
    });
};

module.exports = {
    loadEvent,
    listChallenges,
    listOrganizations,
    listEvents,
    createEvent,
    getEvent,
    updateEvent,
    publishEvent,
    unpublishEvent,
    deleteEvent,
    getResults
};
