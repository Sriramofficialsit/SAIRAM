// First Steps: the learner's first Linux machine. They're logged in, and the
// flag is in a plain file in their home folder: ls, then cat.
// Randomized per learner: the user name and the host name.

const USERS = ["maya", "arjun", "priya", "karthik", "divya", "rahul", "sneha", "vikram", "anika", "farhan"];

module.exports = {
    build: ({ flag, rand }) => {
        const user = rand.pick("user", USERS);
        const home = `/home/${user}`;
        return {
            hostname: `training-${rand.int("host", 10, 99)}`,
            user,
            users: { [user]: { password: rand.hex("password", 20) } },
            files: {
                [`${home}/welcome.txt`]: {
                    owner: user,
                    content: [
                        `Welcome to Linux, ${user}!`,
                        "",
                        "On Linux, everything lives in files and folders.",
                        "You are in your home folder right now (pwd shows where you are).",
                        "",
                        "  ls          shows the files in this folder",
                        "  cat FILE    prints a file on the screen",
                        "",
                        "The flag is in this folder too. Go and get it!",
                        ""
                    ].join("\n")
                },
                [`${home}/flag.txt`]: {
                    owner: user,
                    content: `Well done! You read your first file on Linux.\n\n${flag}\n`
                },
                [`${home}/Documents`]: { type: "dir", owner: user },
                [`${home}/Documents/todo.txt`]: {
                    owner: user,
                    content: "- learn ls\n- learn cat\n- learn cd (next challenge!)\n"
                },
                [`${home}/Downloads`]: { type: "dir", owner: user }
            },
            facts: { home, flagPath: `${home}/flag.txt` }
        };
    },

    objectives: {
        "list-home": (event, machine) => event.type === "list" && event.path === machine.facts.home,
        "read-flag": (event, machine) => event.type === "read" && event.path === machine.facts.flagPath
    },

    solve: () => ["ls", "cat flag.txt"]
};
