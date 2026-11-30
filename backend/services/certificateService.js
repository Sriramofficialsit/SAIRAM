const crypto = require("crypto");
const { ObjectId } = require("mongodb");

const { getMongo } = require("../config/mongodb");
const { TRACKS, findTrack } = require("../certifications/tracks");
const { findCourse } = require("../learn/curriculum");
const { findChallenge } = require("../ctf");
const learn = require("./learnProgressService");
const ctfProgress = require("./ctfProgressService");
const { findDisplayNames, findCertificateName } = require("./accountService");
const { normalizeCertificateName, validateCertificateName } = require("../utils/validation");

// Issued certificates live in MongoDB next to learn-path progress.
// Progress toward a track is never stored: it is recomputed from the
// learn path and CTF Arena solves on every request, so it can't drift.
//
// certificates: {
//   _id, serial: "CCSF-4KQ2-8XF1-9MT3", profileId: "<accountType>:<accountId>",
//   accountId, accountType, trackCode, trackTitle, level, holderName,
//   issuedAt, status: "valid" | "revoked", revokedAt, revokedReason, revokedBy,
//   kind: "event", eventId, score    (CTF Arena event certificates only:
//                                     serial "CTF-...", trackCode "CTF-1A2B3C4D")
// }
//
// The title and holder name are copied in at issue time, so a certificate
// reads the same forever even if the track or the account changes later.

const CERTIFICATES = "certificates";
const SERIAL_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"; // no 0/O, 1/I
const SERIAL_RE = /^[A-Z]{3,8}(-[2-9A-HJ-NP-Z]{4}){3}$/;
// Holder names: letters (incl. Latin-1 accents), spaces and . ' - only (the
// PDF uses standard fonts, and a name is not a place for markup); the rule
// lives in utils/validation.js, shared with the profile's certificate name.

class CertificateError extends Error {
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}

const ensureCertificateIndexes = async () => {
    await getMongo().collection(CERTIFICATES).createIndexes([
        { key: { serial: 1 }, name: "serial_unique", unique: true },
        { key: { profileId: 1, trackCode: 1 }, name: "one_per_track", unique: true },
        { key: { trackCode: 1, issuedAt: -1 }, name: "track_recent" },
        { key: { issuedAt: -1 }, name: "recent" }
    ]);
};

const profileId = (account) => `${account.accountType}:${account.userId}`;

const newSerial = (code) => {
    const bytes = crypto.randomBytes(12);
    const chars = [...bytes].map((b) => SERIAL_ALPHABET[b & 31]).join("");
    return `${code}-${chars.slice(0, 4)}-${chars.slice(4, 8)}-${chars.slice(8, 12)}`;
};

const normalizeSerial = (value) => String(value || "").trim().toUpperCase();
const isValidSerial = (serial) => SERIAL_RE.test(serial);

// ---------- progress ----------

// Everything the requirement checks need, loaded once per request
const loadEvidence = async (account) => {
    const courses = new Map();

    for (const track of TRACKS) {
        for (const req of track.requirements) {
            if (req.type === "module" && !courses.has(req.course)) {
                courses.set(req.course, null);
            }
        }
    }

    await Promise.all([...courses.keys()].map(async (slug) => {
        courses.set(slug, await learn.completedTopicIds(account, findCourse(slug)));
    }));

    const [challengeRows, issued] = await Promise.all([
        ctfProgress.listProgress(account),
        getMongo().collection(CERTIFICATES).find({ profileId: profileId(account) }).toArray()
    ]);

    return {
        topicsDone: courses,
        challengesSolved: new Set(challengeRows.filter((r) => r.status === "solved").map((r) => r.challengeSlug)),
        issued: new Map(issued.map((c) => [c.trackCode, c]))
    };
};

