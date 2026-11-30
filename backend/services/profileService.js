// Public profiles (Steam-style): what a member shows the community, and the
// settings behind it.
//
// Identity (Postgres account_profiles, migration 011):
//   nickname          the only name other members ever see; unique ignoring case
//   certificate_name  private; pre-fills the certificate claim form
//   visibility        public | private, plus show_stats / show_achievements /
//                     show_certificates to hide single sections
// The login username is never part of a public profile.
//
// The profile itself is computed on every request from data that already
// exists (nothing here can drift):
//   learn_profiles (MongoDB)            XP, level, streak, course progress
//   ctf_progress, ctf_event_participants Cyber Range solves, CTF events
//   certificates (MongoDB)              valid certificates
//   community_posts / _comments         posts, comments, likes received
// Only achievement unlocks are stored (MongoDB "achievements", one document
// per account per achievement, with the date it was first seen).

const pool = require("../config/db");
const { getMongo } = require("../config/mongodb");
const { COURSES, XP_PER_LEVEL, RANKS } = require("../learn/curriculum");
const { CHALLENGES } = require("../ctf");
const progress = require("./ctfProgressService");
const events = require("./ctfEventService");
const { ACHIEVEMENTS, TIERS } = require("../achievements/catalog");
const {
    ACCOUNT_TABLES,
    findDisplayNames,
    findAccountByNickname,
    isNicknameTaken,
    fallbackNickname,
    avatarPath
} = require("./accountService");
const { parseImageDataUrl, ImageError } = require("../utils/imageCheck");
const {
    validateNickname,
    normalizeCertificateName,
    validateCertificateName
} = require("../utils/validation");

const ACHIEVEMENT_UNLOCKS = "achievements";
const AVATARS = "avatars";
// The browser crops and resizes to 256x256 before uploading (about 20-40 KB);
// these limits only stop anything else
const AVATAR_MAX_BYTES = 64 * 1024;
const AVATAR_MAX_SIDE = 512;
const RARITY_CACHE_MS = 5 * 60 * 1000;

const USER_TYPE_LABELS = {
    learner: "Learner",
    student: "Student",
    faculty: "Faculty",
    professional: "Professional",
    recruiter: "Recruiter"
};

class ProfileError extends Error {
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}

const keyOf = (account) => `${account.accountType}:${account.userId}`;

const ensureAchievementIndexes = async () => {
    await getMongo().collection(ACHIEVEMENT_UNLOCKS).createIndexes([
        { key: { profileId: 1, unlockedAt: -1 }, name: "profile_recent" },
        { key: { achievementId: 1 }, name: "by_achievement" }
    ]);
};

// ---------- settings (the member's own) ----------

// Who can open the profile: every member, members who share a squad with the
// owner, or nobody but the owner
const VISIBILITIES = ["public", "squadmates", "private"];

const DEFAULT_SETTINGS = {
    certificate_name: null,
    visibility: "public",
    dm_privacy: "everyone",
    show_stats: true,
    show_achievements: true,
    show_certificates: true
};

const loadRow = async (account) => {
    const { rows } = await pool.query(
        "SELECT * FROM account_profiles WHERE account_type = $1 AND account_id = $2",
        [account.accountType, account.userId]
    );
    return rows[0] || null;
};

const settingsView = (row, account, username) => {
    const r = row || DEFAULT_SETTINGS;
    const nickname = row ? row.nickname : fallbackNickname(account.userId);
    return {
        nickname,
        // No nickname chosen yet (shown as "member-…")
        hasNickname: Boolean(row),
        // Members see this name, and it's also the login name: worth changing
        nicknameIsUsername: Boolean(username) && nickname.toLowerCase() === String(username).toLowerCase(),
        avatar: row ? avatarPath(account.accountType, account.userId, row.avatar_updated_at) : null,
        certificateName: r.certificate_name || null,
        visibility: r.visibility,
        // Who can start a DM: everyone (strangers as requests), squadmates, nobody
        dmPrivacy: r.dm_privacy || "everyone",
        show: {
            stats: r.show_stats,
            achievements: r.show_achievements,
            certificates: r.show_certificates
        }
    };
};

