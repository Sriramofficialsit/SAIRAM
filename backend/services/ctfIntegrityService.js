// Shared-flag alerts (frontend/app/squads/SAFETY_PLAN.md, section 1).
//
// Dynamic flags are different for every player (and per event and replay),
// so a flag passed from one player to another is simply wrong for the second
// one. That wrong answer is still evidence: if it is exactly another
// player's flag for the same challenge in the same scope, the two shared it.
// The submitter is told nothing ("Not the flag" as usual); admins get an
// alert naming both accounts.
//
// ctf_flag_alerts (MongoDB): {
//   _id: "<range|event:id>|<slug>|<submitterKey>|<ownerKey>",
//   slug, eventId (null in the Cyber Range), submitterKey, ownerKey, ownerReplay,
//   count, firstAt, lastAt, status: "open"|"reviewed"|"dismissed", reviewedBy?, reviewedAt?, note?
// }

const pool = require("../config/db");
const { getMongo } = require("../config/mongodb");
const { flagFor } = require("../ctf/flags");
const { findChallenge } = require("../ctf");
const { findDisplayNames } = require("./accountService");

const ALERTS = "ctf_flag_alerts";
// What a dynamic flag looks like (ctf/flags.js): PREFIX{hex}
const FLAG_SHAPE = /^[A-Za-z0-9_]{1,20}\{[0-9a-f]{8,64}\}$/;

class IntegrityError extends Error {
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}

const ensureIntegrityIndexes = async () => {
    await getMongo().collection(ALERTS).createIndexes([
        { key: { status: 1, lastAt: -1 }, name: "queue" },
        { key: { submitterKey: 1 }, name: "by_submitter" },
        { key: { ownerKey: 1 }, name: "by_owner" }
    ]);
};

// Everyone else who opened this challenge in this scope (their flag exists)
const otherPlayers = async (slug, user, scope) => {
    const eventId = scope && scope.eventId;
    const { rows } = await pool.query(
        eventId
            ? `SELECT account_id, account_type, 0 AS replays FROM public.ctf_event_progress
               WHERE event_id = $1 AND challenge_slug = $2 AND NOT (account_id = $3 AND account_type = $4)`
            : `SELECT account_id, account_type, replays FROM public.ctf_progress
               WHERE challenge_slug = $1 AND NOT (account_id = $2 AND account_type = $3)`,
        eventId ? [eventId, slug, user.userId, user.accountType] : [slug, user.userId, user.accountType]
    );
    return rows;
};

// Called (in the background) after a wrong answer. Returns the owner's key
// when the answer is another player's flag, else null.
const checkSharedFlag = async (challenge, user, answer, scope) => {
    if (!challenge || challenge.manifest.flag.kind !== "dynamic" || !FLAG_SHAPE.test(answer)) return null;

    const eventId = (scope && scope.eventId) || null;
    for (const row of await otherPlayers(challenge.slug, user, scope)) {
        const owner = { accountType: row.account_type, userId: row.account_id };
        for (let replay = 0; replay <= (row.replays || 0); replay += 1) {
            if (flagFor(challenge, owner, scope, replay) !== answer) continue;

            const submitterKey = `${user.accountType}:${user.userId}`;
            const ownerKey = `${owner.accountType}:${owner.userId}`;
            const now = new Date();
            await getMongo().collection(ALERTS).updateOne(
                { _id: `${eventId ? `event:${eventId}` : "range"}|${challenge.slug}|${submitterKey}|${ownerKey}` },
                {
                    $setOnInsert: { slug: challenge.slug, eventId, submitterKey, ownerKey, firstAt: now },
                    $set: { lastAt: now, status: "open", ownerReplay: replay },
                    $inc: { count: 1 }
                },
                { upsert: true }
            );
            return ownerKey;
        }
    }
    return null;
};

// ---------- admin ----------

const keyParts = (key) => {
    const i = key.indexOf(":");
    return { accountType: key.slice(0, i), id: key.slice(i + 1) };
};

// GET /api/admin/squads/flag-alerts?status=open|reviewed|dismissed
const listAlerts = async ({ status = "open" } = {}) => {
    const wanted = ["open", "reviewed", "dismissed"].includes(status) ? status : "open";
    const alerts = await getMongo().collection(ALERTS).find({ status: wanted }).sort({ lastAt: -1 }).limit(300).toArray();

    const names = await findDisplayNames([...new Set(alerts.flatMap((a) => [a.submitterKey, a.ownerKey]))].map(keyParts));
    const person = (key) => {
        const info = names.get(key);
        return { key, nickname: info ? info.nickname : "deleted-account", username: info ? info.username : null };
    };

    const eventIds = [...new Set(alerts.map((a) => a.eventId).filter(Boolean))];
    const titles = new Map();
    if (eventIds.length) {
        const { rows } = await pool.query("SELECT id, title FROM public.ctf_events WHERE id = ANY($1::uuid[])", [eventIds]);
        for (const r of rows) titles.set(r.id, r.title);
    }

    return alerts.map((a) => {
        const challenge = findChallenge(a.slug);
        return {
            id: a._id,
            challenge: { slug: a.slug, title: challenge ? challenge.manifest.title : a.slug },
            event: a.eventId ? { id: a.eventId, title: titles.get(a.eventId) || "(deleted event)" } : null,
            submitter: person(a.submitterKey),
            owner: person(a.ownerKey),
            count: a.count,
            firstAt: a.firstAt.toISOString(),
            lastAt: a.lastAt.toISOString(),
            status: a.status,
            note: a.note || ""
        };
    });
};

// POST /api/admin/squads/flag-alerts/:id { status: reviewed|dismissed|open, note? }
const reviewAlert = async (adminId, alertId, input) => {
    const status = String((input && input.status) || "");
    if (!["reviewed", "dismissed", "open"].includes(status)) throw new IntegrityError(400, "status must be reviewed, dismissed or open");
    const note = String((input && input.note) || "").trim().slice(0, 500);

    const res = await getMongo().collection(ALERTS).findOneAndUpdate(
        { _id: String(alertId) },
        { $set: { status, note, reviewedBy: adminId, reviewedAt: new Date() } },
        { returnDocument: "after" }
    );
    if (!res) throw new IntegrityError(404, "Alert not found");

    await require("./chatModerationService").logAction({
        adminId, action: `flag-alert.${status}`, targetKey: res.submitterKey, note: note || `${res.slug}: flag of ${res.ownerKey}`
    });
    return { ok: true };
};

// Account deleted: its alerts go too
const deleteAccountData = async (key) => {
    await getMongo().collection(ALERTS).deleteMany({ $or: [{ submitterKey: key }, { ownerKey: key }] });
};

module.exports = {
    IntegrityError,
    ensureIntegrityIndexes,
    checkSharedFlag,
    listAlerts,
    reviewAlert,
    deleteAccountData
};