const checkRequirement = (req, evidence) => {
    if (req.type === "module") {
        const course = findCourse(req.course);
        const module = course.modules.find((m) => m.num === req.module);
        const doneSet = evidence.topicsDone.get(req.course);
        const done = module.topics.filter((t) => doneSet.has(t.id)).length;
        const total = module.topics.length;

        return {
            type: "module",
            label: `${course.title} · Module ${module.num}: ${module.title}`,
            detail: `${done} / ${total} topics`,
            fraction: done / total,
            done: done === total,
            href: `/learn/modules/${course.slug}#module-${module.num}`
        };
    }

    if (req.type === "challenge") {
        const { manifest } = findChallenge(req.slug);
        const done = evidence.challengesSolved.has(req.slug);

        return {
            type: "challenge",
            label: `CTF challenge: ${manifest.title}`,
            detail: done ? "Flag accepted" : `${manifest.difficulty} · ${manifest.points} pts`,
            fraction: done ? 1 : 0,
            done,
            href: `/arena/play?c=${req.slug}`
        };
    }

    // type === "track"
    const prereq = findTrack(req.code);
    const cert = evidence.issued.get(req.code);
    const done = Boolean(cert && cert.status === "valid");

    return {
        type: "track",
        label: `${prereq.code} certificate: ${prereq.title}`,
        detail: done ? "Issued" : "Not issued yet",
        fraction: done ? 1 : 0,
        done,
        href: null
    };
};

// kind "track": a certification track (tracks.js). kind "event": a CTF Arena
// event certificate (trackCode "CTF-xxxxxxxx", trackTitle the event's title,
// score = the holder's event score).
const publicCertificate = (cert) => ({
    serial: cert.serial,
    holderName: cert.holderName,
    trackCode: cert.trackCode,
    trackTitle: cert.trackTitle,
    level: cert.level,
    kind: cert.kind || "track",
    score: cert.kind === "event" ? cert.score : undefined,
    issuedAt: cert.issuedAt,
    status: cert.status,
    revokedAt: cert.revokedAt || null
});

const trackProgress = (track, evidence) => {
    const base = {
        code: track.code,
        title: track.title,
        level: track.level,
        summary: track.summary
    };

    if (track.status === "coming_soon") {
        return { ...base, state: "coming_soon", pct: 0, requirements: [], certificate: null };
    }

    const requirements = track.requirements.map((req) => checkRequirement(req, evidence));
    const pct = Math.floor(
        (requirements.reduce((sum, r) => sum + r.fraction, 0) / requirements.length) * 100
    );
    const cert = evidence.issued.get(track.code) || null;
    const prereqMissing = requirements.some((r) => r.type === "track" && !r.done);
    const allDone = requirements.every((r) => r.done);

    let state;

    if (cert) {
        state = cert.status === "revoked" ? "revoked" : "issued";
    } else if (allDone) {
        state = "ready";
    } else if (prereqMissing) {
        state = "locked";
    } else {
        state = pct > 0 ? "in_progress" : "not_started";
    }

    return {
        ...base,
        state,
        pct: cert && cert.status === "valid" ? 100 : pct,
        requirements: requirements.map(({ fraction, ...r }) => r),
        certificate: cert ? publicCertificate(cert) : null
    };
};

// GET /api/certificates - every track with the account's progress
const getOverview = async (account) => {
    const evidence = await loadEvidence(account);
    const tracks = TRACKS.map((t) => trackProgress(t, evidence));
    const suggestedName = await defaultHolderName(account);
    const events = [...evidence.issued.values()]
        .filter((c) => c.kind === "event")
        .sort((a, b) => b.issuedAt - a.issuedAt)
        .map(publicCertificate);

    return {
        tracks,
        // CTF Arena event certificates, newest first
        events,
        // Suggested name for the claim form: the profile's certificate name
        defaultName: suggestedName,
        counts: {
            issued: tracks.filter((t) => t.state === "issued").length + events.filter((c) => c.status === "valid").length,
            inProgress: tracks.filter((t) => ["in_progress", "ready", "locked"].includes(t.state)).length,
            available: tracks.filter((t) => t.state !== "coming_soon").length
        }
    };
};

// ---------- issuing ----------

const validateHolderName = (value) => {
    const name = normalizeCertificateName(value);
    const error = validateCertificateName(name);

    if (error) {
        throw new CertificateError(400, error);
    }

    return name;
};

// The name the account chose for certificates (Settings), else a
// professional's full name, else "". Never the login username: it's private,
// and it isn't a real name anyway.
const defaultHolderName = async (account) => {
    const certificateName = await findCertificateName(account);
    if (certificateName) return certificateName;

    const names = await findDisplayNames([{ accountType: account.accountType, id: account.userId }]);
    const me = names.get(profileId(account));
    return (me && me.fullName) || "";
};