const usernameOf = async (account) => {
    const names = await findDisplayNames([{ accountType: account.accountType, id: account.userId }]);
    const me = names.get(keyOf(account));
    return me ? me.username : null;
};

// GET /api/profile/me
const getSettings = async (account) => {
    const [row, username] = await Promise.all([loadRow(account), usernameOf(account)]);
    return settingsView(row, account, username);
};

// GET /api/profile/nickname-available?nickname=
const checkNickname = async (account, value) => {
    const nickname = String(value || "").trim();
    const error = validateNickname(nickname);
    if (error) return { nickname, available: false, message: error };
    if (await isNicknameTaken(nickname, account)) {
        return { nickname, available: false, message: "That nickname is already taken" };
    }
    return { nickname, available: true, message: null };
};

// PUT /api/profile/me  { nickname?, certificateName?, visibility?: "public" | "squadmates" | "private", dmPrivacy?,
//                        showStats?, showAchievements?, showCertificates?: "true" | "false" }
// Every API field is text (Middleware/validateInput.js). Fields left out are kept.
const updateSettings = async (account, input = {}) => {
    const current = (await loadRow(account)) || null;
    const next = {
        nickname: current ? current.nickname : null,
        certificate_name: current ? current.certificate_name : null,
        visibility: current ? current.visibility : "public",
        dm_privacy: current ? current.dm_privacy : "everyone",
        show_stats: current ? current.show_stats : true,
        show_achievements: current ? current.show_achievements : true,
        show_certificates: current ? current.show_certificates : true
    };

    if (input.nickname !== undefined) {
        const nickname = String(input.nickname || "").trim();
        const error = validateNickname(nickname);
        if (error) throw new ProfileError(400, error);
        if (await isNicknameTaken(nickname, account)) throw new ProfileError(409, "That nickname is already taken");
        next.nickname = nickname;
    }

    if (!next.nickname) {
        throw new ProfileError(400, "Choose a nickname first: it's the name other members see");
    }

    if (input.certificateName !== undefined) {
        const name = normalizeCertificateName(input.certificateName);
        if (name) {
            const error = validateCertificateName(name);
            if (error) throw new ProfileError(400, error);
        }
        next.certificate_name = name || null;
    }

    if (input.dmPrivacy !== undefined) {
        if (!["everyone", "squadmates", "nobody"].includes(input.dmPrivacy)) {
            throw new ProfileError(400, "dmPrivacy must be everyone, squadmates or nobody");
        }
        next.dm_privacy = input.dmPrivacy;
    }

    if (input.visibility !== undefined) {
        if (!VISIBILITIES.includes(input.visibility)) {
            throw new ProfileError(400, "Visibility must be public, squadmates or private");
        }
        next.visibility = input.visibility;
    }

    for (const [field, column] of [["showStats", "show_stats"], ["showAchievements", "show_achievements"], ["showCertificates", "show_certificates"]]) {
        const value = input[field];
        if (value === undefined || value === null) continue;
        if (!["true", "false"].includes(String(value))) throw new ProfileError(400, `${field} must be "true" or "false"`);
        next[column] = String(value) === "true";
    }

    try {
        await pool.query(
            `INSERT INTO account_profiles
                 (account_id, account_type, nickname, certificate_name, visibility, show_stats, show_achievements, show_certificates, dm_privacy)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
             ON CONFLICT (account_id, account_type) DO UPDATE SET
                 nickname = EXCLUDED.nickname,
                 certificate_name = EXCLUDED.certificate_name,
                 visibility = EXCLUDED.visibility,
                 show_stats = EXCLUDED.show_stats,
                 show_achievements = EXCLUDED.show_achievements,
                 show_certificates = EXCLUDED.show_certificates,
                 dm_privacy = EXCLUDED.dm_privacy,
                 updated_at = CURRENT_TIMESTAMP`,
            [account.userId, account.accountType, next.nickname, next.certificate_name, next.visibility,
                next.show_stats, next.show_achievements, next.show_certificates, next.dm_privacy]
        );
    } catch (error) {
        // Two members saving the same nickname at once: the other one won
        if (error.code === "23505" && /nickname/.test(error.constraint || "")) {
            throw new ProfileError(409, "That nickname is already taken");
        }
        throw error;
    }

    return getSettings(account);
};

