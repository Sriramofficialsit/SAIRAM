// Squads (chat) safety: reports, evidence, sanctions and the admin queue.
// Plan and reasoning: frontend/app/squads/SAFETY_PLAN.md.
//
// chat_message_history: { _id, messageId, roomType, roomId, groupId?, authorKey,
//                         action: "edit"|"delete", body, sharedPost, by, at }
//   The text a message had before it was edited or deleted, so abuse can't be
//   erased before someone reports it. Expires after HISTORY_DAYS. Only admins
//   handling a report ever see it.
// chat_reports: { _id, messageId, roomType, roomId, groupId?, groupName?, reporterKey,
//                 authorKey, reason, details, snapshot: { body, sharedPost, createdAt,
//                 editedAt, deleted }, context: [{ id, authorKey, body, createdAt, deleted }],
//                 status: "open"|"resolved", createdAt, resolvedAt, resolvedBy, resolution }
//   One per reporter per message. The snapshot and the surrounding messages
//   are copied when the report is made: deleting the message later doesn't
//   remove the evidence.
// chat_sanctions: { _id: memberKey, mutedUntil: Date|null, suspended: bool, updatedAt }
//   Muted or suspended members can read but not post, react, create squads
//   or start DMs.
// chat_notices: { _id, memberKey, kind: "warning"|"muted"|"suspended"|"lifted",
//                 reason, until?, at, seenAt? }   shown to the member in Squads
// chat_moderation_log: { _id, at, adminId, action, targetKey?, messageId?, reportIds?,
//                        sanction?, note? }       audit trail of every admin action
//
// Admins never browse chats: they see reported messages, their surrounding
// messages and their edit/delete history, nothing else.

const { ObjectId } = require("mongodb");
const pool = require("../config/db");
const { getMongo } = require("../config/mongodb");
const { findDisplayNames, ACCOUNT_TABLES } = require("./accountService");
const realtime = require("./realtime");
const rules = require("../moderation/contentRules");

// Bump when the Community Guidelines change in a way members must re-accept
// (frontend/app/guidelines). Posting in Squads needs this version.
const GUIDELINES_VERSION = 1;
// Accounts younger than this can't post links and get fewer new DMs a day
const NEW_ACCOUNT_DAYS = 3;
const DM_REQUESTS_PER_DAY = { trusted: 20, new: 5 };

const C = {
    messages: "chat_messages",
    groups: "chat_groups",
    history: "chat_message_history",
    reports: "chat_reports",
    sanctions: "chat_sanctions",
    notices: "chat_notices",
    log: "chat_moderation_log"
};

const HISTORY_DAYS = 180;
const CONTEXT_BEFORE = 10;
const CONTEXT_AFTER = 5;

const REASONS = {
    harassment: "Bullying or harassment",
    hate: "Hate or discrimination",
    sexual: "Sexual or inappropriate content",
    spam: "Spam or scam",
    "personal-info": "Sharing someone's personal information",
    cheating: "Sharing flags or solutions during an event",
    other: "Something else"
};

// What an admin can do to the author when resolving a report
const SANCTIONS = {
    none: null,
    warn: { kind: "warning" },
    "mute-1h": { kind: "muted", ms: 60 * 60 * 1000, label: "1 hour" },
    "mute-24h": { kind: "muted", ms: 24 * 60 * 60 * 1000, label: "24 hours" },
    "mute-7d": { kind: "muted", ms: 7 * 24 * 60 * 60 * 1000, label: "7 days" },
    suspend: { kind: "suspended" }
};

class ModerationError extends Error {
    constructor(status, message, code) {
        super(message);
        this.status = status;
        // e.g. GUIDELINES_REQUIRED, so the app can show the guidelines
        if (code) this.code = code;
    }
}