// POST /api/certificates/tracks/:code/claim
// Issues the certificate if every requirement is met. Claiming again
// returns the certificate already issued.
const claim = async (account, track, requestedName) => {
    if (track.status === "coming_soon") {
        throw new CertificateError(409, "This certification isn't open yet");
    }

    const evidence = await loadEvidence(account);
    const existing = evidence.issued.get(track.code);

    if (existing) {
        if (existing.status === "revoked") {
            throw new CertificateError(409, "This certificate was revoked. Contact support if you believe this is a mistake");
        }
        return { certificate: publicCertificate(existing), created: false };
    }

    const progress = trackProgress(track, evidence);

    if (progress.state !== "ready") {
        const missing = progress.requirements.filter((r) => !r.done).length;
        throw new CertificateError(409, `Not eligible yet: ${missing} requirement${missing === 1 ? "" : "s"} left`);
    }

    return issue(account, requestedName, track.code, {
        trackCode: track.code,
        trackTitle: track.title,
        level: track.level
    });
};

// The holder's name: the one typed in the claim form, else the default above
const holderNameFor = async (account, requestedName) => {
    const holderName = requestedName || (await defaultHolderName(account));

    if (!holderName) {
        throw new CertificateError(
            400,
            "Enter the name to print on the certificate (you can save it in Settings → Public profile)"
        );
    }

    return validateHolderName(holderName);
};

// Inserts a certificate (fields: trackCode, trackTitle, level, ...); the
// serial starts with serialPrefix. One per account per trackCode (the
// one_per_track index), so a parallel claim returns the one that won.
const issue = async (account, requestedName, serialPrefix, fields) => {
    const holderName = await holderNameFor(account, requestedName);
    const collection = getMongo().collection(CERTIFICATES);

    // Retry on the (astronomically unlikely) serial collision
    for (let attempt = 0; attempt < 5; attempt += 1) {
        const doc = {
            _id: new ObjectId(),
            serial: newSerial(serialPrefix),
            profileId: profileId(account),
            accountId: account.userId,
            accountType: account.accountType,
            ...fields,
            holderName,
            issuedAt: new Date(),
            status: "valid"
        };

        try {
            await collection.insertOne(doc);
            return { certificate: publicCertificate(doc), created: true };
        } catch (error) {
            if (!error || error.code !== 11000) {
                throw error;
            }

            // A parallel claim for the same certificate won the race
            const raced = await collection.findOne({ profileId: profileId(account), trackCode: fields.trackCode });
            if (raced) {
                return { certificate: publicCertificate(raced), created: false };
            }
        }
    }

    throw new Error("Could not allocate a unique certificate serial");
};

// ---------- CTF Arena event certificates ----------

// "CTF-1A2B3C4D": unique per event, so the one_per_track index allows one
// certificate per account per event
const eventCode = (eventId) => `CTF-${String(eventId).replace(/-/g, "").slice(0, 8).toUpperCase()}`;

// This account's certificate for an event (public fields), or null
const findEventCertificate = async (account, eventId) => {
    const cert = await getMongo().collection(CERTIFICATES).findOne({ profileId: profileId(account), eventId });
    return cert ? publicCertificate(cert) : null;
};

// This account's event certificates: Map eventId -> { serial, status }
const eventCertificatesOf = async (account) => {
    const certs = await getMongo().collection(CERTIFICATES)
        .find({ profileId: profileId(account), kind: "event" }, { projection: { eventId: 1, serial: 1, status: 1 } })
        .toArray();
    return new Map(certs.map((c) => [c.eventId, { serial: c.serial, status: c.status }]));
};