// ---------- stats ----------

// Range challenges members can see (same rule as the Cyber Range list)
const rangeChallenges = async () => {
    const hidden = CHALLENGES.filter((c) => c.manifest.visibility === "event");
    const released = hidden.length > 0 ? await events.releasedSlugs() : new Set();
    return CHALLENGES.filter((c) => c.manifest.visibility !== "event" || released.has(c.slug));
};

const levelOf = (xp) => {
    const level = Math.floor(xp / XP_PER_LEVEL) + 1;
    const rank = RANKS.filter((r) => r.from <= level).pop();
    return { level, title: rank ? rank.title : null };
};

// Read-only: viewing a profile must not create learn data for its owner
const learnStats = async (key) => {
    const profile = (await getMongo().collection("learn_profiles").findOne({ _id: key })) || {};
    const xp = profile.xp || 0;
    const courses = Object.values(COURSES).map((course) => {
        const state = (profile.courses && profile.courses[course.slug]) || {};
        const topics = state.topics || {};
        const done = course.topics.filter((t) => topics[t.id] && topics[t.id].completedAt).length;
        const total = course.topics.length;
        return {
            slug: course.slug,
            title: course.title,
            topicsDone: done,
            topicsTotal: total,
            modulesCleared: (state.modulesCleared || []).length,
            modulesTotal: course.modules.length,
            pct: total ? Math.round((done / total) * 100) : 0,
            completed: total > 0 && done === total,
            chests: (state.chests || []).length
        };
    });

    return {
        xp,
        ...levelOf(xp),
        bestStreak: (profile.streak && profile.streak.best) || 0,
        topicsDone: courses.reduce((s, c) => s + c.topicsDone, 0),
        modulesCleared: courses.reduce((s, c) => s + c.modulesCleared, 0),
        coursesCompleted: courses.filter((c) => c.completed).length,
        chests: courses.reduce((s, c) => s + c.chests, 0),
        courses
    };
};

const ctfStats = async (account, range, { withRank }) => {
    const rangeSlugs = new Map(range.map((c) => [c.slug, c]));
    const rows = await progress.listProgress(account);
    const solved = rows.filter((r) => r.status === "solved" && rangeSlugs.has(r.challengeSlug));

    const byDifficulty = { easy: 0, medium: 0, hard: 0, insane: 0 };
    const byCategory = {};
    for (const r of solved) {
        const m = rangeSlugs.get(r.challengeSlug).manifest;
        byDifficulty[m.difficulty] = (byDifficulty[m.difficulty] || 0) + 1;
        byCategory[m.category] = (byCategory[m.category] || 0) + 1;
    }

    const points = solved.reduce((s, r) => s + (r.score || 0), 0);

    let rank = null;
    if (withRank && points > 0) {
        const totals = new Map();
        for (const r of await progress.listSolves()) {
            const id = `${r.accountType}:${r.accountId}`;
            totals.set(id, (totals.get(id) || 0) + (r.score || 0));
        }
        rank = [...totals.values()].filter((v) => v > points).length + 1;
    }

    const { rows: [joined] } = await pool.query(
        "SELECT count(*)::int AS n FROM ctf_event_participants WHERE account_id = $1 AND account_type = $2",
        [account.userId, account.accountType]
    );

    return {
        solved: solved.length,
        total: range.length,
        points,
        rank,
        byDifficulty,
        byCategory,
        solvedWithoutHints: solved.filter((r) => !r.hintPenalty).length,
        cveSolved: solved.filter((r) => rangeSlugs.get(r.challengeSlug).manifest.cve).length,
        cveTotal: range.filter((c) => c.manifest.cve).length,
        eventsJoined: joined ? joined.n : 0
    };
};

