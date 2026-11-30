// Root by Guesswork: root's password is "the company name + founding year".
// The banner gives both, a note from IT gives the rule; su, then read
// /root/personal/flag.txt.
// Randomized per learner: user, host, company and year (so the password).

const { NAMES } = require("../../../terminal/data");

const COMPANIES = ["Brightleaf", "Orbitel", "Zenvault", "Quantix", "Northwind", "Bluepeak", "Lumora", "Tidewell"];

module.exports = {
    build: ({ flag, rand }) => {
        const user = rand.pick("user", NAMES);
        const home = `/home/${user}`;
        const company = rand.pick("company", COMPANIES);
        const year = rand.int("year", 2012, 2023);
        const rootPassword = `${company.toLowerCase()}${year}`;
        return {
            hostname: `${company.toLowerCase()}-srv${rand.int("host", 1, 9)}`,
            user,
            users: {
                root: { password: rootPassword },
                [user]: { password: rand.hex("password", 20) }
            },
            motd: `${company} Systems: internal server. Serving our customers since ${year}.`,
            files: {
                [`${home}/it-note.txt`]: [
                    "From: IT support",
                    "",
                    "Reminder: every new server gets our standard root password:",
                    "the company name followed by the year we were founded, all lowercase.",
                    "Please change it after setup!",
                    "",
                    "(Nobody ever does.)",
                    ""
                ].join("\n"),
                [`${home}/projects.txt`]: "- migrate the database\n- ask root for access to the backups\n",
                "/root/personal": { type: "dir", owner: "root", mode: 0o700 },
                "/root/personal/flag.txt": { owner: "root", mode: 0o600, content: `Only root should ever see this.\n\n${flag}\n` },
                "/root/personal/diary.txt": { owner: "root", mode: 0o600, content: "Day 1: set up the server. Kept the default password, I'll change it tomorrow.\nDay 400: still haven't.\n" },
                "/root/backup.sh": { owner: "root", mode: 0o700, content: "#!/bin/bash\n# nightly backup\ntar czf /var/backups/home.tgz /home\n" }
            },
            facts: { rootPassword, flagPath: "/root/personal/flag.txt" }
        };
    },

    objectives: {
        "become-root": (event) => event.type === "user" && event.user === "root",
        "read-flag": (event, machine) => event.type === "read" && event.path === machine.facts.flagPath
    },

    solve: (machine) => ["cat it-note.txt", "cat /etc/motd", "su", machine.facts.rootPassword, "cd /root/personal", "cat flag.txt"]
};
