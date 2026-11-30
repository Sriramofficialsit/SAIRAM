// Running Secrets: root started a program with the flag as a --token
// argument; ps aux shows every process's command line.
// Randomized per learner: user, host, the program's name, server IP and PID.

const { NAMES } = require("../../../terminal/data");

const AGENTS = ["backup-agent", "sync-daemon", "metrics-collector", "cloud-uploader"];

module.exports = {
    build: ({ flag, rand }) => {
        const user = rand.pick("user", NAMES);
        const agent = rand.pick("agent", AGENTS);
        const processes = rand.shuffle("order", [
            { user: "www-data", cmd: "/usr/sbin/apache2 -k start" },
            { user: "www-data", cmd: "/usr/sbin/apache2 -k start" },
            { user: "mysql", cmd: "/usr/sbin/mysqld" },
            { user: "root", cmd: "/usr/lib/snapd/snapd" },
            { user: "node", cmd: "node /srv/app/server.js --port 3000" },
            { user: "root", cmd: "/usr/bin/python3 /opt/monitor/check_disk.py --every 60" },
            { user: "root", cmd: `/usr/local/bin/${agent} --server 192.0.2.${rand.int("ip", 20, 250)} --token ${flag}` }
        ]).map((p, i) => ({ ...p, pid: 640 + i * 37 + rand.int(`pid:${i}`, 0, 30) }));
        return {
            hostname: `app-${rand.int("host", 10, 99)}`,
            user,
            users: { [user]: { password: rand.hex("password", 20) }, "www-data": { password: null, home: "/var/www" }, mysql: { password: null, home: "/var/lib/mysql" }, node: { password: null, home: "/srv/app" } },
            processes,
            files: {
                [`/home/${user}/ticket.txt`]: `Ticket #4412: "${agent} keeps its token somewhere safe" -- closed, works as intended.\n`,
                [`/usr/local/bin/${agent}`]: { mode: 0o755, content: "\u007fELF (binary file)\n" }
            },
            facts: { agent }
        };
    },

    objectives: {
        "list-processes": (event) => event.type === "ps" && event.all
    },

    solve: () => ["ps", "ps aux"]
};
