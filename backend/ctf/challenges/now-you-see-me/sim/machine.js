// Now You See Me: the flag is in a hidden file (name starts with a dot) in
// the learner's home folder; plain ls doesn't show it, ls -a does.
// Randomized per learner: user, host and the hidden file's name.

const { NAMES } = require("../../../terminal/data");

const HIDDEN = [".secret_flag", ".hidden_note", ".do_not_read", ".private", ".backup_key"];

module.exports = {
    build: ({ flag, rand }) => {
        const user = rand.pick("user", NAMES);
        const home = `/home/${user}`;
        const name = rand.pick("file", HIDDEN);
        return {
            hostname: `training-${rand.int("host", 10, 99)}`,
            user,
            users: { [user]: { password: rand.hex("password", 20) } },
            files: {
                [`${home}/where-is-it.txt`]: "I put the flag in this folder, I promise.\nBut a plain ls will never show it ;)\n",
                [`${home}/todo.txt`]: "- water the plants\n- hide the flag better\n",
                [`${home}/photos`]: { type: "dir" },
                [`${home}/photos/beach.jpg`]: "(a photo of a beach)\n",
                [`${home}/music`]: { type: "dir" },
                [`${home}/.cache`]: { type: "dir" },
                [`${home}/.cache/thumbnails.db`]: "(thumbnail cache)\n",
                [`${home}/${name}`]: `You found the hidden file!\n\n${flag}\n`
            },
            facts: { home, name, flagPath: `${home}/${name}` }
        };
    },

    objectives: {
        "show-hidden": (event, machine) => event.type === "list" && event.hidden && event.path === machine.facts.home,
        "read-flag": (event, machine) => event.type === "read" && event.path === machine.facts.flagPath
    },

    solve: (machine) => ["ls", "ls -a", `cat ${machine.facts.name}`]
};