const certificateStats = async (key) => {
    const docs = await getMongo().collection("certificates")
        .find({ profileId: key, status: "valid" }, { projection: { trackTitle: 1, level: 1, kind: 1, issuedAt: 1 } })
        .sort({ issuedAt: -1 })
        .toArray();
    return {
        count: docs.length,
        // Title, level and date only: the holder name and serial (which opens
        // the verification page) would show the member's real name
        list: docs.map((d) => ({
            title: d.trackTitle,
            level: d.level || null,
            kind: d.kind === "event" ? "event" : "track",
            issuedAt: d.issuedAt ? d.issuedAt.toISOString() : null
        }))
    };
};

const communityStats = async (key) => {
    const db = getMongo();
    const [posts, comments, likes] = await Promise.all([
        db.collection("community_posts").countDocuments({ authorKey: key, status: "visible" }),
        db.collection("community_comments").countDocuments({ authorKey: key, status: "visible" }),
        db.collection("community_posts").aggregate([
            { $match: { authorKey: key, status: "visible" } },
            { $group: { _id: null, likes: { $sum: "$likeCount" } } }
        ]).toArray()
    ]);
    return { posts, comments, likesReceived: likes[0] ? likes[0].likes : 0 };
};

// Everything the profile and the achievements read, for one account
const collectStats = async (account, { withRank = false } = {}) => {
    const key = keyOf(account);
    const range = await rangeChallenges();
    const [learn, ctf, certificates, community] = await Promise.all([
        learnStats(key),
        ctfStats(account, range, { withRank }),
        certificateStats(key),
        communityStats(key)
    ]);
    return {
        learn,
        ctf,
        certificates,
        community,
        ctx: { rangeTotal: range.length, cveTotal: ctf.cveTotal }
    };
};

// ---------- achievements ----------

let rarityCache = { at: 0, counts: new Map(), members: 0 };

// achievementId -> share of members who have it (0..1), cached for a few minutes
const rarity = async () => {
    if (Date.now() - rarityCache.at < RARITY_CACHE_MS) return rarityCache;

    const [counts, { rows: [members] }] = await Promise.all([
        getMongo().collection(ACHIEVEMENT_UNLOCKS).aggregate([
            { $group: { _id: "$achievementId", n: { $sum: 1 } } }
        ]).toArray(),
        pool.query("SELECT count(*)::int AS n FROM account_profiles")
    ]);

    rarityCache = {
        at: Date.now(),
        counts: new Map(counts.map((c) => [c._id, c.n])),
        members: members ? members.n : 0
    };
    return rarityCache;
};

