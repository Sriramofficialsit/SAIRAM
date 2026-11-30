const { getMongo } = require("../config/mongodb");
const { findCourse } = require("../learn/curriculum");
const learn = require("./learnProgressService");
const progress = require("./ctfProgressService");
const events = require("./ctfEventService");
const { CHALLENGES, findChallenge } = require("../ctf");
const { findDisplayNames } = require("./accountService");
const { toMillis } = require("../utils/dbTime");

// GET /api/dashboard: everything the learner dashboard shows, for the
// signed-in account, in one response. Reads only:
//   learn_profiles / learn_events (MongoDB)   XP, level, streak, course, activity
//   ctf_progress (Postgres)                   Cyber Range challenges and solves
// Days and weeks follow the browser's timezone (tz = getTimezoneOffset()),
// like the streak; weeks start on Monday.

const COURSE_SLUG = "networking";
const XP_DAYS = 14;
const ACTIVITY_WEEKS = 6;
const HEAT_WEEKS = 5;
const RECENT = 8;
const NEARBY = 1; // leaderboard rows shown above and below the learner

const STAGE_LABEL = { story: "Story", concept: "Concept", visualize: "Visualize", game: "Game", quiz: "Quiz", done: "Completion" };

// ---------- days ----------

const keyOf = (tzOffset, millis) => learn.dayKey(tzOffset, millis);
const shiftDay = (key, days) => {
    const d = new Date(`${key}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
};
// The Monday of the week a day is in
const mondayOf = (key) => {
    const d = new Date(`${key}T00:00:00Z`);
    return shiftDay(key, -((d.getUTCDay() + 6) % 7));
};
const daysEndingAt = (lastKey, n) => Array.from({ length: n }, (_, i) => shiftDay(lastKey, i - (n - 1)));

// ---------- the learner's own data ----------

// Range challenges a learner can see (same rule as the Cyber Range list)
const rangeChallenges = async () => {
    const hidden = CHALLENGES.filter((c) => c.manifest.visibility === "event");
    const released = hidden.length > 0 ? await events.releasedSlugs() : new Set();
    return CHALLENGES.filter((c) => c.manifest.visibility !== "event" || released.has(c.slug));
};

const profileKey = (account) => `${account.accountType}:${account.userId}`;

const learnEvents = (account, since) =>
    getMongo()
        .collection("learn_events")
        .find({ profileId: profileKey(account), at: { $gte: since } })
        .sort({ at: -1 })
        .toArray();

const recentLearnEvents = (account) =>
    getMongo()
        .collection("learn_events")
        .find({ profileId: profileKey(account), type: { $in: ["stage", "chest"] } })
        .sort({ at: -1 })
        .limit(RECENT)
        .toArray();

// ---------- other learners (leaderboard, module averages) ----------

// All-time XP ranking: top 3, the learner's neighbours, their rank.
// Ties share a rank (everyone with more XP is ahead).
const xpLeaderboard = async (account, myXp) => {
    const profiles = getMongo().collection("learn_profiles");
    const ranked = { xp: { $gt: 0 } };
    const [players, ahead, top] = await Promise.all([
        profiles.countDocuments(ranked),
        myXp > 0 ? profiles.countDocuments({ xp: { $gt: myXp } }) : Promise.resolve(null),
        profiles.find(ranked, { projection: { accountId: 1, accountType: 1, xp: 1 } }).sort({ xp: -1, updatedAt: 1 }).limit(3).toArray()
    ]);
    const myRank = ahead === null ? null : ahead + 1;

    let nearby = [];
    if (myRank !== null) {
        const [above, below] = await Promise.all([
            profiles.find({ xp: { $gt: myXp } }, { projection: { accountId: 1, accountType: 1, xp: 1 } }).sort({ xp: 1, updatedAt: -1 }).limit(NEARBY).toArray(),
            profiles.find({ xp: { $lt: myXp, $gt: 0 } }, { projection: { accountId: 1, accountType: 1, xp: 1 } }).sort({ xp: -1, updatedAt: 1 }).limit(NEARBY).toArray()
        ]);
        const countAhead = (xp) => profiles.countDocuments({ xp: { $gt: xp } });
        nearby = [
            ...(await Promise.all(above.reverse().map(async (p) => ({ ...p, rank: (await countAhead(p.xp)) + 1 })))),
            { accountId: account.userId, accountType: account.accountType, xp: myXp, rank: myRank, me: true },
            ...(await Promise.all(below.map(async (p) => ({ ...p, rank: (await countAhead(p.xp)) + 1 }))))
        ];
    }

    const rows = [...top.map((p, i) => ({ ...p, rank: null, topIndex: i })), ...nearby];
    const names = await findDisplayNames(rows.map((r) => ({ accountType: r.accountType, id: r.accountId })));
    const isMe = (r) => r.accountId === account.userId && r.accountType === account.accountType;
    const pub = (r, rank) => ({
        rank,
        name: (names.get(`${r.accountType}:${r.accountId}`) || {}).nickname || "(deleted account)",
        avatar: (names.get(`${r.accountType}:${r.accountId}`) || {}).avatar || null,
        xp: r.xp || 0,
        me: isMe(r)
    });

    // Top 3 ranks: count ahead for each, so ties match the nearby rows
    const topRanks = await Promise.all(top.map((p) => profiles.countDocuments({ xp: { $gt: p.xp || 0 } })));
    const toPass = nearby.length > 0 && !nearby[0].me ? nearby[0] : null;

    return {
        players,
        me: myRank === null ? null : { rank: myRank, xp: myXp },
        top: top.map((p, i) => pub(p, topRanks[i] + 1)),
        nearby: nearby.map((r) => pub(r, r.rank)),
        toPass: toPass ? { ...pub(toPass, toPass.rank), gap: toPass.xp - myXp + 1 } : null
    };
};

// Per module: share of its topics this learner finished, and the average
// over every learner who has started the course. Fine for thousands of
// profiles; move to a stored aggregate when that grows.
const moduleBalance = async (modules) => {
    const docs = await getMongo()
        .collection("learn_profiles")
        .find({ [`courses.${COURSE_SLUG}.topics`]: { $exists: true } }, { projection: { [`courses.${COURSE_SLUG}.topics`]: 1 } })
        .toArray();

    const doneIn = (topics, module) =>
        module.topics.filter((t) => topics && topics[t.id] && topics[t.id].completedAt).length;

    return modules.map((m) => {
        const me = m.total ? Math.round((m.done / m.total) * 100) : 0;
        const shares = docs.map((d) => {
            const topics = ((d.courses || {})[COURSE_SLUG] || {}).topics;
            return m.total ? doneIn(topics, m) / m.total : 0;
        });
        const avg = shares.length ? Math.round((shares.reduce((s, x) => s + x, 0) / shares.length) * 100) : 0;
        return { num: m.num, title: m.title, me, avg };
    });
};

// ---------- the dashboard ----------

const getDashboard = async (account, tzOffset) => {
    const course = findCourse(COURSE_SLUG);
    const now = Date.now();
    const today = keyOf(tzOffset, now);
    const thisMonday = mondayOf(today);
    const firstWeek = shiftDay(thisMonday, -7 * (ACTIVITY_WEEKS - 1));
    const since = new Date(`${shiftDay(firstWeek, -1)}T00:00:00Z`); // a day of slack for timezones

    const [snapshot, recentLearn, windowEvents, ctfRows, range, names] = await Promise.all([
        learn.getCourseProgress(account, course, tzOffset),
        recentLearnEvents(account),
        learnEvents(account, since),
        progress.listProgress(account),
        rangeChallenges(),
        findDisplayNames([{ accountType: account.accountType, id: account.userId }])
    ]);
    const { profile, course: path } = snapshot;
    const me = names.get(`${account.accountType}:${account.userId}`) || {};

    // Earned XP only (a course reset logs negative XP)
    const earned = windowEvents.filter((e) => e.type !== "reset" && (e.xp || 0) > 0);
    const dayOfEvent = (e) => keyOf(tzOffset, e.at.getTime());

    // CTF (Cyber Range)
    const rangeSlugs = new Set(range.map((c) => c.slug));
    const solvedRows = ctfRows.filter((r) => r.status === "solved" && rangeSlugs.has(r.challengeSlug));
    const solveDay = (r) => keyOf(tzOffset, toMillis(r.solvedAt) || 0);
    const byDifficulty = { easy: 0, medium: 0, hard: 0, insane: 0 };
    const totalByDifficulty = { easy: 0, medium: 0, hard: 0, insane: 0 };
    for (const c of range) totalByDifficulty[c.manifest.difficulty] = (totalByDifficulty[c.manifest.difficulty] || 0) + 1;
    for (const r of solvedRows) {
        const c = findChallenge(r.challengeSlug);
        if (c) byDifficulty[c.manifest.difficulty] = (byDifficulty[c.manifest.difficulty] || 0) + 1;
    }
    const allSolves = await progress.listSolves();
    const totals = new Map();
    for (const r of allSolves) {
        const id = `${r.accountType}:${r.accountId}`;
        totals.set(id, (totals.get(id) || 0) + (r.score || 0));
    }
    const myPoints = solvedRows.reduce((s, r) => s + (r.score || 0), 0);
    const ctfRank = myPoints > 0 ? [...totals.values()].filter((v) => v > myPoints).length + 1 : null;

    // Topics, from each topic's completion time
    const topics = path.modules.flatMap((m) => m.topics.map((t) => ({ ...t, module: m.num })));
    const doneTopics = topics.filter((t) => t.completedAt);
    const topicDay = (t) => keyOf(tzOffset, new Date(t.completedAt).getTime());
    const minutesDone = doneTopics.reduce((s, t) => s + Math.round((t.min[0] + t.min[1]) / 2), 0);

    // Day series
    const xpByDay = new Map();
    const countByDay = new Map();
    const bump = (map, key, n = 1) => map.set(key, (map.get(key) || 0) + n);
    for (const e of earned) {
        bump(xpByDay, dayOfEvent(e), e.xp);
        bump(countByDay, dayOfEvent(e));
    }
    for (const r of solvedRows) bump(countByDay, solveDay(r));

    const weekDays = daysEndingAt(shiftDay(thisMonday, 6), 7);
    const weeks = Array.from({ length: ACTIVITY_WEEKS }, (_, i) => shiftDay(firstWeek, 7 * i));
    const weekOf = (key) => mondayOf(key);
    const lastWeekDays = new Set(daysEndingAt(shiftDay(thisMonday, -1), 7));
    const thisWeekDays = new Set(weekDays);

    const xpThisWeek = earned.filter((e) => thisWeekDays.has(dayOfEvent(e))).reduce((s, e) => s + e.xp, 0);
    const xpLastWeek = earned.filter((e) => lastWeekDays.has(dayOfEvent(e))).reduce((s, e) => s + e.xp, 0);

    // Recent activity: learn rewards and CTF solves, newest first
    const topicById = new Map(topics.map((t) => [t.id, t]));
    const recent = [
        ...recentLearn.map((e) => {
            const t = topicById.get(e.topic);
            return e.type === "chest"
                ? { at: e.at.toISOString(), kind: "chest", label: "Opened a reward chest", xp: e.xp || 0 }
                : {
                    at: e.at.toISOString(),
                    kind: e.stage === "done" ? "topic" : "stage",
                    label: t ? `${t.key} ${t.title} · ${STAGE_LABEL[e.stage] || e.stage}` : `Topic ${e.topic} · ${STAGE_LABEL[e.stage] || e.stage}`,
                    xp: e.xp || 0
                };
        }),
        ...solvedRows.map((r) => {
            const c = findChallenge(r.challengeSlug);
            return { at: new Date(toMillis(r.solvedAt)).toISOString(), kind: "flag", label: `Captured the flag · ${c ? c.manifest.title : r.challengeSlug}`, points: r.score || 0 };
        })
    ]
        .sort((a, b) => b.at.localeCompare(a.at))
        .slice(0, RECENT);

    const [leaderboard, modules] = await Promise.all([
        xpLeaderboard(account, profile.xp),
        moduleBalance(path.modules)
    ]);

    return {
        user: { nickname: me.nickname || null, avatar: me.avatar || null, username: me.username || null, accountType: account.accountType, userType: me.userType || null },
        learn: {
            ...profile,
            // Mon..Sun of this week: any XP earned or flag captured that day
            weekActive: weekDays.map((d) => (countByDay.get(d) || 0) > 0)
        },
        course: {
            slug: path.slug,
            title: path.title,
            pct: path.totals.pct,
            topicsDone: path.totals.done,
            topicsTotal: path.totals.topics,
            minutesDone,
            current: path.current
                ? { id: path.current.id, key: path.current.key, title: path.current.title, module: path.current.module, moduleTitle: path.current.moduleTitle }
                : null,
            modules: path.modules.map((m) => ({ num: m.num, title: m.title, icon: m.icon, done: m.done, total: m.total, pct: m.pct, state: m.state }))
        },
        ctf: {
            solved: solvedRows.length,
            total: range.length,
            points: myPoints,
            rank: ctfRank,
            players: totals.size,
            byDifficulty,
            totalByDifficulty
        },
        today: {
            xp: xpByDay.get(today) || 0,
            stages: earned.filter((e) => e.type === "stage" && dayOfEvent(e) === today).length,
            flags: solvedRows.filter((r) => solveDay(r) === today).length
        },
        thisWeek: {
            xp: xpThisWeek,
            lastWeekXp: xpLastWeek,
            topics: doneTopics.filter((t) => thisWeekDays.has(topicDay(t))).length,
            flags: solvedRows.filter((r) => thisWeekDays.has(solveDay(r))).length,
            days: weekDays.map((day) => ({ day, xp: xpByDay.get(day) || 0 }))
        },
        xpDaily: daysEndingAt(today, XP_DAYS).map((day) => ({ day, xp: xpByDay.get(day) || 0 })),
        weekly: weeks.map((week) => ({
            week,
            stages: earned.filter((e) => e.type === "stage" && e.stage !== "done" && weekOf(dayOfEvent(e)) === week).length,
            topics: doneTopics.filter((t) => weekOf(topicDay(t)) === week).length,
            flags: solvedRows.filter((r) => weekOf(solveDay(r)) === week).length
        })),
        heat: daysEndingAt(shiftDay(thisMonday, 6), HEAT_WEEKS * 7).map((day) => ({
            day,
            count: day > today ? null : countByDay.get(day) || 0
        })),
        recent,
        leaderboard,
        modules
    };
};

module.exports = { getDashboard };