const ensureModerationIndexes = async () => {
    const db = getMongo();
    await Promise.all([
        db.collection(C.history).createIndexes([
            { key: { messageId: 1, at: -1 }, name: "by_message" },
            { key: { authorKey: 1 }, name: "by_author" },
            { key: { at: 1 }, name: `expire_after_${HISTORY_DAYS}d`, expireAfterSeconds: HISTORY_DAYS * 24 * 60 * 60 }
        ]),
        db.collection(C.reports).createIndexes([
            { key: { messageId: 1, reporterKey: 1 }, name: "one_per_reporter", unique: true },
            { key: { status: 1, createdAt: -1 }, name: "queue" },
            { key: { authorKey: 1, createdAt: -1 }, name: "by_author" }
        ]),
        db.collection(C.notices).createIndexes([{ key: { memberKey: 1, at: -1 }, name: "by_member" }]),
        db.collection(C.log).createIndexes([{ key: { at: -1 }, name: "recent" }, { key: { targetKey: 1, at: -1 }, name: "by_target" }])
    ]);
};

// ---------- evidence ----------

// Called by chatService before it edits or deletes a message
const recordHistory = async (message, action, byKey) => {
    if (!message || (!message.body && !message.sharedPost)) return;
    await getMongo().collection(C.history).insertOne({
        _id: new ObjectId(),
        messageId: message._id,
        roomType: message.roomType,
        roomId: message.roomId,
        ...(message.groupId ? { groupId: message.groupId } : {}),
        authorKey: message.authorKey,
        action,
        body: message.body || "",
        sharedPost: message.sharedPost || null,
        by: byKey,
        at: new Date()
    });
};

// The text a message had before it was deleted (for reporting a deleted one)
const lastBodyBeforeDelete = async (messageId) => {
    const entry = await getMongo().collection(C.history)
        .find({ messageId, action: "delete" }).sort({ at: -1 }).limit(1).next();
    return entry ? { body: entry.body, sharedPost: entry.sharedPost } : null;
};

// ---------- sanctions ----------

// -> { mutedUntil: ISO|null, suspended } for a member (expired mutes are ignored)
const sanctionOf = async (memberKey) => {
    const doc = await getMongo().collection(C.sanctions).findOne({ _id: memberKey });
    const mutedUntil = doc && doc.mutedUntil && doc.mutedUntil > new Date() ? doc.mutedUntil : null;
    return { mutedUntil: mutedUntil ? mutedUntil.toISOString() : null, suspended: Boolean(doc && doc.suspended) };
};

const keyParts0 = (key) => {
    const i = key.indexOf(":");
    return { accountType: key.slice(0, i), id: key.slice(i + 1) };
};

// Guidelines accepted? Account old enough to be trusted? In a live event
// with Squads locked? (one call, used for every post)
const postingContext = async (memberKey) => {
    const { accountType, id } = keyParts0(memberKey);
    const table = ACCOUNT_TABLES[accountType];
    const [profile, account, lockdown] = await Promise.all([
        pool.query("SELECT guidelines_version, dm_privacy FROM account_profiles WHERE account_type = $1 AND account_id = $2", [accountType, id]),
        table ? pool.query(`SELECT created_at FROM public.${table} WHERE id = $1`, [id]) : { rows: [] },
        pool.query(
            `SELECT e.id, e.title, e.ends_at FROM public.ctf_event_participants p
               JOIN public.ctf_events e ON e.id = p.event_id
              WHERE p.account_id = $1 AND p.account_type = $2 AND e.status = 'published' AND e.chat_lockdown
                AND now() >= e.starts_at AND now() < e.ends_at
              ORDER BY e.ends_at DESC LIMIT 1`,
            [id, accountType]
        )
    ]);
    const row = profile.rows[0];
    const createdAt = account.rows[0] && account.rows[0].created_at ? new Date(account.rows[0].created_at) : null;
    const trustedFrom = createdAt ? new Date(createdAt.getTime() + NEW_ACCOUNT_DAYS * 24 * 60 * 60 * 1000) : null;
    const ev = lockdown.rows[0];
    return {
        hasProfile: Boolean(row),
        guidelinesAccepted: Boolean(row && row.guidelines_version >= GUIDELINES_VERSION),
        dmPrivacy: row ? row.dm_privacy : "everyone",
        trusted: !trustedFrom || trustedFrom <= new Date(),
        trustedFrom: trustedFrom && trustedFrom > new Date() ? trustedFrom.toISOString() : null,
        lockdown: ev ? { eventId: ev.id, title: ev.title, endsAt: new Date(ev.ends_at).toISOString() } : null
    };
};