// POST /api/ctf/events/:eventId/certificate. `result` is the account's
// event result: { score, solves }. Eligible once the score reaches the
// event's minimum (with at least one solve); claiming again returns it.
const claimEvent = async (account, event, requestedName, result) => {
    const existing = await getMongo().collection(CERTIFICATES).findOne({ profileId: profileId(account), eventId: event.id });

    if (existing) {
        if (existing.status === "revoked") {
            throw new CertificateError(409, "This certificate was revoked. Contact support if you believe this is a mistake");
        }
        return { certificate: publicCertificate(existing), created: false };
    }

    if (!(result.solves > 0 && result.score >= event.minScore)) {
        throw new CertificateError(409, `Not eligible yet: the certificate needs ${event.minScore} points in this event (you have ${result.score})`);
    }

    // Printed on the event's uploaded design, if it has one (the version is
    // kept, so a later design change doesn't alter this certificate)
    const templateId = await require("./certificateTemplateService").activeTemplateId(event.id);

    return issue(account, requestedName, "CTF", {
        kind: "event",
        eventId: event.id,
        trackCode: eventCode(event.id),
        trackTitle: event.title,
        level: "CTF Arena event",
        score: result.score,
        ...(templateId ? { templateId } : {})
    });
};

// ---------- lookups ----------

const findBySerial = async (serial) => {
    const value = normalizeSerial(serial);
    return isValidSerial(value) ? getMongo().collection(CERTIFICATES).findOne({ serial: value }) : null;
};

// The signed-in account's own certificate (for the PDF download)
const findOwned = async (account, serial) => {
    const cert = await findBySerial(serial);
    return cert && cert.profileId === profileId(account) ? cert : null;
};

// Public verification: only what is printed on the certificate itself
const verify = async (serial) => {
    const cert = await findBySerial(serial);
    return cert ? publicCertificate(cert) : null;
};

// ---------- admin ----------

const PAGE_SIZE = 25;

// Accounts whose public nickname contains `term` -> their profileIds
const profileIdsByNickname = async (term) => {
    const pool = require("../config/db");
    const { rows } = await pool.query(
        "SELECT account_type, account_id FROM public.account_profiles WHERE nickname ILIKE $1 LIMIT 200",
        [`%${term.replace(/[\\%_]/g, "\\$&")}%`]
    );
    return rows.map((r) => `${r.account_type}:${r.account_id}`);
};

const nicknamesFor = async (certs) => {
    const keys = certs.filter((c) => c.accountType && c.accountId).map((c) => ({ accountType: c.accountType, id: c.accountId }));
    return keys.length > 0 ? findDisplayNames(keys) : new Map();
};

// GET /api/admin/certificates?status=&kind=track|event&track=<code>&q=&page=
// q matches the serial, the printed name or the holder's nickname.
const adminList = async ({ status, kind, track, q, page }) => {
    const filter = {};

    if (["valid", "revoked"].includes(status)) {
        filter.status = status;
    }

    if (kind === "event") {
        filter.kind = "event";
    } else if (kind === "track") {
        filter.kind = { $ne: "event" };
    }

    if (track) {
        const code = String(track).trim().toUpperCase().slice(0, 20);
        filter.trackCode = findTrack(code) ? findTrack(code).code : code;
    }

    if (q) {
        const term = String(q).trim().slice(0, 80);
        const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        filter.$or = [
            { serial: normalizeSerial(term) },
            { holderName: { $regex: escaped, $options: "i" } },
            { profileId: { $in: await profileIdsByNickname(term) } }
        ];
    }

    const pageNum = Math.max(1, Math.min(Number.parseInt(page, 10) || 1, 1000));
    const collection = getMongo().collection(CERTIFICATES);
    const [items, total, byStatus, eventCodes] = await Promise.all([
        collection.find(filter).sort({ issuedAt: -1 }).skip((pageNum - 1) * PAGE_SIZE).limit(PAGE_SIZE).toArray(),
        collection.countDocuments(filter),
        collection.aggregate([{ $group: { _id: { status: "$status", event: { $eq: ["$kind", "event"] } }, n: { $sum: 1 } } }]).toArray(),
        // Events that have certificates, for the filter (title as last issued)
        collection.aggregate([
            { $match: { kind: "event" } },
            { $sort: { issuedAt: -1 } },
            { $group: { _id: "$trackCode", title: { $first: "$trackTitle" }, n: { $sum: 1 } } },
            { $sort: { title: 1 } }
        ]).toArray()
    ]);
    const names = await nicknamesFor(items);
    const count = (fn) => byStatus.filter((b) => fn(b._id)).reduce((n, b) => n + b.n, 0);

    return {
        items: items.map((c) => ({
            ...publicCertificate(c),
            accountType: c.accountType,
            accountId: c.accountId,
            nickname: (names.get(`${c.accountType}:${c.accountId}`) || {}).nickname || null,
            eventId: c.eventId || null,
            revokedReason: c.revokedReason || null
        })),
        page: pageNum,
        pageSize: PAGE_SIZE,
        total,
        stats: {
            total: count(() => true),
            valid: count((k) => k.status === "valid"),
            revoked: count((k) => k.status === "revoked"),
            tracks: count((k) => !k.event),
            events: count((k) => k.event)
        },
        options: {
            tracks: TRACKS.map((t) => ({ code: t.code, title: t.title })),
            events: eventCodes.map((e) => ({ code: e._id, title: e.title, count: e.n }))
        }
    };
};

