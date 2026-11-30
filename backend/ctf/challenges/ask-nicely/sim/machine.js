// Ask Nicely: the learner may run one file-reading command as root without
// a password (sudo -l shows which); with it they read /root/flag.txt.
// Randomized per learner: user, host and the allowed command.

const { NAMES } = require("../../../terminal/data");

const COMMANDS = ["cat", "head", "tail", "grep"];

module.exports = {
    build: ({ flag, rand }) => {
        const user = rand.pick("user", NAMES);
        const allowed = rand.pick("command", COMMANDS);
        return {
            hostname: `training-${rand.int("host", 10, 99)}`,
            user,
            users: { [user]: { password: rand.hex("password", 20) }, root: { password: rand.hex("root", 24) } },
            sudoers: [{ user, commands: [`/usr/bin/${allowed}`], nopasswd: true }],
            files: {
                [`/home/${user}/from-admin.txt`]: `Hi ${user},\n\nI've given you sudo for one command, so you can read the server logs.\nDon't go reading anything else ;)\n\n-- root\n`,
                "/root/flag.txt": { owner: "root", mode: 0o600, content: `Root-only file. You asked nicely.\n\n${flag}\n` },
                "/var/log/syslog": { owner: "root", group: "adm", mode: 0o640, content: "Nov 20 09:14:02 training CRON[412]: (root) CMD (backup.sh)\n" }
            },
            facts: { allowed, flagPath: "/root/flag.txt" }
        };
    },

    objectives: {
        "check-sudo": (event) => event.type === "sudo-list",
        "read-flag": (event, machine) => event.type === "read" && event.path === machine.facts.flagPath && event.user === "root"
    },

    solve: (machine) => [
        "sudo -l",
        machine.facts.allowed === "grep" ? "sudo grep CTF /root/flag.txt" : `sudo ${machine.facts.allowed} /root/flag.txt`
    ]
};
