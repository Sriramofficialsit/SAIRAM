// Lost & Found: flag.txt is buried a few folders deep in the learner's home
// folder, among look-alike folders. cd around, or find ~ -name flag.txt.
// Randomized per learner: user, host and the folders on the flag's path.

const { NAMES } = require("../../../terminal/data");

const PROJECTS = ["website", "mobile-app", "thesis", "budget", "garden-club", "robotics", "photo-album"];
const LEVEL1 = ["archive", "drafts", "old", "final", "misc", "2025"];
const LEVEL2 = ["notes", "backup", "v2", "keep", "private", "copy"];

module.exports = {
    build: ({ flag, rand }) => {
        const user = rand.pick("user", NAMES);
        const home = `/home/${user}`;
        const docs = `${home}/Documents`;
        const projects = rand.shuffle("projects", PROJECTS).slice(0, 4);
        const [project] = projects;
        const level1 = rand.pick("level1", LEVEL1);
        const level2 = rand.pick("level2", LEVEL2);
        const relative = `projects/${project}/${level1}/${level2}/flag.txt`;

        const files = {
            [`${home}/lost.txt`]: "I saved flag.txt somewhere in my home folder\nand now I can't find it. Too many folders!\n",
            [`${home}/Pictures/holiday/day1.jpg`]: "(a photo)\n",
            [`${home}/Music`]: { type: "dir" },
            [`${docs}/letters/letter-to-bank.txt`]: "Dear bank, please stop sending me letters.\n"
        };
        // Look-alike folders in every project, so the right one doesn't stand out
        for (const p of projects) {
            files[`${docs}/projects/${p}/README.txt`] = `Files for the ${p} project.\n`;
            for (const l1 of rand.shuffle(`l1:${p}`, LEVEL1).slice(0, 3)) {
                for (const l2 of rand.shuffle(`l2:${p}:${l1}`, LEVEL2).slice(0, 2)) {
                    files[`${docs}/projects/${p}/${l1}/${l2}/notes.txt`] = "Nothing important here.\n";
                }
            }
        }
        files[`${docs}/${relative}`] = `Found it!\n\n${flag}\n`;

        return {
            hostname: `training-${rand.int("host", 10, 99)}`,
            user,
            users: { [user]: { password: rand.hex("password", 20) } },
            files,
            facts: { home, docs, relative, flagPath: `${docs}/${relative}` }
        };
    },

    objectives: {
        "open-documents": (event, machine) => event.type === "cd" && event.path.startsWith(machine.facts.docs),
        "read-flag": (event, machine) => event.type === "read" && event.path === machine.facts.flagPath
    },

    solve: (machine) => ["cd Documents", "find ~ -name flag.txt", `cat ${machine.facts.relative}`]
};