// GET /api/admin/certificates/:serial: one certificate with who holds it and
// who revoked it. The holder's login username is included: admins see it in
// moderation too.
const adminGet = async (serial) => {
    const cert = await findBySerial(serial);
    if (!cert) return null;

    const names = await nicknamesFor([cert]);
    const holder = names.get(`${cert.accountType}:${cert.accountId}`) || null;
    let revokedByName = null;
    if (cert.revokedBy && /^[0-9a-f-]{36}$/i.test(String(cert.revokedBy))) {
        const pool = require("../config/db");
        const { rows } = await pool.query("SELECT name FROM public.admins WHERE id = $1", [cert.revokedBy]);
        revokedByName = rows[0] ? rows[0].name : null;
    } else if (cert.revokedBy === "system") {
        revokedByName = "System (account deleted)";
    }

    const track = cert.kind === "event" ? null : findTrack(cert.trackCode);
    return {
        ...publicCertificate(cert),
        accountType: cert.accountType,
        accountId: cert.accountId,
        nickname: holder ? holder.nickname : null,
        username: holder ? holder.username : null,
        accountDeleted: Boolean(cert.accountDeleted),
        eventId: cert.eventId || null,
        trackSummary: track ? track.summary : null,
        printedOnTemplate: Boolean(cert.templateId),
        revokedReason: cert.revokedReason || null,
        revokedBy: revokedByName
    };
};

const setStatus = async (serial, status, { adminId, reason }) => {
    const value = normalizeSerial(serial);

    if (!isValidSerial(value)) {
        return null;
    }

    const update = status === "revoked"
        ? { $set: { status, revokedAt: new Date(), revokedReason: reason, revokedBy: adminId } }
        : { $set: { status }, $unset: { revokedAt: "", revokedReason: "", revokedBy: "" } };

    const col = getMongo().collection(CERTIFICATES);
    const cert = await col.findOneAndUpdate(
        status === "valid" ? { serial: value, accountDeleted: { $ne: true } } : { serial: value },
        update,
        { returnDocument: "after" }
    );

    if (!cert && status === "valid" && await col.countDocuments({ serial: value }, { limit: 1 })) {
        throw new CertificateError(409, "This certificate's account was deleted, so it can't be reinstated");
    }

    return cert ? publicCertificate(cert) : null;
};

// Account deletion: certificates are revoked, not deleted, so a serial that
// was once issued still verifies as "revoked" instead of "not found". The
// holder's name is replaced, because it is the only personal data on them.
const DELETED_HOLDER_NAME = "Name removed";

const revokeForDeletedAccount = async (key, adminId) => {
    const col = getMongo().collection(CERTIFICATES);
    await col.updateMany(
        { profileId: key, status: "valid" },
        { $set: { status: "revoked", revokedAt: new Date(), revokedReason: "Account deleted", revokedBy: adminId || "system" } }
    );
    // accountDeleted blocks reinstating: there is no holder left to certify
    await col.updateMany({ profileId: key }, { $set: { holderName: DELETED_HOLDER_NAME, accountDeleted: true } });
};

module.exports = {
    revokeForDeletedAccount,
    CertificateError,
    ensureCertificateIndexes,
    getOverview,
    claim,
    claimEvent,
    findEventCertificate,
    eventCertificatesOf,
    findOwned,
    verify,
    validateHolderName,
    adminList,
    adminGet,
    findBySerial,
    setStatus,
    normalizeSerial,
    isValidSerial
};