// Works out the account's achievements from its stats and records any new
// unlock (with today's date). Returns the full list, unlocked first.
const evaluateAchievements = async (account, stats) => {
    const key = keyOf(account);
    const col = getMongo().collection(ACHIEVEMENT_UNLOCKS);
    const stored = new Map(
        (await col.find({ profileId: key }).toArray()).map((d) => [d.achievementId, d.unlockedAt])
    );

    const now = new Date();
    const fresh = [];
    const list = ACHIEVEMENTS.map((a) => {
        const goal = typeof a.goal === "function" ? a.goal(stats.ctx) : a.goal;
        const value = Math.max(0, Number(a.value(stats)) || 0);
        // A goal of 0 (e.g. no CVE challenges exist yet) can't be earned
        const reached = goal > 0 && value >= goal;
        if (reached && !stored.has(a.id)) {
            fresh.push(a.id);
            stored.set(a.id, now);
        }
        return {
            id: a.id,
            title: a.title,
            description: a.description,
            icon: a.icon,
            tier: a.tier,
            category: a.category,
            goal,
            value: Math.min(value, goal),
            unlockedAt: stored.has(a.id) ? new Date(stored.get(a.id)).toISOString() : null
        };
    });

    if (fresh.length) {
        await col.bulkWrite(fresh.map((id) => ({
            updateOne: {
                filter: { _id: `${key}|${id}` },
                update: { $setOnInsert: { profileId: key, achievementId: id, unlockedAt: now } },
                upsert: true
            }
        })), { ordered: false });
        rarityCache.at = 0; // counts changed
    }

    const { counts, members } = await rarity();
    for (const a of list) {
        a.rarity = members > 0 ? Math.round(((counts.get(a.id) || 0) / members) * 1000) / 10 : null;
    }

    const tierRank = (t) => TIERS.indexOf(t);
    list.sort((a, b) =>
        Boolean(b.unlockedAt) - Boolean(a.unlockedAt) ||
        (a.unlockedAt && b.unlockedAt ? b.unlockedAt.localeCompare(a.unlockedAt) : 0) ||
        tierRank(a.tier) - tierRank(b.tier)
    );

    return {
        unlocked: list.filter((a) => a.unlockedAt).length,
        total: list.length,
        list
    };
};

// Records new unlocks without building a profile (called after the member
// does something, e.g. from the dashboard), so unlock dates stay accurate
const syncAchievements = async (account) => {
    const stats = await collectStats(account);
    await evaluateAchievements(account, stats);
};

// ---------- the public profile ----------

const accountRow = async (accountType, id) => {
    const table = ACCOUNT_TABLES[accountType];
    if (!table) return null;
    const { rows } = await pool.query(
        `SELECT created_at, current_status FROM public.${table} WHERE id = $1`,
        [id]
    );
    return rows[0] || null;
};

// GET /api/profile/u/:nickname
// Owners always see everything (with `hidden` saying what others can't see);
// other members see what the visibility settings allow.
const getPublicProfile = async (viewer, nickname) => {
    const target = await findAccountByNickname(nickname);
    if (!target) throw new ProfileError(404, "No member with that nickname");

    const account = { accountType: target.accountType, userId: target.id };
    const isMe = viewer.accountType === account.accountType && viewer.userId === account.userId;

    const [row, names, acct] = await Promise.all([
        loadRow(account),
        findDisplayNames([{ accountType: account.accountType, id: account.userId }]),
        accountRow(account.accountType, account.userId)
    ]);
    const settings = settingsView(row, account, null);
    const info = names.get(keyOf(account)) || {};

    const base = {
        nickname: settings.nickname,
        avatar: settings.avatar,
        isMe,
        accountLabel: USER_TYPE_LABELS[info.userType] || "Member",
        memberSince: acct && acct.created_at ? new Date(acct.created_at).toISOString() : null
    };

    // Hidden from this viewer: only the nickname and picture (which members see
    // next to every post anyway). `reason` lets the page say why.
    if (!isMe && settings.visibility !== "public") {
        const allowed = settings.visibility === "squadmates"
            // required here: chatService is a large module this one doesn't otherwise need
            && await require("./chatService").shareASquad(keyOf(viewer), keyOf(account));
        if (!allowed) {
            return { ...base, memberSince: null, private: true, reason: settings.visibility };
        }
    }

    const show = isMe ? { stats: true, achievements: true, certificates: true } : settings.show;
    const stats = await collectStats(account, { withRank: show.stats });
    const achievements = await evaluateAchievements(account, stats);

    return {
        ...base,
        private: false,
        ...(isMe ? {
            visibility: settings.visibility,
            hidden: {
                // "squadmates" also counts: members outside the owner's squads can't open it
                profile: settings.visibility !== "public",
                stats: !settings.show.stats,
                achievements: !settings.show.achievements,
                certificates: !settings.show.certificates
            }
        } : {}),
        level: { level: stats.learn.level, title: stats.learn.title, xp: stats.learn.xp },
        stats: show.stats ? {
            learn: {
                xp: stats.learn.xp,
                level: stats.learn.level,
                title: stats.learn.title,
                levelXp: stats.learn.xp % XP_PER_LEVEL,
                levelGoal: XP_PER_LEVEL,
                bestStreak: stats.learn.bestStreak,
                topicsDone: stats.learn.topicsDone,
                courses: stats.learn.courses.map(({ chests, ...c }) => c)
            },
            ctf: {
                solved: stats.ctf.solved,
                total: stats.ctf.total,
                points: stats.ctf.points,
                rank: stats.ctf.rank,
                byDifficulty: stats.ctf.byDifficulty,
                byCategory: stats.ctf.byCategory,
                cveSolved: stats.ctf.cveSolved,
                cveTotal: stats.ctf.cveTotal,
                eventsJoined: stats.ctf.eventsJoined
            },
            community: stats.community
        } : null,
        achievements: show.achievements ? achievements : null,
        certificates: show.certificates ? stats.certificates.list : null
    };
};

