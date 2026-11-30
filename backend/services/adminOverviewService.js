// GET /api/admin/overview: the numbers on the admin portal's front page
// (frontend /admin). Read-only and computed on each request from the data the
// platform already keeps; nothing here is stored.
//
// Any admin may see it, so it carries counts and public nicknames only: no
// login usernames, emails or real names (the Users page, superior admins
// only, has those).
//
//   users         accounts per type, new this week, unverified, active this week
//                 (learn-path activity in learn_events), admins
//   daily         last 14 days: signups and topics completed (learn_events
//                 stage "done"), in the admin's timezone (?tz=getTimezoneOffset())
//   community     visible posts, new this week, comments, reported items
//   squads        open reported messages, open shared-flag alerts, active sanctions
//   certificates  valid, issued this week, revoked
//   ctf           challenges, Range solves (total / this week), live and upcoming events
//   recent        new accounts, new squads, CTF events going live, new Community
//                 posts and reports, newest first
//   health        the same checks as GET /api/health (messages hidden in production)

const pool = require("../config/db");
const { getMongo } = require("../config/mongodb");
const { CHALLENGES } = require("../ctf");
const { findDisplayNames } = require("./accountService");
const learn = require("./learnProgressService");
const community = require("./communityService");
const health = require("./healthService");
const { verifyTransport } = require("./emailService");

const DAY = 24 * 60 * 60 * 1000;
const DAYS = 14;
const RECENT_PER_KIND = 6;
const RECENT_TOTAL = 12;

// Every learner-side account, whatever table it lives in
const ACCOUNTS_SQL = `
    SELECT id, 'learner'::text AS account_type, 'learner'::text AS user_type, created_at, is_email_verified FROM public.users
    UNION ALL
    SELECT id, 'organisation', COALESCE(user_type, 'student'), created_at, is_email_verified FROM public.organisation
    UNION ALL
    SELECT id, 'professionals', COALESCE(user_type, 'professional'), created_at, is_email_verified FROM public.professionals`;

const USER_TYPES = ["learner", "student", "faculty", "professional", "recruiter"];

const countUsers = async () => {
    const [{ rows }, admins] = await Promise.all([
        pool.query(
            `SELECT user_type,
                    count(*)::int AS total,
                    count(*) FILTER (WHERE created_at >= now() - interval '7 days')::int AS new7d,
                    count(*) FILTER (WHERE NOT is_email_verified)::int AS unverified
               FROM (${ACCOUNTS_SQL}) a
              GROUP BY user_type`
        ),
        pool.query("SELECT count(*)::int AS n FROM public.admins")
    ]);
    const byType = Object.fromEntries(USER_TYPES.map((t) => [t, 0]));
    let total = 0, new7d = 0, unverified = 0;
    for (const r of rows) {
        byType[r.user_type] = (byType[r.user_type] || 0) + r.total;
        total += r.total;
        new7d += r.new7d;
        unverified += r.unverified;
    }

    // "Active": did something on the learn path this week
    const active = await getMongo().collection("learn_events").distinct("profileId", { at: { $gte: new Date(Date.now() - 7 * DAY) } });

    return { total, new7d, unverified, active7d: active.length, byType, admins: admins.rows[0].n };
};

// The last 14 days (oldest first), each { day, signups, topics }
const dailyActivity = async (tzOffset) => {
    const now = Date.now();
    const days = [];
    for (let i = DAYS - 1; i >= 0; i -= 1) days.push(learn.dayKey(tzOffset, now - i * DAY));
    const since = new Date(now - (DAYS + 1) * DAY);

    // Signups are few: bucket them here. Topic completions can be many: group in MongoDB.
    const sign = Math.abs(tzOffset);
    const tz = `${tzOffset > 0 ? "-" : "+"}${String(Math.floor(sign / 60)).padStart(2, "0")}${String(sign % 60).padStart(2, "0")}`;
    const [signups, topics] = await Promise.all([
        pool.query(`SELECT created_at FROM (${ACCOUNTS_SQL}) a WHERE created_at >= $1`, [since]),
        getMongo().collection("learn_events").aggregate([
            { $match: { type: "stage", stage: "done", at: { $gte: since } } },
            { $group: { _id: { $dateToString: { format: "%Y-%m-%d", date: "$at", timezone: tz } }, n: { $sum: 1 } } }
        ]).toArray()
    ]);

    const signupsByDay = {};
    for (const r of signups.rows) {
        const key = learn.dayKey(tzOffset, new Date(r.created_at).getTime());
        signupsByDay[key] = (signupsByDay[key] || 0) + 1;
    }
    const topicsByDay = Object.fromEntries(topics.map((t) => [t._id, t.n]));
    return days.map((day) => ({ day, signups: signupsByDay[day] || 0, topics: topicsByDay[day] || 0 }));
};