// Throws when the member may not post at all (chatService calls this first)
const assertCanPost = async (memberKey) => {
    const s = await sanctionOf(memberKey);
    if (s.suspended) {
        throw new ModerationError(403, "Your Squads posting is suspended by the moderators. You can still read messages.");
    }
    if (s.mutedUntil) {
        throw new ModerationError(403, `You're muted by the moderators until ${new Date(s.mutedUntil).toUTCString().replace(" GMT", " UTC")}.`);
    }
    const ctx = await postingContext(memberKey);
    if (!ctx.guidelinesAccepted) {
        throw new ModerationError(403, "Please read and accept the Community Guidelines before posting.", "GUIDELINES_REQUIRED");
    }
    if (ctx.lockdown) {
        throw new ModerationError(403, `Squads is read-only for players while "${ctx.lockdown.title}" is live. You can post again when it ends.`, "EVENT_LOCKDOWN");
    }
    return ctx;
};

// Throws when a message breaks the content rules (flags, abusive words,
// shortened links, links from new accounts). ctx: from assertCanPost.
const assertMessageAllowed = (text, ctx) => {
    const problem = rules.checkMessage(text, { trusted: ctx ? ctx.trusted : true, newAccountDays: NEW_ACCOUNT_DAYS });
    if (problem) throw new ModerationError(400, problem.message, `CONTENT_${problem.rule.toUpperCase()}`);
};

// Squad/channel names, descriptions, topics: abusive words only
const assertCleanWords = (...texts) => {
    for (const text of texts) {
        const problem = rules.checkWords(text);
        if (problem) throw new ModerationError(400, problem.message, "CONTENT_WORDS");
    }
};

// POST /api/chat/guidelines/accept
const acceptGuidelines = async (memberKey) => {
    const { accountType, id } = keyParts0(memberKey);
    const res = await pool.query(
        "UPDATE account_profiles SET guidelines_version = $3, guidelines_accepted_at = CURRENT_TIMESTAMP WHERE account_type = $1 AND account_id = $2",
        [accountType, id, GUIDELINES_VERSION]
    );
    if (!res.rowCount) throw new ModerationError(400, "Choose a nickname first (Settings → Public profile), then accept the guidelines.");
    return getMemberStatus(memberKey);
};

// How many DMs this member may still start today (requests to strangers count)
const dmRequestsLeft = async (memberKey, ctx) => {
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const used = await getMongo().collection("chat_dms").countDocuments({ requestedBy: memberKey, createdAt: { $gte: since } });
    return (ctx.trusted ? DM_REQUESTS_PER_DAY.trusted : DM_REQUESTS_PER_DAY.new) - used;
};

// What the member sees in Squads: sanctions, guidelines, lockdown, notices
const getMemberStatus = async (memberKey) => {
    const [sanction, notices, ctx] = await Promise.all([
        sanctionOf(memberKey),
        getMongo().collection(C.notices).find({ memberKey, seenAt: { $exists: false } }).sort({ at: -1 }).limit(10).toArray(),
        postingContext(memberKey)
    ]);
    return {
        ...sanction,
        guidelinesAccepted: ctx.guidelinesAccepted,
        guidelinesVersion: GUIDELINES_VERSION,
        lockdown: ctx.lockdown,
        // New account: no links until then
        linksFrom: ctx.trustedFrom,
        notices: notices.map((n) => ({
            id: String(n._id),
            kind: n.kind,
            reason: n.reason || null,
            until: n.until ? n.until.toISOString() : null,
            at: n.at.toISOString()
        }))
    };
};

const dismissNotice = async (memberKey, noticeId) => {
    let oid;
    try { oid = new ObjectId(String(noticeId)); } catch { throw new ModerationError(404, "Notice not found"); }
    await getMongo().collection(C.notices).updateOne({ _id: oid, memberKey }, { $set: { seenAt: new Date() } });
    return getMemberStatus(memberKey);
};

