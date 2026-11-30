// Breadcrumbs: the flag's 24 characters are split into four pieces, each in
// the name of a router on the way to far-away.test. traceroute shows them;
// the learner puts CTF{piece1piece2piece3piece4} together.
// Randomized per learner: user, IPs and where the pieces sit on the route.

const { NAMES } = require("../../../terminal/data");

const ROUTERS = ["core1.backbone.test", "ix-chennai.test", "core2.backbone.test", "border.transit.test"];

module.exports = {
    build: ({ flag, rand }) => {
        const user = rand.pick("user", NAMES);
        const inner = flag.slice(flag.indexOf("{") + 1, -1);
        const size = Math.ceil(inner.length / 4);
        const pieces = [0, 1, 2, 3].map((i) => inner.slice(i * size, (i + 1) * size));

        // The four crumbs in order, with ordinary routers and one silent hop slotted in between
        const route = pieces.map((piece, i) => ({ name: `crumb${i + 1}-${piece}.relay.test` }));
        for (const [i, name] of ROUTERS.entries()) {
            route.splice(rand.int(`slot:${i}`, 0, route.length), 0, { name });
        }
        route.splice(rand.int("silent", 1, route.length - 1), 0, { timeout: true });
        // Right after the home gateway: the internet provider
        route.unshift({ name: "isp-edge.test" });
        route.forEach((hop, i) => {
            if (!hop.timeout) hop.ip = `203.0.113.${rand.int(`ip:${i}`, 2, 250)}`;
        });

        const ip = `198.51.100.${rand.int("ip", 10, 250)}`;
        return {
            hostname: `lab-${rand.int("host", 10, 99)}`,
            user,
            users: { [user]: { password: rand.hex("password", 20) } },
            network: {
                hosts: [{
                    ip,
                    names: ["far-away.test"],
                    route,
                    ports: {
                        80: { service: "http", version: "nginx 1.24.0", http: { "/": { body: "<html><body><h1>You made it!</h1><p>The flag isn't here: it was dropped along the way.</p></body></html>\n" } } }
                    }
                }]
            },
            files: {
                [`/home/${user}/note.txt`]: "Somewhere between here and far-away.test, four crumbs were left behind.\n"
            },
            facts: { ip, pieces }
        };
    },

    objectives: {
        "ping-host": (event, machine) => event.type === "ping" && event.host === machine.facts.ip,
        "trace-route": (event, machine) => event.type === "trace" && event.host === machine.facts.ip
    },

    // The learner reads the pieces from traceroute and types the flag; echo stands in for that
    solve: (machine) => ["ping far-away.test", "traceroute far-away.test", `echo CTF{${machine.facts.pieces.join("")}}`]
};
