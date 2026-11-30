// Achievements: badges a member earns automatically, shown on their public
// profile (services/profileService.js).
//
// Each one reads a number from the member's stats (collectStats in
// profileService) and is unlocked once that number reaches `goal`. A goal
// can be a function of the platform (`ctx`), e.g. "every CVE challenge"
// follows the challenges that exist. Locked achievements show progress
// (value / goal).
//
// Unlocks are recorded with their date the first time they're seen, and are
// never taken back (e.g. if a challenge is added later, "Range Clear"
// stays unlocked for those who had it).
//
// Adding one: a new entry here. Keep ids stable (they're stored), and
// check that `value` uses a field collectStats provides.
//
//   id        stored; never rename
//   tier      bronze | silver | gold | platinum (rarer = higher)
//   category  learn | ctf | certification | community
//   icon      a frontend icon name (ic-*)

const ACHIEVEMENTS = [
    // ---------- Learn path ----------
    {
        id: "first-topic", category: "learn", tier: "bronze", icon: "ic-book",
        title: "First Steps", description: "Complete your first topic",
        value: (s) => s.learn.topicsDone, goal: 1
    },
    {
        id: "module-cleared", category: "learn", tier: "silver", icon: "ic-layers",
        title: "Module Master", description: "Clear every topic in a module",
        value: (s) => s.learn.modulesCleared, goal: 1
    },
    {
        id: "course-complete", category: "learn", tier: "gold", icon: "ic-award",
        title: "Network Graduate", description: "Finish a whole course",
        value: (s) => s.learn.coursesCompleted, goal: 1
    },
    {
        id: "level-5", category: "learn", tier: "bronze", icon: "ic-star",
        title: "Rising Signal", description: "Reach level 5",
        value: (s) => s.learn.level, goal: 5
    },
    {
        id: "level-10", category: "learn", tier: "silver", icon: "ic-star",
        title: "Double Digits", description: "Reach level 10",
        value: (s) => s.learn.level, goal: 10
    },
    {
        id: "streak-7", category: "learn", tier: "silver", icon: "ic-flame",
        title: "On Fire", description: "Keep a 7-day learning streak",
        value: (s) => s.learn.bestStreak, goal: 7
    },
    {
        id: "streak-30", category: "learn", tier: "gold", icon: "ic-flame",
        title: "Unstoppable", description: "Keep a 30-day learning streak",
        value: (s) => s.learn.bestStreak, goal: 30
    },
    {
        id: "chests-5", category: "learn", tier: "bronze", icon: "ic-chest",
        title: "Treasure Hunter", description: "Open 5 reward chests",
        value: (s) => s.learn.chests, goal: 5
    },

    // ---------- Cyber Range and CTF Arena ----------
    {
        id: "first-flag", category: "ctf", tier: "bronze", icon: "ic-flag",
        title: "First Blood", description: "Capture your first flag in the Cyber Range",
        value: (s) => s.ctf.solved, goal: 1
    },
    {
        id: "flags-10", category: "ctf", tier: "silver", icon: "ic-flag",
        title: "Flag Collector", description: "Capture 10 flags in the Cyber Range",
        value: (s) => s.ctf.solved, goal: 10
    },
    {
        id: "medium-solve", category: "ctf", tier: "silver", icon: "ic-target",
        title: "Step It Up", description: "Solve a medium (or harder) challenge",
        value: (s) => s.ctf.byDifficulty.medium + s.ctf.byDifficulty.hard + s.ctf.byDifficulty.insane, goal: 1
    },
    {
        id: "no-hints-5", category: "ctf", tier: "silver", icon: "ic-shield",
        title: "Pure Skill", description: "Solve 5 challenges without opening a hint",
        value: (s) => s.ctf.solvedWithoutHints, goal: 5
    },
    {
        id: "points-1000", category: "ctf", tier: "gold", icon: "ic-gem",
        title: "Four Digits", description: "Score 1,000 points in the Cyber Range",
        value: (s) => s.ctf.points, goal: 1000
    },
    {
        id: "cve-hunter", category: "ctf", tier: "gold", icon: "ic-bug",
        title: "CVE Hunter", description: "Solve every CVE challenge",
        value: (s) => s.ctf.cveSolved, goal: (ctx) => ctx.cveTotal
    },
    {
        id: "range-clear", category: "ctf", tier: "platinum", icon: "ic-crown",
        title: "Range Clear", description: "Solve every challenge in the Cyber Range",
        value: (s) => s.ctf.solved, goal: (ctx) => ctx.rangeTotal
    },
    {
        id: "event-debut", category: "ctf", tier: "bronze", icon: "ic-swords",
        title: "Arena Debut", description: "Take part in a CTF Arena event",
        value: (s) => s.ctf.eventsJoined, goal: 1
    },

    // ---------- Certification ----------
    {
        id: "first-certificate", category: "certification", tier: "gold", icon: "ic-cert",
        title: "Certified", description: "Earn your first certificate",
        value: (s) => s.certificates.count, goal: 1
    },

    // ---------- Community ----------
    {
        id: "first-post", category: "community", tier: "bronze", icon: "ic-bulb",
        title: "Hello, World", description: "Publish your first community post",
        value: (s) => s.community.posts, goal: 1
    },
    {
        id: "comments-10", category: "community", tier: "bronze", icon: "ic-msg",
        title: "Conversationalist", description: "Write 10 comments",
        value: (s) => s.community.comments, goal: 10
    },
    {
        id: "likes-10", category: "community", tier: "silver", icon: "ic-heart",
        title: "Crowd Favourite", description: "Receive 10 likes on your posts",
        value: (s) => s.community.likesReceived, goal: 10
    }
];

const TIERS = ["bronze", "silver", "gold", "platinum"];
const CATEGORIES = ["learn", "ctf", "certification", "community"];

// Fails startup (with the reason) if an entry is malformed, like
// certifications/tracks.js does
const validateAchievements = () => {
    const ids = new Set();
    for (const a of ACHIEVEMENTS) {
        const where = `achievements/catalog.js "${a.id}"`;
        if (!/^[a-z0-9-]+$/.test(a.id || "")) throw new Error(`${where}: id must be lowercase letters, digits and hyphens`);
        if (ids.has(a.id)) throw new Error(`${where}: duplicate id`);
        ids.add(a.id);
        if (!TIERS.includes(a.tier)) throw new Error(`${where}: tier must be one of ${TIERS.join(", ")}`);
        if (!CATEGORIES.includes(a.category)) throw new Error(`${where}: category must be one of ${CATEGORIES.join(", ")}`);
        if (!a.title || !a.description || !a.icon) throw new Error(`${where}: needs title, description and icon`);
        if (typeof a.value !== "function") throw new Error(`${where}: value must be a function (stats) => number`);
        if (typeof a.goal !== "function" && !(Number.isInteger(a.goal) && a.goal > 0)) {
            throw new Error(`${where}: goal must be a positive integer or a function (ctx) => number`);
        }
    }
};

validateAchievements();

module.exports = { ACHIEVEMENTS, TIERS, CATEGORIES };
