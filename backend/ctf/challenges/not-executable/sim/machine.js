// Not Executable: a script that prints the flag, without the execute
// permission. chmod +x, then ./script.
// Randomized per learner: user, host and the script's name.

const { NAMES } = require("../../../terminal/data");

const SCRIPTS = ["get_flag.sh", "unlock.sh", "reveal.sh", "show_code.sh"];

module.exports = {
    build: ({ flag, rand }) => {
        const user = rand.pick("user", NAMES);
        const home = `/home/${user}`;
        const script = rand.pick("script", SCRIPTS);
        return {
            hostname: `training-${rand.int("host", 10, 99)}`,
            user,
            users: { [user]: { password: rand.hex("password", 20) } },
            files: {
                [`${home}/${script}`]: {
                    mode: 0o644,
                    content: [
                        "#!/bin/bash",
                        `# Prints your flag. Run me: ./${script}`,
                        "source /opt/vault/lib.sh",
                        'vault_print_flag "$USER"',
                        ""
                    ].join("\n"),
                    run: () => `Access granted.\n\n${flag}`
                },
                [`${home}/message.txt`]: `Hey! I left you ${script}. Just run it and it prints the flag.\nIt worked on my machine...\n`,
                "/opt/vault": { type: "dir", owner: "root", mode: 0o700 },
                "/opt/vault/lib.sh": { owner: "root", mode: 0o600, content: "# vault helpers\n" }
            },
            facts: { script, scriptPath: `${home}/${script}` }
        };
    },

    objectives: {
        "make-executable": (event, machine) => event.type === "chmod" && event.path === machine.facts.scriptPath && (event.mode & 0o100) !== 0,
        "run-script": (event, machine) => event.type === "exec" && event.path === machine.facts.scriptPath
    },

    solve: (machine) => ["ls -l", `./${machine.facts.script}`, `chmod +x ${machine.facts.script}`, `./${machine.facts.script}`]
};