const notify = async (memberKey, notice) => {
    await getMongo().collection(C.notices).insertOne({ _id: new ObjectId(), memberKey, at: new Date(), ...notice });
    realtime.publish([memberKey], { type: "moderation.updated" });
};

const applySanction = async (memberKey, sanctionId, reason) => {
    const s = SANCTIONS[sanctionId];
    if (!s) return null;
    const col = getMongo().collection(C.sanctions);
    if (s.kind === "muted") {
        const until = new Date(Date.now() + s.ms);
        await col.updateOne({ _id: memberKey }, { $set: { mutedUntil: until, updatedAt: new Date() }, $setOnInsert: { suspended: false } }, { upsert: true });
        await notify(memberKey, { kind: "muted", reason, until });
    } else if (s.kind === "suspended") {
        await col.updateOne({ _id: memberKey }, { $set: { suspended: true, updatedAt: new Date() }, $setOnInsert: { mutedUntil: null } }, { upsert: true });
        await notify(memberKey, { kind: "suspended", reason });
    } else {
        await notify(memberKey, { kind: "warning", reason });
    }
    return sanctionId;
};

// ---------- reports (members) ----------

const contextAround = async (message) => {
    const col = getMongo().collection(C.messages);
    const [before, after] = await Promise.all([
        col.find({ roomId: message.roomId, _id: { $lt: message._id } }).sort({ _id: -1 }).limit(CONTEXT_BEFORE).toArray(),
        col.find({ roomId: message.roomId, _id: { $gt: message._id } }).sort({ _id: 1 }).limit(CONTEXT_AFTER).toArray()
    ]);
    return [...before.reverse(), message, ...after].map((m) => ({
        id: String(m._id),
        authorKey: m.authorKey,
        body: m.deleted ? "" : m.body || (m.sharedPost ? `[shared post: ${m.sharedPost.title}]` : ""),
        deleted: Boolean(m.deleted),
        createdAt: m.createdAt
    }));
};

// POST /api/chat/messages/:messageId/report { reason, details? }
// `message` and room access are checked by chatService.reportMessage.
const createReport = async (reporterKey, message, group, input) => {
    const reason = String((input && input.reason) || "");
    if (!REASONS[reason]) throw new ModerationError(400, "Choose a reason for the report");
    const details = String((input && input.details) || "").trim().slice(0, 500);
    if (message.authorKey === reporterKey) throw new ModerationError(400, "You can't report your own message");

    let snapshot = { body: message.body || "", sharedPost: message.sharedPost || null };
    if (message.deleted) {
        const before = await lastBodyBeforeDelete(message._id);
        if (!before) throw new ModerationError(410, "This message was deleted and can't be reported any more");
        snapshot = before;
    }

    const doc = {
        _id: new ObjectId(),
        messageId: message._id,
        roomType: message.roomType,
        roomId: message.roomId,
        ...(message.groupId ? { groupId: message.groupId, groupName: group ? group.name : null } : {}),
        reporterKey,
        authorKey: message.authorKey,
        reason,
        details,
        snapshot: { ...snapshot, createdAt: message.createdAt, editedAt: message.editedAt || null, deleted: Boolean(message.deleted) },
        context: await contextAround(message),
        status: "open",
        createdAt: new Date()
    };

    try {
        await getMongo().collection(C.reports).insertOne(doc);
    } catch (error) {
        // Reported before: fine, nothing more to do
        if (error && error.code === 11000) return { reported: true, already: true };
        throw error;
    }
    return { reported: true, already: false };
};

// ---------- admin queue ----------

const keyParts = (key) => {
    const i = key.indexOf(":");
    return { accountType: key.slice(0, i), id: key.slice(i + 1) };
};

// Nickname (public), username (private, admins only) for every key
const peopleFor = async (keys) => {
    const names = await findDisplayNames([...new Set(keys)].filter(Boolean).map(keyParts));
    return (key) => {
        const info = names.get(key);
        return { key, nickname: info ? info.nickname : "deleted-account", username: info ? info.username : null, avatar: info ? info.avatar : null };
    };
};

