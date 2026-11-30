// History Repeats: the previous owner of the learner's account once typed an
// admin's password as a command; it's in ~/.bash_history (and `history`).
// su to that admin and read the flag in their home folder.
// Randomized per learner: user, host, the admin's name and password.

const { NAMES } = require("../../../terminal/data");

const ADMINS = ["deploy", "devops", "sysadmin", "backup", "webadmin"];
const WORDS = ["Sunset", "Monsoon", "Falcon", "Harbor", "Cobalt", "Meadow", "Thunder", "Saffron"];

module.exports = {
    build: ({ flag, rand }) => {
        const user = rand.pick("user", NAMES);
        const home = `/home/${user}`;
        const admin = rand.pick("admin", ADMINS);
        const password = `${rand.pick("word", WORDS)}@${rand.int("digits", 10, 99)}`;
        const adminHome = `/home/${admin}`;
        const history = [
            "ls",
            "cd projects",
            "git pull",
            "npm install",
            "cd ..",
            "df -h",
            `ssh ${admin}@192.0.2.15`,
            "exit",
            `su ${admin}`,
            password,
            `su ${admin}`,
            `ls /home/${admin}`,
            "exit",
            "nano todo.txt",
            "clear"
        ];
        return {
            hostname: `ops-${rand.int("host", 10, 99)}`,
            user,
            users: {
                [user]: { password: rand.hex("password", 20) },
                [admin]: { password, groups: ["adm"] }
            },
            files: {
                [`${home}/.bash_history`]: { mode: 0o600, content: `${history.join("\n")}\n` },
                [`${home}/handover.txt`]: `Hi! This account is yours now.\nIf you need anything from ${admin}, good luck: nobody knows that password.\n`,
                [`${home}/projects/README.md`]: "# internal tools\n",
                [adminHome]: { type: "dir", owner: admin, mode: 0o700 },
                [`${adminHome}/flag.txt`]: { owner: admin, mode: 0o600, content: `Welcome, ${admin}.\n\n${flag}\n` },
                [`${adminHome}/notes.txt`]: { owner: admin, mode: 0o600, content: "TODO: stop typing passwords in the terminal.\n" }
            },
            facts: { admin, password, history: `${home}/.bash_history`, flagPath: `${adminHome}/flag.txt` }
        };
    },

    objectives: {
        "read-history": (event, machine) => event.type === "read" && event.path === machine.facts.history,
        "become-admin": (event, machine) => event.type === "user" && event.user === machine.facts.admin,
        "read-flag": (event, machine) => event.type === "read" && event.path === machine.facts.flagPath
    },

    solve: (machine) => ["history", `su ${machine.facts.admin}`, machine.facts.password, "cd ~", "cat flag.txt"]
};