// Account deleted: drop its achievement unlocks (account_profiles goes with
// the Postgres cleanup)
const deleteAccountData = async (key) => {
    await getMongo().collection(ACHIEVEMENT_UNLOCKS).deleteMany({ profileId: key });
    await getMongo().collection(AVATARS).deleteOne({ _id: key });
};

// ---------- profile picture ----------

// PUT /api/profile/avatar  { image: "data:image/webp;base64,..." }
// Every API field is text, so the picture arrives as a data URL.
const setAvatar = async (account, image) => {
    let picture;
    try {
        picture = parseImageDataUrl(image, { maxBytes: AVATAR_MAX_BYTES, minSide: 32, maxSide: AVATAR_MAX_SIDE });
    } catch (error) {
        if (error instanceof ImageError) throw new ProfileError(400, error.message);
        throw error;
    }

    // The picture belongs to the profile row, which exists once a nickname is chosen
    const row = await loadRow(account);
    if (!row) throw new ProfileError(400, "Choose a nickname first, then add a picture");

    const now = new Date();
    await getMongo().collection(AVATARS).replaceOne(
        { _id: keyOf(account) },
        { data: picture.buffer, contentType: picture.contentType, width: picture.width, height: picture.height, bytes: picture.buffer.length, updatedAt: now },
        { upsert: true }
    );
    await pool.query(
        "UPDATE account_profiles SET avatar_updated_at = $3, updated_at = CURRENT_TIMESTAMP WHERE account_type = $1 AND account_id = $2",
        [account.accountType, account.userId, now]
    );
    return getSettings(account);
};

// DELETE /api/profile/avatar (also used by admins to remove a picture)
const removeAvatar = async (account) => {
    await getMongo().collection(AVATARS).deleteOne({ _id: keyOf(account) });
    await pool.query(
        "UPDATE account_profiles SET avatar_updated_at = NULL, updated_at = CURRENT_TIMESTAMP WHERE account_type = $1 AND account_id = $2",
        [account.accountType, account.userId]
    );
    return getSettings(account);
};

// GET /api/profile/avatar/:accountType/:id -> { data, contentType, updatedAt } or null
const findAvatar = async (accountType, id) => {
    if (!ACCOUNT_TABLES[accountType] || !/^[0-9a-f-]{36}$/i.test(String(id))) return null;
    const doc = await getMongo().collection(AVATARS).findOne({ _id: `${accountType}:${id}` });
    return doc ? { data: doc.data.buffer ? Buffer.from(doc.data.buffer) : doc.data, contentType: doc.contentType, updatedAt: doc.updatedAt } : null;
};

module.exports = {
    ProfileError,
    setAvatar,
    removeAvatar,
    findAvatar,
    ensureAchievementIndexes,
    getSettings,
    updateSettings,
    checkNickname,
    getPublicProfile,
    syncAchievements,
    deleteAccountData
};