// GET /api/admin/squads/reports?status=open|resolved
// One item per reported message, with every report on it, the evidence and
// the author's record.
const listReports = async ({ status = "open" } = {}) => {
    const db = getMongo();
    const reports = await db.collection(C.reports)
        .find({ status: status === "resolved" ? "resolved" : "open" })
        .sort({ createdAt: -1 }).limit(300).toArray();

    const byMessage = new Map();
    for (const r of reports) {
        const k = String(r.messageId);
        if (!byMessage.has(k)) byMessage.set(k, []);
        byMessage.get(k).push(r);
    }

    const messageIds = [...byMessage.values()].map((rs) => rs[0].messageId);
    const authorKeys = [...new Set(reports.map((r) => r.authorKey))];
    const [current, history, sanctions, priorCounts] = await Promise.all([
        db.collection(C.messages).find({ _id: { $in: messageIds } }).toArray(),
        db.collection(C.history).find({ messageId: { $in: messageIds } }).sort({ at: 1 }).toArray(),
        db.collection(C.sanctions).find({ _id: { $in: authorKeys } }).toArray(),
        db.collection(C.reports).aggregate([
            { $match: { authorKey: { $in: authorKeys } } },
            { $group: { _id: "$authorKey", reports: { $sum: 1 }, messages: { $addToSet: "$messageId" } } }
        ]).toArray()
    ]);

    const person = await peopleFor([
        ...reports.flatMap((r) => [r.reporterKey, r.authorKey, ...r.context.map((c) => c.authorKey)]),
        ...history.map((h) => h.by)
    ]);
    const currentById = new Map(current.map((m) => [String(m._id), m]));
    const sanctionByKey = new Map(sanctions.map((s) => [s._id, s]));
    const priorByKey = new Map(priorCounts.map((p) => [p._id, p]));

    return [...byMessage.entries()].map(([messageId, rs]) => {
        const first = rs[rs.length - 1]; // oldest report: its context is the closest to the moment
        const live = currentById.get(messageId);
        const s = sanctionByKey.get(first.authorKey);
        const prior = priorByKey.get(first.authorKey);
        return {
            messageId,
            where: first.roomType === "dm" ? "Direct message" : `Squad: ${first.groupName || "(deleted squad)"}`,
            roomType: first.roomType,
            author: person(first.authorKey),
            authorRecord: {
                reportedMessages: prior ? prior.messages.length : 0,
                mutedUntil: s && s.mutedUntil && s.mutedUntil > new Date() ? s.mutedUntil.toISOString() : null,
                suspended: Boolean(s && s.suspended)
            },
            reports: rs.map((r) => ({
                id: String(r._id),
                reporter: person(r.reporterKey),
                reason: r.reason,
                reasonLabel: REASONS[r.reason] || r.reason,
                details: r.details,
                createdAt: r.createdAt.toISOString(),
                status: r.status,
                resolution: r.resolution || null
            })),
            snapshot: first.snapshot,
            context: first.context.map((c) => ({ ...c, author: person(c.authorKey), reported: c.id === messageId })),
            history: history.filter((h) => String(h.messageId) === messageId).map((h) => ({
                action: h.action, body: h.body, by: person(h.by), at: h.at.toISOString()
            })),
            now: live ? { deleted: Boolean(live.deleted), body: live.deleted ? "" : live.body, editedAt: live.editedAt || null } : null
        };
    });
};

const log = (entry) => getMongo().collection(C.log).insertOne({ _id: new ObjectId(), at: new Date(), ...entry });