const communityNumbers = async () => {
    const db = getMongo();
    const [stats, new7d] = await Promise.all([
        community.adminStats(),
        db.collection("community_posts").countDocuments({ createdAt: { $gte: new Date(Date.now() - 7 * DAY) }, status: { $ne: "removed" } })
    ]);
    return { posts: stats.posts.visible, hiddenPosts: stats.posts.hidden, new7d, comments: stats.comments, reported: stats.reported };
};

const squadsNumbers = async () => {
    const db = getMongo();
    const now = new Date();
    const [reportedMessages, flagAlerts, sanctions] = await Promise.all([
        db.collection("chat_reports").distinct("messageId", { status: "open" }),
        db.collection("ctf_flag_alerts").countDocuments({ status: "open" }),
        db.collection("chat_sanctions").countDocuments({ $or: [{ suspended: true }, { mutedUntil: { $gt: now } }] })
    ]);
    return { reportedMessages: reportedMessages.length, flagAlerts, sanctions };
};

const certificateNumbers = async () => {
    const certs = getMongo().collection("certificates");
    const [valid, new7d, revoked] = await Promise.all([
        certs.countDocuments({ status: "valid" }),
        certs.countDocuments({ status: "valid", issuedAt: { $gte: new Date(Date.now() - 7 * DAY) } }),
        certs.countDocuments({ status: "revoked" })
    ]);
    return { valid, new7d, revoked };
};

const ctfNumbers = async () => {
    const [solves, events] = await Promise.all([
        pool.query(
            `SELECT count(*) FILTER (WHERE status = 'solved')::int AS total,
                    count(*) FILTER (WHERE status = 'solved' AND solved_at >= now() - interval '7 days')::int AS new7d
               FROM public.ctf_progress`
        ),
        pool.query(
            `SELECT id, title, starts_at, ends_at FROM public.ctf_events
              WHERE status = 'published' AND ends_at > now() ORDER BY starts_at`
        )
    ]);
    const now = Date.now();
    const live = events.rows.filter((e) => new Date(e.starts_at).getTime() <= now);
    const upcoming = events.rows.filter((e) => new Date(e.starts_at).getTime() > now);
    const brief = (e) => e && { id: e.id, title: e.title, startsAt: new Date(e.starts_at).toISOString(), endsAt: new Date(e.ends_at).toISOString() };
    return {
        challenges: CHALLENGES.length,
        solves: solves.rows[0].total,
        solves7d: solves.rows[0].new7d,
        liveEvents: live.length,
        upcomingEvents: upcoming.length,
        nextEvent: brief(live[0] || upcoming[0]) || null
    };
};

