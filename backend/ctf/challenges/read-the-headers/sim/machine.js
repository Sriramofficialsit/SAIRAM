// Read the Headers: shop.test's home page carries the flag in a response
// header. curl shows only the page; curl -I / -i shows the headers.
// Randomized per learner: user, the server's IP and the header's name.

const { NAMES } = require("../../../terminal/data");

const HEADERS = ["X-Debug-Token", "X-Backend-Note", "X-Secret-Flag", "X-Dev-Comment"];

const page = (title, body) =>
    `<!doctype html>\n<html>\n<head><title>${title}</title></head>\n<body>\n${body}\n</body>\n</html>\n`;

module.exports = {
    build: ({ flag, rand }) => {
        const user = rand.pick("user", NAMES);
        const ip = `192.0.2.${rand.int("ip", 10, 250)}`;
        const header = rand.pick("header", HEADERS);
        return {
            hostname: `lab-${rand.int("host", 10, 99)}`,
            user,
            users: { [user]: { password: rand.hex("password", 20) } },
            network: {
                hosts: [{
                    ip,
                    names: ["shop.test", "www.shop.test"],
                    ports: {
                        80: {
                            service: "http",
                            version: "nginx 1.24.0",
                            http: {
                                "/": {
                                    headers: { "Cache-Control": "no-cache", [header]: flag },
                                    body: page("Brightleaf Shop", [
                                        "<h1>Brightleaf Shop</h1>",
                                        "<p>Notebooks, pens and everything for your desk.</p>",
                                        '<a href="/about">About us</a>',
                                        "<!-- TODO before launch: remove the debug header! -->"
                                    ].join("\n"))
                                },
                                "/about": { body: page("About", "<h1>About us</h1>\n<p>A small shop with a very busy developer.</p>") },
                                "/robots.txt": { body: "User-agent: *\nDisallow:\n" }
                            }
                        },
                        22: { service: "ssh", version: "OpenSSH 8.9p1", banner: "SSH-2.0-OpenSSH_8.9p1" }
                    }
                }]
            },
            files: {
                [`/home/${user}/task.txt`]: "Target: http://shop.test\nNo browser on this machine: use curl.\n"
            },
            facts: { ip, header }
        };
    },

    objectives: {
        "visit-site": (event, machine) => event.type === "http" && event.host === machine.facts.ip,
        "read-headers": (event, machine) => event.type === "http" && event.host === machine.facts.ip && event.path === "/" && event.headers
    },

    solve: () => ["curl http://shop.test", "curl -I http://shop.test"]
};