// POST /api/admin/squads/messages/:messageId/resolve
//   { action: "dismiss"|"delete", sanction: none|warn|mute-1h|mute-24h|mute-7d|suspend, note? }
// Resolves every open report on the message.
const resolveMessage = async (adminId, messageIdValue, input) => {
    let messageId;
    try { messageId = new ObjectId(String(messageIdValue)); } catch { throw new ModerationError(404, "Message not found"); }
    const action = String((input && input.action) || "");
    const sanction = String((input && input.sanction) || "none");
    const note = String((input && input.note) || "").trim().slice(0, 500);
    if (!["dismiss", "delete"].includes(action)) throw new ModerationError(400, "action must be dismiss or delete");
    if (!(sanction in SANCTIONS)) throw new ModerationError(400, "Unknown sanction");
    if (action === "dismiss" && sanction !== "none") throw new ModerationError(400, "A dismissed report can't come with a sanction");

    const db = getMongo();
    const open = await db.collection(C.reports).find({ messageId, status: "open" }).toArray();
    if (!open.length) throw new ModerationError(409, "This message has no open reports");
    const authorKey = open[0].authorKey;

    if (action === "delete") {
        // chatService records the history and updates everyone's screen
        // (required here, not at the top: chatService requires this file)
        await require("./chatService").moderatorRemoveMessage(messageId, `admin:${adminId}`);
    }

    const reason = note || (REASONS[open[0].reason] || "Breaking the Squads rules");
    const applied = await applySanction(authorKey, sanction, reason);

    const resolution = { action, sanction: applied || "none", note, by: adminId };
    await db.collection(C.reports).updateMany(
        { messageId, status: "open" },
        { $set: { status: "resolved", resolvedAt: new Date(), resolvedBy: adminId, resolution } }
    );
    await log({ adminId, action: `report.${action}`, targetKey: authorKey, messageId, reportIds: open.map((r) => r._id), sanction: applied || "none", note });
    return { ok: true, resolved: open.length };
};

// GET /api/admin/squads/sanctions - members currently muted or suspended
const listSanctions = async () => {
    const docs = await getMongo().collection(C.sanctions)
        .find({ $or: [{ suspended: true }, { mutedUntil: { $gt: new Date() } }] }).sort({ updatedAt: -1 }).limit(300).toArray();
    const person = await peopleFor(docs.map((d) => d._id));
    return docs.map((d) => ({
        member: person(d._id),
        suspended: Boolean(d.suspended),
        mutedUntil: d.mutedUntil && d.mutedUntil > new Date() ? d.mutedUntil.toISOString() : null,
        updatedAt: d.updatedAt ? d.updatedAt.toISOString() : null
    }));
};

// POST /api/admin/squads/sanctions/:accountType/:id/lift { note? }
const liftSanction = async (adminId, accountType, id, input) => {
    const memberKey = `${accountType}:${id}`;
    const res = await getMongo().collection(C.sanctions).deleteOne({ _id: memberKey });
    if (!res.deletedCount) throw new ModerationError(404, "That member isn't muted or suspended");
    const note = String((input && input.note) || "").trim().slice(0, 500);
    await notify(memberKey, { kind: "lifted", reason: note || null });
    await log({ adminId, action: "sanction.lift", targetKey: memberKey, note });
    return { ok: true };
};

// GET /api/admin/squads/log - recent admin actions
const listLog = async () => {
    const docs = await getMongo().collection(C.log).find({}).sort({ at: -1 }).limit(200).toArray();
    const person = await peopleFor(docs.map((d) => d.targetKey));
    return docs.map((d) => ({
        at: d.at.toISOString(),
        adminId: d.adminId,
        action: d.action,
        target: d.targetKey ? person(d.targetKey) : null,
        sanction: d.sanction || null,
        note: d.note || ""
    }));
};

// Account deleted: drop its edit/delete history and notices. Reports keep
// their snapshots (they're evidence about the account, kept for review).
const deleteAccountData = async (key) => {
    const db = getMongo();
    await Promise.all([
        db.collection(C.history).deleteMany({ authorKey: key }),
        db.collection(C.notices).deleteMany({ memberKey: key }),
        db.collection(C.sanctions).deleteOne({ _id: key })
    ]);
};

module.exports = {
    ModerationError,
    GUIDELINES_VERSION,
    REASONS,
    postingContext,
    assertMessageAllowed,
    assertCleanWords,
    acceptGuidelines,
    dmRequestsLeft,
    SANCTIONS,
    ensureModerationIndexes,
    recordHistory,
    assertCanPost,
    getMemberStatus,
    dismissNotice,
    createReport,
    listReports,
    resolveMessage,
    listSanctions,
    liftSanction,
    listLog,
    logAction: log,
    deleteAccountData
};