// The platform's notable events, merged newest first: new accounts, new
// squads, CTF events going live, new Community posts, and reports. (Routine
// activity such as solves or certificates is in the numbers, not here.)
// People are named by nickname only; private squads aren't named.
const recentActivity = async () => {
    const db = getMongo();

    const [signups, squads, events, posts, communityReports, chatReports] = await Promise.all([
        pool.query(`SELECT id, account_type, user_type, created_at FROM (${ACCOUNTS_SQL}) a ORDER BY created_at DESC LIMIT ${RECENT_PER_KIND}`),
        db.collection("chat_groups").find({}, { projection: { name: 1, visibility: 1, ownerKey: 1, createdAt: 1 } })
            .sort({ createdAt: -1 }).limit(RECENT_PER_KIND).toArray(),
        // "Went live" = a published event whose start time has passed
        pool.query(
            `SELECT id, title, starts_at, ends_at FROM public.ctf_events
              WHERE status = 'published' AND starts_at <= now() ORDER BY starts_at DESC LIMIT ${RECENT_PER_KIND}`
        ),
        db.collection("community_posts").find({ status: { $ne: "removed" } }, { projection: { title: 1, kind: 1, authorKey: 1, createdAt: 1 } })
            .sort({ createdAt: -1 }).limit(RECENT_PER_KIND).toArray(),
        db.collection("community_reports").find({ resolvedAt: null }, { projection: { targetType: 1, reason: 1, createdAt: 1 } })
            .sort({ createdAt: -1 }).limit(RECENT_PER_KIND).toArray(),
        db.collection("chat_reports").find({ status: "open" }, { projection: { reason: 1, groupName: 1, roomType: 1, createdAt: 1 } })
            .sort({ createdAt: -1 }).limit(RECENT_PER_KIND).toArray()
    ]);

    // "learner:<id>" -> { accountType, id }; staff ("admin:<id>") isn't a member account
    const splitKey = (key) => {
        const i = String(key || "").indexOf(":");
        return i > 0 ? { accountType: key.slice(0, i), id: key.slice(i + 1) } : null;
    };
    const keys = [
        ...signups.rows.map((r) => ({ accountType: r.account_type, id: r.id })),
        ...squads.map((g) => splitKey(g.ownerKey)),
        ...posts.map((p) => splitKey(p.authorKey))
    ].filter((k) => k && k.accountType !== "admin");
    const names = keys.length > 0 ? await findDisplayNames(keys) : new Map();
    const nick = (key) => {
        if (String(key).startsWith("admin:")) return "CyberThulir Team";
        const info = names.get(key);
        return info ? info.nickname : "deleted-account";
    };
    const now = Date.now();

    const items = [
        ...signups.rows.map((r) => ({
            kind: "signup",
            at: new Date(r.created_at).toISOString(),
            title: "New account",
            detail: `${nick(`${r.account_type}:${r.id}`)} joined as ${r.user_type}`
        })),
        ...squads.map((g) => ({
            kind: "squad",
            at: new Date(g.createdAt).toISOString(),
            title: "New squad",
            detail: g.visibility === "public"
                ? `${nick(g.ownerKey)} created the public squad ${g.name}`
                : `${nick(g.ownerKey)} created a private squad`
        })),
        ...events.rows.map((e) => {
            const ended = new Date(e.ends_at).getTime() <= now;
            return {
                kind: "event-live",
                at: new Date(e.starts_at).toISOString(),
                title: ended ? "CTF event went live" : "CTF event is live",
                detail: ended ? `${e.title} (ended)` : `${e.title} is running now`
            };
        }),
        ...posts.map((p) => ({
            kind: "post",
            at: new Date(p.createdAt).toISOString(),
            title: p.kind === "announcement" ? "Announcement" : p.kind === "question" ? "Community question" : "Community write-up",
            detail: `${nick(p.authorKey)}: ${p.title}`
        })),
        ...communityReports.map((r) => ({
            kind: "community-report",
            at: new Date(r.createdAt).toISOString(),
            title: "Community report",
            detail: `A ${r.targetType} was reported for ${String(r.reason).replace(/_/g, " ")}`
        })),
        ...chatReports.map((r) => ({
            kind: "squads-report",
            at: new Date(r.createdAt).toISOString(),
            title: "Squads report",
            detail: `A message ${r.roomType === "dm" ? "in a DM" : r.groupName ? `in ${r.groupName}` : "in a squad"} was reported for ${String(r.reason).replace(/-/g, " ")}`
        }))
    ];
    return items.sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, RECENT_TOTAL);
};

const healthChecks = async () => {
    let mongo;
    try {
        mongo = await health.checkMongo(getMongo());
    } catch (error) {
        mongo = { ok: false, message: health.describeMongoError(error) };
    }
    const checks = {
        postgres: await health.checkPostgres(pool),
        schema: await health.checkSchema(pool),
        mongo,
        email: await health.checkEmail(verifyTransport)
    };
    if (process.env.NODE_ENV === "production") {
        for (const check of Object.values(checks)) delete check.message;
    }
    return {
        checks,
        uptimeSeconds: Math.round(process.uptime()),
        redis: Boolean(process.env.REDIS_URL)
    };
};

const getOverview = async (tzOffset) => {
    const [users, daily, communityStats, squads, certificates, ctf, recent, healthStatus] = await Promise.all([
        countUsers(),
        dailyActivity(tzOffset),
        communityNumbers(),
        squadsNumbers(),
        certificateNumbers(),
        ctfNumbers(),
        recentActivity(),
        healthChecks()
    ]);
    return {
        generatedAt: new Date().toISOString(),
        users,
        daily,
        community: communityStats,
        squads,
        certificates,
        ctf,
        recent,
        health: healthStatus
    };
};

module.exports = { getOverview };
