const pool = require("../config/db");
const { getMongo } = require("../config/mongodb");
const { XP_PER_LEVEL, RANKS } = require("../learn/curriculum");
const progress = require("./ctfProgressService");
const learn = require("./learnProgressService");
const { CHALLENGES } = require("../ctf");
const events = require("./ctfEventService");
const { findDisplayNames } = require("./accountService");
const { toMillis } = require("../utils/dbTime");

// GET /api/leaderboard?board=xp|ctf&scope=global|college|company
//   board xp   learn path XP (learn_profiles), ties share a rank
//   board ctf  Cyber Range points (ctf_progress), ties go to whoever got
//              there first, like the Range scoreboard
//   scope      everyone; the learner's college (organisation accounts with
//              the same organization, else the same college name); or their
//              company (professionals with the same company name)

const BOARDS = ["xp", "ctf"];
const SCOPES = ["global", "college", "company"];
const LIMIT = 50;

const key = (accountType, accountId) => `${accountType}:${accountId}`;

const levelOf = (xp) => Math.floor(xp / XP_PER_LEVEL) + 1;
const rankTitleOf = (xp) => RANKS.filter((r) => r.from <= levelOf(xp)).pop().title;

// The learner's college and company, and which scopes they can use
const groupsOf = async (user) => {
    if (user.accountType === "organisation") {
        const { rows } = await pool.query("SELECT organization_id, college_name FROM public.organisation WHERE id = $1", [user.userId]);
        const row = rows[0];
        if (row && (row.organization_id || row.college_name)) {
            return { college: { organizationId: row.organization_id, name: row.college_name || "Your college" } };
        }
    }
    if (user.accountType === "professionals") {
        const { rows } = await pool.query("SELECT company_name FROM public.professionals WHERE id = $1", [user.userId]);
        if (rows[0] && rows[0].company_name && rows[0].company_name.trim()) {
            return { company: { name: rows[0].company_name.trim() } };
        }
    }
    return {};
};

// Account keys in the scope, or null for everyone
const membersOf = async (scope, groups) => {
    if (scope === "college" && groups.college) {
        const { organizationId, name } = groups.college;
        const { rows } = organizationId
            ? await pool.query("SELECT id FROM public.organisation WHERE organization_id = $1", [organizationId])
            : await pool.query("SELECT id FROM public.organisation WHERE organization_id IS NULL AND LOWER(college_name) = LOWER($1)", [name]);
        return new Set(rows.map((r) => key("organisation", r.id)));
    }
    if (scope === "company" && groups.company) {
        const { rows } = await pool.query("SELECT id FROM public.professionals WHERE LOWER(TRIM(company_name)) = LOWER($1)", [groups.company.name]);
        return new Set(rows.map((r) => key("professionals", r.id)));
    }
    return null;
};

// Players sorted best first: [{ accountType, accountId, value, solves?, at }]
const xpPlayers = async (members) => {
    const docs = await getMongo()
        .collection("learn_profiles")
        .find({ xp: { $gt: 0 } }, { projection: { accountId: 1, accountType: 1, xp: 1, updatedAt: 1 } })
        .toArray();
    return docs
        .filter((d) => !members || members.has(key(d.accountType, d.accountId)))
        .map((d) => ({ accountType: d.accountType, accountId: d.accountId, value: d.xp, at: d.updatedAt ? d.updatedAt.getTime() : 0 }))
        .sort((a, b) => b.value - a.value || a.at - b.at);
};

const ctfPlayers = async (members) => {
    const hidden = CHALLENGES.filter((c) => c.manifest.visibility === "event");
    const released = hidden.length > 0 ? await events.releasedSlugs() : new Set();
    const inRange = new Set(CHALLENGES.filter((c) => c.manifest.visibility !== "event" || released.has(c.slug)).map((c) => c.slug));

    const totals = new Map();
    for (const row of await progress.listSolves()) {
        if (!inRange.has(row.challengeSlug)) continue;
        const id = key(row.accountType, row.accountId);
        if (members && !members.has(id)) continue;
        const entry = totals.get(id) || { accountType: row.accountType, accountId: row.accountId, value: 0, solves: 0, at: 0 };
        entry.value += row.score || 0;
        entry.solves += 1;
        entry.at = Math.max(entry.at, toMillis(row.solvedAt) || 0);
        totals.set(id, entry);
    }
    return [...totals.values()].sort((a, b) => b.value - a.value || a.at - b.at);
};

const getLeaderboard = async (user, { board, scope, tzOffset = 0 }) => {
    board = BOARDS.includes(board) ? board : "xp";
    const groups = await groupsOf(user);
    const scopes = [{ id: "global", label: "Global" }];
    if (groups.college) scopes.push({ id: "college", label: groups.college.name });
    if (groups.company) scopes.push({ id: "company", label: groups.company.name });
    scope = scopes.some((s) => s.id === scope) ? scope : "global";

    const members = await membersOf(scope, groups);
    const players = board === "xp" ? await xpPlayers(members) : await ctfPlayers(members);

    // XP: everyone with more XP is ahead (ties share a rank). CTF: position.
    const ranked = players.map((p, i) => ({
        ...p,
        rank: board === "xp" ? players.findIndex((q) => q.value === p.value) + 1 : i + 1
    }));
    const isMe = (p) => p.accountId === user.userId && p.accountType === user.accountType;
    const myIndex = ranked.findIndex(isMe);
    const shown = ranked.slice(0, LIMIT);
    if (myIndex >= LIMIT) shown.push(ranked[myIndex]);

    const me = myIndex === -1 ? null : ranked[myIndex];
    // The next player above (a higher score), and the 10th place
    const above = me ? ranked.slice(0, myIndex).reverse().find((p) => p.value > me.value) : null;
    const tenth = ranked[9];

    const names = await findDisplayNames([...shown, ...(above ? [above] : [])].map((p) => ({ accountType: p.accountType, id: p.accountId })));
    const nameOf = (p) => (names.get(key(p.accountType, p.accountId)) || {}).nickname || "(deleted account)";
    const pub = (p) => ({
        rank: p.rank,
        name: nameOf(p),
        avatar: (names.get(key(p.accountType, p.accountId)) || {}).avatar || null,
        value: p.value,
        ...(board === "xp" ? { level: levelOf(p.value), title: rankTitleOf(p.value) } : { solves: p.solves }),
        me: isMe(p)
    });

    // The learner's own totals, shown beside the board
    const [summary, mySolves] = await Promise.all([
        learn.getSummary(user, tzOffset),
        progress.listProgress(user)
    ]);
    const solvedRows = mySolves.filter((r) => r.status === "solved");

    return {
        board,
        scope,
        scopes,
        players: ranked.length,
        entries: shown.map(pub),
        me: me
            ? {
                rank: me.rank,
                value: me.value,
                toPass: above ? { name: nameOf(above), gap: above.value - me.value + 1 } : null,
                toTop10: tenth && me.rank > 10 ? tenth.value - me.value + 1 : null
            }
            : null,
        mine: {
            xp: summary.xp,
            level: summary.level,
            title: summary.rank,
            levelPct: summary.levelPct,
            streak: summary.streak,
            ctfPoints: solvedRows.reduce((s, r) => s + (r.score || 0), 0),
            ctfSolves: solvedRows.length
        }
    };
};

module.exports = { getLeaderboard, BOARDS, SCOPES };
