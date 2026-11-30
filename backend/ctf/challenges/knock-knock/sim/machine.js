// Knock Knock: door.test has ssh, http and one service on a high port that
// nmap's default scan doesn't cover. nmap -p-, then nc to that port.
// Randomized per learner: user, the server's IP and the hidden port.

const { NAMES } = require("../../../terminal/data");
const { isCommonPort } = require("../../../terminal/network");

module.exports = {
    build: ({ flag, rand }) => {
        const user = rand.pick("user", NAMES);
        const ip = `192.0.2.${rand.int("ip", 10, 250)}`;
        let port = rand.int("port", 1100, 60000);
        while (isCommonPort(port)) port += 1;
        return {
            hostname: `lab-${rand.int("host", 10, 99)}`,
            user,
            users: { [user]: { password: rand.hex("password", 20) } },
            network: {
                hosts: [{
                    ip,
                    names: ["door.test"],
                    ports: {
                        22: { service: "ssh", version: "OpenSSH 8.9p1 Ubuntu 3ubuntu0.6", banner: "SSH-2.0-OpenSSH_8.9p1 Ubuntu-3ubuntu0.6" },
                        80: {
                            service: "http",
                            version: "nginx 1.24.0",
                            http: { "/": { body: "<html><body>\n<h1>Nothing here</h1>\n<p>The real door isn't one of the usual ones.</p>\n</body></html>\n" } }
                        },
                        [port]: {
                            service: "unknown",
                            banner: `Knock knock!\nWho's there?\nYou, apparently. Not many people find this door.\n\n${flag}`
                        }
                    }
                }]
            },
            files: {
                [`/home/${user}/target.txt`]: "Target: door.test\nThey say it only answers to people who knock on the right door.\n"
            },
            facts: { ip, port }
        };
    },

    objectives: {
        "scan-all": (event, machine) => event.type === "scan" && event.host === machine.facts.ip && event.open.includes(machine.facts.port),
        knock: (event, machine) => event.type === "connect" && event.host === machine.facts.ip && event.port === machine.facts.port
    },

    solve: (machine) => ["nmap door.test", "nmap -p- door.test", `nc door.test ${machine.facts.port}`]
};
