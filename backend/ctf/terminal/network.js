// Network tools for terminal challenges: ping, nmap, nc, curl, wget, ftp,
// traceroute, ip / ifconfig, host / nslookup / dig. Like everything in the
// terminal, nothing touches a real network: every answer comes from the
// machine definition's `network`:
//
//   network: {
//     ip: "10.0.2.15", gateway: "10.0.2.2",          // this machine (defaults shown)
//     hosts: [{
//       ip: "192.0.2.10", names: ["door.test"],
//       ports: {
//         22:   { service: "ssh",  version: "OpenSSH 8.9p1", banner: "SSH-2.0-OpenSSH_8.9p1" },
//         80:   { service: "http", version: "nginx 1.24.0",
//                 http: { "/": { status: 200, headers: { "X-Thing": "..." }, body: "<html>..." } } },
//         21:   { service: "ftp",  version: "vsftpd 2.3.4",
//                 ftp: { anonymous: true, users: { bob: "pw" }, files: { "/pub/a.txt": "..." },
//                        backdoor: true } },   // backdoor: a USER ending in :) opens 6200 (CVE-2011-2523)
//         80:   { service: "http", version: "Apache/2.4.49 (Unix)", http: { "/": {...} },
//                 traversal: { alias: "/cgi-bin/", files: { "/etc/passwd": "...", "/root/flag.txt": flag } } },
//         4444: { service: "unknown", banner: "text sent on connect" },
//         6200: { service: "shell", open: (session) => <true once triggered>,
//                 shell: { hostname: "ftp", files: { "/root/flag.txt": flag } } }  // nc drops into a root shell
//       },
//       route: [{ name: "isp.test", ip: "198.51.100.1" }, { timeout: true }]   // hops before the host
//     }]
//   }
//
// A port can open only after a trigger: give it open: (session) => boolean.
//
// Events for objectives: scan { host, open }, connect { host, port },
// http { host, port, path, headers }, ftp-login { host, user, anonymous },
// ftp-backdoor { host }, shell { host, port }, traversal { host, port, path },
// download { host, remote, local }, trace { host }, ping { host }.

const { normalize, dirname, basename, join, can, lookup } = require("./vfs");
const { lines, ok, fail } = require("./commands");

// Ports nmap scans when no -p is given (real nmap: the 1000 most common)
const COMMON_EXTRA = [1433, 1521, 2049, 3306, 3389, 5432, 5900, 6379, 8000, 8008, 8080, 8443, 8888, 9000, 9200, 27017];
const isCommonPort = (port) => port <= 1024 || COMMON_EXTRA.includes(port);
const DEFAULT_SCAN_COUNT = 1024 + COMMON_EXTRA.length;

const MAX_DOWNLOADS = 20;
const MAX_DOWNLOAD_SIZE = 64 * 1024;

const SERVICE_NAMES = { 21: "ftp", 22: "ssh", 23: "telnet", 25: "smtp", 53: "domain", 80: "http", 110: "pop3", 143: "imap", 443: "https", 3306: "mysql", 5432: "postgresql", 6379: "redis", 8080: "http-proxy" };

// ---------- the network ----------

const createNetwork = (def = {}) => {
    const hosts = (def.hosts || []).map((h) => ({
        ip: h.ip,
        names: h.names || [],
        up: h.up !== false,
        ports: Object.fromEntries(Object.entries(h.ports || {}).map(([p, spec]) => [Number(p), spec])),
        route: h.route || []
    }));
    return {
        ip: def.ip || "10.0.2.15",
        gateway: def.gateway || "10.0.2.2",
        hosts
    };
};

// "door.test" / "192.0.2.10" -> { host, name, ip } or null
const resolve = (network, target) => {
    const t = String(target || "").toLowerCase().replace(/\.$/, "");
    if (!t) return null;
    if (t === "localhost" || t === "127.0.0.1") return { host: null, name: "localhost", ip: "127.0.0.1", local: true };
    const host = network.hosts.find((h) => h.ip === t || h.names.includes(t));
    if (host) return { host, name: host.names.includes(t) ? t : host.names[0] || null, ip: host.ip };
    // An IP nobody answers on: it exists, but it's down
    if (/^\d{1,3}(\.\d{1,3}){3}$/.test(t)) return { host: null, name: null, ip: t };
    return null;
};

const label = (r) => (r.name ? `${r.name} (${r.ip})` : r.ip);
const ms = (base) => (base + Math.random() * 0.4).toFixed(3);
const netOf = (session) => session.machine.network;

// A port can open only after something happens (e.g. the vsftpd backdoor on
// 6200). Its spec then has open: (session) => boolean; otherwise it's open.
const portIsOpen = (spec, session) =>
    Boolean(spec) && (typeof spec.open === "function" ? Boolean(spec.open(session)) : spec.open !== false);

const openPorts = (host, session) =>
    Object.keys(host.ports).map(Number).filter((p) => portIsOpen(host.ports[p], session));

// ---------- downloads (ftp get, wget, curl -o) ----------

// Saves a downloaded file in the learner's machine (kept in their state,
// cleared by Reset). -> { abs } or { error }
const saveDownload = (session, user, target, content) => {
    const abs = session.resolve(target);
    const dir = dirname(abs);
    const found = lookup(session, dir, user);
    if (found.error || found.node.type !== "dir") return { error: `${target}: No such file or directory` };
    if (!can(session, dir, found.node, 2, user)) return { error: `${target}: Permission denied` };
    const existing = session.vfs.get(abs);
    if (existing && existing.type === "dir") return { error: `${target}: Is a directory` };
    const files = { ...(session.term.files || {}) };
    if (!files[abs] && Object.keys(files).length >= MAX_DOWNLOADS) return { error: `${target}: No space left on device` };
    const text = String(content).slice(0, MAX_DOWNLOAD_SIZE);
    files[abs] = { owner: user, content: text };
    session.term.files = files;
    session.vfs.addFile(abs, { owner: user, content: text });
    return { abs };
};

// ---------- ip, ifconfig, host ----------

const ip = (args, ctx) => {
    const net = netOf(ctx.session);
    const sub = args[0] || "";
    if (/^r(o(u(te?)?)?)?$/.test(sub)) {
        return ok(`default via ${net.gateway} dev eth0 proto dhcp metric 100\n${net.ip.replace(/\.\d+$/, ".0")}/24 dev eth0 proto kernel scope link src ${net.ip}\n`);
    }
    if (sub === "" || /^a(d(d(r(e(ss?)?)?)?)?)?$/.test(sub)) {
        return ok([
            "1: lo: <LOOPBACK,UP,LOWER_UP> mtu 65536 qdisc noqueue state UNKNOWN group default qlen 1000",
            "    link/loopback 00:00:00:00:00:00 brd 00:00:00:00:00:00",
            "    inet 127.0.0.1/8 scope host lo",
            "2: eth0: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500 qdisc fq_codel state UP group default qlen 1000",
            "    link/ether 52:54:00:12:34:56 brd ff:ff:ff:ff:ff:ff",
            `    inet ${net.ip}/24 brd ${net.ip.replace(/\.\d+$/, ".255")} scope global dynamic eth0`,
            ""
        ].join("\n"));
    }
    return fail(`Object "${sub}" is unknown, try "ip help".`);
};

const ifconfig = (args, ctx) => {
    const net = netOf(ctx.session);
    return ok([
        "eth0: flags=4163<UP,BROADCAST,RUNNING,MULTICAST>  mtu 1500",
        `        inet ${net.ip}  netmask 255.255.255.0  broadcast ${net.ip.replace(/\.\d+$/, ".255")}`,
        "        ether 52:54:00:12:34:56  txqueuelen 1000  (Ethernet)",
        "",
        "lo: flags=73<UP,LOOPBACK,RUNNING>  mtu 65536",
        "        inet 127.0.0.1  netmask 255.0.0.0",
        "        loop  txqueuelen 1000  (Local Loopback)",
        ""
    ].join("\n"));
};

const host = (cmd) => (args, ctx) => {
    const name = args.filter((a) => !a.startsWith("-") && !a.startsWith("+") && !/^(A|ANY|MX|TXT)$/i.test(a))[0];
    if (!name) return fail(`Usage: ${cmd} NAME`);
    const r = resolve(netOf(ctx.session), name);
    const found = r && r.host && r.name === name.toLowerCase();
    if (cmd === "host") {
        return found ? ok(`${name} has address ${r.ip}\n`) : fail(`Host ${name} not found: 3(NXDOMAIN)`);
    }
    if (cmd === "nslookup") {
        return found
            ? ok(`Server:\t\t127.0.0.53\nAddress:\t127.0.0.53#53\n\nNon-authoritative answer:\nName:\t${name}\nAddress: ${r.ip}\n`)
            : fail(`Server:\t\t127.0.0.53\nAddress:\t127.0.0.53#53\n\n** server can't find ${name}: NXDOMAIN`);
    }
    // dig
    return ok([
        `; <<>> DiG 9.18.18 <<>> ${name}`,
        `;; ->>HEADER<<- opcode: QUERY, status: ${found ? "NOERROR" : "NXDOMAIN"}`,
        "",
        ";; QUESTION SECTION:",
        `;${name}.\t\t\tIN\tA`,
        ...(found ? ["", ";; ANSWER SECTION:", `${name}.\t\t300\tIN\tA\t${r.ip}`] : []),
        "",
        ";; SERVER: 127.0.0.53#53(127.0.0.53) (UDP)",
        ""
    ].join("\n"));
};

// ---------- ping, traceroute ----------

const ping = (args, ctx) => {
    let count = 4;
    let counted = false;
    let target = null;
    for (let i = 0; i < args.length; i += 1) {
        if (args[i] === "-c") {
            count = Number(args[++i]);
            counted = true;
        } else if (/^-c\d+$/.test(args[i])) {
            count = Number(args[i].slice(2));
            counted = true;
        }
        else if (!args[i].startsWith("-")) target = args[i];
    }
    if (!target) return fail("ping: usage error: Destination address required");
    if (!Number.isInteger(count) || count < 1) return fail("ping: invalid argument: count");
    count = Math.min(count, 10);
    const r = resolve(netOf(ctx.session), target);
    if (!r) return fail(`ping: ${target}: Name or service not known`, 2);
    ctx.session.event({ type: "ping", host: r.ip, user: ctx.user });
    const head = `PING ${r.name || r.ip} (${r.ip}) 56(84) bytes of data.`;
    const up = r.local || (r.host && r.host.up);
    if (!up) {
        return { out: lines([head, "", `--- ${r.name || r.ip} ping statistics ---`, `${count} packets transmitted, 0 received, 100% packet loss, time ${count * 1000 - 1000}ms`]), err: "", code: 1 };
    }
    const hops = r.local ? 0 : r.host.route.length + 1;
    const rows = Array.from({ length: count }, (_, i) =>
        `64 bytes from ${label(r)}: icmp_seq=${i + 1} ttl=${64 - hops} time=${ms(1 + hops * 3)} ms`);
    return ok(lines([
        head, ...rows, "", `--- ${r.name || r.ip} ping statistics ---`,
        `${count} packets transmitted, ${count} received, 0% packet loss, time ${count * 1000 - 1000}ms`,
        ...(counted ? [] : ["(this ping stops after 4 packets; real Linux ping keeps going until Ctrl+C, or use -c 4)"])
    ]));
};

const traceroute = (args, ctx) => {
    const numeric = args.includes("-n");
    const target = args.filter((a) => !a.startsWith("-"))[0];
    if (!target) return fail("Usage: traceroute [-n] HOST");
    const net = netOf(ctx.session);
    const r = resolve(net, target);
    if (!r) return fail(`${target}: Name or service not known\nCannot handle "host" cmdline arg \`${target}' on position 1 (argc 1)`, 2);
    ctx.session.event({ type: "trace", host: r.ip, user: ctx.user });
    const hops = [{ name: "_gateway", ip: net.gateway }, ...(r.host ? r.host.route : [])];
    const out = [`traceroute to ${r.name || r.ip} (${r.ip}), 30 hops max, 60 byte packets`];
    hops.forEach((hop, i) => {
        const n = String(i + 1).padStart(2);
        if (hop.timeout) out.push(`${n}  * * *`);
        else out.push(`${n}  ${numeric || !hop.name ? hop.ip : `${hop.name} (${hop.ip})`}  ${ms(i * 4 + 1)} ms  ${ms(i * 4 + 1)} ms  ${ms(i * 4 + 1)} ms`);
    });
    if (r.host && r.host.up) {
        const i = hops.length + 1;
        out.push(`${String(i).padStart(2)}  ${numeric || !r.name ? r.ip : `${r.name} (${r.ip})`}  ${ms(i * 4)} ms  ${ms(i * 4)} ms  ${ms(i * 4)} ms`);
    } else {
        for (let i = hops.length + 1; i <= hops.length + 3; i += 1) out.push(`${String(i).padStart(2)}  * * *`);
    }
    return ok(lines(out));
};

// ---------- nmap ----------

// "-p 22,80,1000-2000" / "-p-" -> predicate, count
const parsePorts = (spec) => {
    if (spec === "-" || spec === "1-65535" || spec === "0-65535") return { has: () => true, count: 65535 };
    const ranges = [];
    for (const part of spec.split(",")) {
        const m = /^(\d+)(?:-(\d+))?$/.exec(part.trim());
        if (!m) return null;
        const lo = Number(m[1]);
        const hi = m[2] === undefined ? lo : Number(m[2]);
        if (lo < 1 || hi > 65535 || lo > hi) return null;
        ranges.push([lo, hi]);
    }
    return { has: (p) => ranges.some(([lo, hi]) => p >= lo && p <= hi), count: ranges.reduce((n, [lo, hi]) => n + hi - lo + 1, 0) };
};

const nmap = (args, ctx) => {
    let ports = { has: isCommonPort, count: DEFAULT_SCAN_COUNT };
    let versions = false;
    const targets = [];
    for (let i = 0; i < args.length; i += 1) {
        const a = args[i];
        if (a === "-p-") ports = parsePorts("-");
        else if (a === "-p") {
            ports = parsePorts(args[++i] || "");
            if (!ports) return fail(`Error #487: Your port specifications are illegal.  Example of proper form: "-100,200-1024,T:3000-4000,U:60000-"`);
        } else if (/^-p\d/.test(a)) {
            ports = parsePorts(a.slice(2));
            if (!ports) return fail("Error #487: Your port specifications are illegal.");
        } else if (a === "-sV" || a === "-A") versions = true;
        else if (a.startsWith("-")) continue; // -Pn, -T4, -v, -sS, -sC...: accepted, no effect here
        else targets.push(a);
    }
    if (targets.length === 0) return fail("Usage: nmap [options] HOST\n  e.g. nmap door.test, nmap -p- door.test, nmap -sV -p 1-1000 192.0.2.10");

    const net = netOf(ctx.session);
    const stamp = new Date().toISOString().slice(0, 16).replace("T", " ");
    const out = [`Starting Nmap 7.94 ( https://nmap.org ) at ${stamp} UTC`];
    let up = 0;
    let total = 0;

    const report = (r) => {
        total += 1;
        if (!r.host || !r.host.up) return;
        up += 1;
        const open = openPorts(r.host, ctx.session).filter((p) => ports.has(p)).sort((a, b) => a - b);
        ctx.session.event({ type: "scan", host: r.ip, open, user: ctx.user });
        out.push(`Nmap scan report for ${label(r)}`, `Host is up (0.00${Math.floor(Math.random() * 9) + 1}s latency).`);
        if (ports.count - open.length > 0) out.push(`Not shown: ${ports.count - open.length} closed tcp ports (conn-refused)`);
        if (open.length === 0) {
            out.push("All scanned ports are closed.", "");
            return;
        }
        const svc = (p) => r.host.ports[p].service || SERVICE_NAMES[p] || "unknown";
        out.push(versions ? "PORT      STATE SERVICE  VERSION" : "PORT      STATE SERVICE");
        for (const p of open) {
            const row = `${`${p}/tcp`.padEnd(9)} open  ${svc(p).padEnd(8)}`;
            out.push(versions && r.host.ports[p].version ? `${row} ${r.host.ports[p].version}` : row.trimEnd());
        }
        out.push("");
    };

    for (const target of targets) {
        const cidr = /^(\d{1,3}\.\d{1,3}\.\d{1,3})\.\d{1,3}\/24$/.exec(target);
        if (cidr) {
            const inRange = net.hosts.filter((h) => h.ip.startsWith(`${cidr[1]}.`) && h.up);
            inRange.forEach((h) => report({ host: h, name: h.names[0] || null, ip: h.ip }));
            total += 256 - inRange.length;
            continue;
        }
        const r = resolve(net, target);
        if (!r) {
            out.push(`Failed to resolve "${target}".`);
            continue;
        }
        if (r.local) {
            total += 1;
            up += 1;
            out.push(`Nmap scan report for localhost (127.0.0.1)`, "Host is up.", "All scanned ports on localhost are closed.", "");
            continue;
        }
        report(r);
        if (!r.host || !r.host.up) out.push("Note: Host seems down. If it is really up, but blocking our ping probes, try -Pn");
    }
    out.push(`Nmap done: ${total} IP address${total === 1 ? "" : "es"} (${up} host${up === 1 ? "" : "s"} up) scanned in ${(0.3 + ports.count / 40000).toFixed(2)} seconds`);
    return ok(lines(out));
};

// ---------- nc ----------

const nc = (args, ctx) => {
    const zero = args.some((a) => /^-[a-z]*z/.test(a));
    const rest = args.filter((a) => !a.startsWith("-"));
    if (rest.length < 2) return fail("usage: nc [-v] HOST PORT\n  e.g. nc door.test 22");
    const [target, portText] = rest;
    const port = Number(portText);
    if (!Number.isInteger(port) || port < 1 || port > 65535) return fail(`nc: port number invalid: ${portText}`);
    const r = resolve(netOf(ctx.session), target);
    if (!r) return fail(`nc: getaddrinfo for host "${target}" port ${port}: Name or service not known`);
    const spec = r.host && r.host.up ? r.host.ports[port] : null;
    const service = portIsOpen(spec, ctx.session) ? spec : null;
    if (!service) return fail(`nc: connect to ${r.name || r.ip} port ${port} (tcp) failed: Connection refused`);
    ctx.session.event({ type: "connect", host: r.ip, port, user: ctx.user });
    const verbose = args.some((a) => /^-[a-z]*v/.test(a));
    const hello = verbose || zero ? `Connection to ${r.name || r.ip} (${r.ip}) ${port} port [tcp/${service.service || SERVICE_NAMES[port] || "*"}] succeeded!\n` : "";
    if (zero) return ok("", hello);
    // A shell service (e.g. the vsftpd backdoor on 6200): drop into it
    if (service.shell) {
        ctx.session.term.mode = { kind: "rootshell", host: r.ip, port, cwd: "/root" };
        ctx.session.event({ type: "shell", host: r.ip, port, user: ctx.user });
        return ok("", hello);
    }
    const banner = typeof service.banner === "function" ? service.banner(ctx) : service.banner;
    if (banner) return ok(`${String(banner).replace(/\n?$/, "\n")}`, hello);
    if (service.http) return ok("", `${hello}(connected: this is a web server, waiting for an HTTP request. Try: curl http://${r.name || r.ip}${port === 80 ? "" : `:${port}`}/)\n`);
    if (service.ftp) return ok(`220 (${service.version || "FTP server"})\n`, `${hello}(connected to an FTP server. To log in, use: ftp ${r.name || r.ip})\n`);
    return ok("", `${hello}(connected, but the service sent nothing. Connection closed.)\n`);
};

// ---------- curl, wget ----------

const REASONS = { 200: "OK", 301: "Moved Permanently", 302: "Found", 401: "Unauthorized", 403: "Forbidden", 404: "Not Found", 500: "Internal Server Error" };

// Collapses . and .. segments to an absolute path (like a web server does)
const resolveDots = (p) => {
    const stack = [];
    for (const seg of p.split("/")) {
        if (seg === "" || seg === ".") continue;
        if (seg === "..") stack.pop();
        else stack.push(seg);
    }
    return `/${stack.join("/")}`;
};

// Apache 2.4.49 path traversal (CVE-2021-41773): a request through an aliased
// directory (e.g. /cgi-bin/) with percent-encoded dots (.%2e) escapes the web
// root and reads any file. Needs curl --path-as-is, or curl collapses the dots
// before sending. -> { name, content } or null.
const traverse = (rawPath, vuln) => {
    const alias = vuln.alias || "/cgi-bin/";
    if (!rawPath.startsWith(alias)) return null;          // Apache 403s elsewhere
    if (!/%2e/i.test(rawPath)) return null;               // needs the encoded dots
    const decoded = rawPath.replace(/%2e/gi, ".").replace(/%2f/gi, "/");
    const resolved = resolveDots(decoded);
    return vuln.files && vuln.files[resolved] !== undefined ? { name: resolved, content: String(vuln.files[resolved]) } : null;
};

// GET http://host[:port]/path on the fake network -> { r, port, path, res } or { error, code }
const httpGet = (ctx, url, opts = {}) => {
    const m = /^(?:(https?):\/\/)?([^/:?#]+)(?::(\d+))?(\/[^#]*)?$/i.exec(url);
    if (!m) return { error: `URL rejected: Malformed input to a URL function`, code: 3 };
    const scheme = (m[1] || "http").toLowerCase();
    const port = Number(m[3] || (scheme === "https" ? 443 : 80));
    const path = m[4] || "/";
    const r = resolve(netOf(ctx.session), m[2]);
    if (!r) return { error: `Could not resolve host: ${m[2]}`, code: 6 };
    const service = r.host && r.host.up && portIsOpen(r.host.ports[port], ctx.session) ? r.host.ports[port] : null;
    if (!service || !service.http) return { error: `Failed to connect to ${m[2]} port ${port} after 2 ms: Couldn't connect to server`, code: 7 };
    // Path traversal: only when curl keeps the path as-is (otherwise it collapses the dots)
    if (service.traversal && opts.pathAsIs) {
        const hit = traverse(path.split("?")[0], service.traversal);
        if (hit) {
            const body = hit.content.replace(/\n?$/, "\n");
            const headers = {
                Server: serverHeader(service.version, "Apache"),
                Date: new Date().toUTCString(),
                "Content-Type": "text/plain",
                "Content-Length": String(Buffer.byteLength(body, "utf8")),
                Connection: "keep-alive"
            };
            ctx.session.event({ type: "traversal", host: r.ip, port, path: hit.name, user: ctx.user });
            return { r, port, path, host: m[2], res: { status: 200, headers, body } };
        }
    }
    const pagePath = path.split("?")[0];
    let page = service.http[pagePath];
    if (typeof page === "function") page = page(ctx);
    const res = page
        ? { status: 200, headers: {}, body: "", ...page }
        : { status: 404, headers: {}, body: "<html><head><title>404 Not Found</title></head><body><h1>Not Found</h1></body></html>\n" };
    const body = String(res.body);
    const headers = {
        Server: serverHeader(service.version, "nginx"),
        Date: new Date().toUTCString(),
        "Content-Type": res.type || (body.trim().startsWith("<") ? "text/html; charset=UTF-8" : "text/plain; charset=UTF-8"),
        "Content-Length": String(Buffer.byteLength(body, "utf8")),
        Connection: "keep-alive",
        ...res.headers
    };
    return { r, port, path, host: m[2], res: { ...res, body, headers } };
};

// "nginx 1.24.0" -> "nginx/1.24.0"; a version that already has a slash
// ("Apache/2.4.49 (Unix)") is left as-is.
const serverHeader = (version, fallback) =>
    version ? (version.includes("/") ? version : version.replace(" ", "/")) : fallback;

const headerLines = (res) => [`HTTP/1.1 ${res.status} ${REASONS[res.status] || ""}`.trimEnd(), ...Object.entries(res.headers).map(([k, v]) => `${k}: ${v}`)];

const curl = (args, ctx) => {
    let head = false;
    let include = false;
    let verbose = false;
    let output = null;
    let remoteName = false;
    let pathAsIs = false;
    let url = null;
    for (let i = 0; i < args.length; i += 1) {
        const a = args[i];
        if (a === "-I" || a === "--head") head = true;
        else if (a === "-i" || a === "--include") include = true;
        else if (a === "-v" || a === "--verbose") verbose = true;
        else if (a === "--path-as-is") pathAsIs = true;
        else if (a === "-o" || a === "--output") output = args[++i];
        else if (a === "-O" || a === "--remote-name") remoteName = true;
        else if (["-X", "-H", "-d", "-A", "-u", "--data", "--header", "--request", "--user-agent"].includes(a)) i += 1;
        else if (/^-[sSLkfs]+$/.test(a) || a === "--silent") continue;
        else if (a.startsWith("-")) {
            const letters = a.slice(1).split("");
            if (letters.every((l) => "sSLkfIiv".includes(l))) {
                head = head || letters.includes("I");
                include = include || letters.includes("i");
                verbose = verbose || letters.includes("v");
            } else return fail(`curl: option ${a}: is unknown\ncurl: try 'curl --help' for more information`, 2);
        } else url = a;
    }
    if (!url) return fail("curl: no URL specified!\ncurl: try 'curl --help' for more information\n  e.g. curl http://shop.test   or   curl -I http://shop.test", 2);

    const got = httpGet(ctx, url, { pathAsIs });
    if (got.error) return fail(`curl: (${got.code}) ${got.error}`, got.code);
    const { res } = got;
    const showHeaders = head || include || verbose;
    ctx.session.event({ type: "http", host: got.r.ip, port: got.port, path: got.path, headers: showHeaders, user: ctx.user });

    let err = "";
    if (verbose) {
        err = lines([
            `*   Trying ${got.r.ip}:${got.port}...`,
            `* Connected to ${got.host} (${got.r.ip}) port ${got.port}`,
            `> ${head ? "HEAD" : "GET"} ${got.path} HTTP/1.1`,
            `> Host: ${got.host}`,
            "> User-Agent: curl/8.5.0",
            "> Accept: */*",
            ">",
            ...headerLines(res).map((l) => `< ${l}`),
            "<"
        ]);
    }
    const headText = lines(headerLines(res)) + "\n";
    if (head) return ok(verbose ? "" : headText, err);
    if (output || remoteName) {
        const name = output || basename(got.path) || "index.html";
        const saved = saveDownload(ctx.session, ctx.user, name, res.body);
        if (saved.error) return fail(`curl: (23) Failure writing output to destination: ${saved.error}`, 23);
        ctx.session.event({ type: "download", host: got.r.ip, remote: got.path, local: saved.abs, user: ctx.user });
        return ok("", `${err}  % Total    % Received   Time\n100  ${res.headers["Content-Length"].padStart(5)}  100  ${res.headers["Content-Length"].padStart(5)}   0:00:01\n`);
    }
    return ok((include && !verbose ? headText : "") + res.body, err);
};

const wget = (args, ctx) => {
    let serverResponse = false;
    let output = null;
    let url = null;
    for (let i = 0; i < args.length; i += 1) {
        const a = args[i];
        if (a === "-S" || a === "--server-response") serverResponse = true;
        else if (a === "-O") output = args[++i];
        else if (a === "-q") continue;
        else if (!a.startsWith("-")) url = a;
    }
    if (!url) return fail("wget: missing URL\nUsage: wget [OPTION]... [URL]...", 1);
    const got = httpGet(ctx, url);
    if (got.error) return fail(`wget: ${got.error.replace(/^Could not resolve host: (.*)$/, "unable to resolve host address '$1'")}`, 4);
    const { res } = got;
    ctx.session.event({ type: "http", host: got.r.ip, port: got.port, path: got.path, headers: serverResponse, user: ctx.user });
    const err = [
        `--${new Date().toISOString().slice(0, 19).replace("T", " ")}--  ${url}`,
        `Resolving ${got.host} (${got.host})... ${got.r.ip}`,
        `Connecting to ${got.host} (${got.host})|${got.r.ip}|:${got.port}... connected.`,
        "HTTP request sent, awaiting response... " + (serverResponse ? "" : `${res.status} ${REASONS[res.status] || ""}`),
        ...(serverResponse ? headerLines(res).map((l) => `  ${l}`) : [])
    ];
    if (res.status >= 400) return { out: "", err: lines([...err, `${new Date().toISOString().slice(0, 19).replace("T", " ")} ERROR ${res.status}: ${REASONS[res.status] || "Error"}.`]), code: 8 };
    if (output === "-") return { out: res.body, err: lines(err), code: 0 };
    const name = output || basename(got.path.split("?")[0]) || "index.html";
    const saved = saveDownload(ctx.session, ctx.user, name === "/" ? "index.html" : name, res.body);
    if (saved.error) return fail(lines([...err, `${name}: ${saved.error}`]).trimEnd());
    ctx.session.event({ type: "download", host: got.r.ip, remote: got.path, local: saved.abs, user: ctx.user });
    return ok("", lines([...err, `Length: ${res.headers["Content-Length"]} [${res.headers["Content-Type"].split(";")[0]}]`, `Saving to: '${basename(saved.abs)}'`, "", `'${basename(saved.abs)}' saved [${res.headers["Content-Length"]}]`]));
};

// ---------- ftp (an interactive mode with its own prompt) ----------

const ftpService = (session, mode) => {
    const r = resolve(netOf(session), mode.host);
    return r && r.host ? r.host.ports[21].ftp : null;
};

// Folders and files of the FTP server, from its file list
const ftpTree = (ftp) => {
    const files = Object.fromEntries(Object.entries(ftp.files || {}).map(([p, c]) => [normalize(p), c]));
    const dirs = new Set(["/"]);
    for (const p of Object.keys(files)) {
        let d = dirname(p);
        while (d !== "/") {
            dirs.add(d);
            d = dirname(d);
        }
    }
    for (const d of ftp.dirs || []) dirs.add(normalize(d));
    const list = (dir) => {
        const names = new Set();
        for (const p of [...Object.keys(files), ...dirs]) {
            if (p !== dir && dirname(p) === dir) names.add(basename(p));
        }
        return [...names].sort();
    };
    return { files, dirs, list };
};

const ftp = (args, ctx) => {
    const target = args.filter((a) => !a.startsWith("-"))[0];
    if (!target) return fail("usage: ftp HOST\n  e.g. ftp files.test");
    const r = resolve(netOf(ctx.session), target);
    if (!r) return fail(`ftp: ${target}: Name or service not known`);
    const service = r.host && r.host.up ? r.host.ports[21] : null;
    if (!service || !service.ftp) return fail(`ftp: connect: Connection refused`);
    ctx.session.term.mode = { kind: "ftp", host: r.ip, name: r.name || r.ip, stage: "user", user: null, cwd: "/", loggedIn: false };
    ctx.session.event({ type: "connect", host: r.ip, port: 21, user: ctx.user });
    return ok(`Connected to ${r.name || r.ip}.\n220 (${service.version || "FTP server ready"})\n`);
};

const ftpPrompt = (session, mode) =>
    mode.stage === "user" ? `Name (${mode.name}:${session.user}): ` : "ftp> ";

const ftpInput = (session, line) => {
    const mode = session.term.mode;
    const service = ftpService(session, mode);
    if (!service) {
        session.term.mode = null;
        return "421 Service not available, remote server has closed connection.\n";
    }
    const tree = ftpTree(service);
    const input = line.trim();

    if (mode.stage === "user") {
        mode.user = input || session.user;
        mode.stage = "pass";
        // vsftpd 2.3.4 backdoor (CVE-2011-2523): a username ending in :) opens
        // a root shell on port 6200. The server only triggers it when the
        // challenge marked this FTP service `backdoor: true`.
        if (input.includes(":)") && service.backdoor) {
            session.term.backdoors = { ...(session.term.backdoors || {}), [mode.host]: true };
            session.event({ type: "ftp-backdoor", host: mode.host });
        }
        return `331 Please specify the password.\n`;
    }
    if (mode.stage === "pass") {
        mode.stage = "cmd";
        const anonymous = ["anonymous", "ftp"].includes(mode.user.toLowerCase());
        const okLogin = anonymous ? Boolean(service.anonymous) : (service.users || {})[mode.user] === input && input !== "";
        if (!okLogin) return "530 Login incorrect.\nLogin failed.\n";
        mode.loggedIn = true;
        mode.cwd = "/";
        session.event({ type: "ftp-login", host: mode.host, user: mode.user, anonymous });
        return `230 Login successful.\nRemote system type is UNIX.\nUsing binary mode to transfer files.\n`;
    }

    const [cmd = "", ...rest] = input.split(/\s+/);
    const name = cmd.toLowerCase();
    const need = () => (mode.loggedIn ? null : "530 Please login with USER and PASS.\n");
    const resolvePath = (p) => normalize(!p ? mode.cwd : p.startsWith("/") ? p : `${mode.cwd}/${p}`);

    switch (name) {
        case "":
            return "";
        case "bye": case "quit": case "exit": case "close": case "disconnect":
            session.term.mode = null;
            return "221 Goodbye.\n";
        case "user":
            if (!rest[0]) return "usage: user username [password]\n";
            mode.user = rest[0];
            mode.stage = "pass";
            mode.loggedIn = false;
            return "331 Please specify the password.\n";
        case "help": case "?":
            return lines(["Commands you can use here:", "  ls [folder]      list files (dir works too)", "  cd FOLDER        change folder on the server", "  pwd              show the server folder you're in", "  get FILE         download a file to your current folder", "  get FILE -       print a file instead of downloading it", "  user NAME        log in again as another user", "  bye              leave ftp"]);
        case "ascii": case "binary": case "passive": case "status": case "hash":
            return name === "binary" ? "200 Switching to Binary mode.\n" : name === "ascii" ? "200 Switching to ASCII mode.\n" : "";
        case "pwd":
            return need() || `257 "${mode.cwd}" is the current directory\n`;
        case "cd": case "cwd": {
            if (need()) return need();
            const target = resolvePath(rest[0] || "/");
            if (!tree.dirs.has(target)) return "550 Failed to change directory.\n";
            mode.cwd = target;
            return "250 Directory successfully changed.\n";
        }
        case "cdup":
            if (need()) return need();
            mode.cwd = dirname(mode.cwd);
            return "250 Directory successfully changed.\n";
        case "ls": case "dir": {
            if (need()) return need();
            const flags = rest.filter((a) => a.startsWith("-"));
            const target = resolvePath(rest.find((a) => !a.startsWith("-")));
            if (!tree.dirs.has(target)) return "200 PORT command successful.\n150 Here comes the directory listing.\n226 Transfer done (but failed to open directory).\n";
            const all = flags.some((f) => f.includes("a"));
            const rows = tree.list(target).filter((n) => all || !n.startsWith(".")).map((n) => {
                const p = join(target, n);
                const isDir = tree.dirs.has(p);
                const size = isDir ? 4096 : Buffer.byteLength(String(tree.files[p]), "utf8");
                return `${isDir ? "drwxr-xr-x" : "-rw-r--r--"}    ${isDir ? 2 : 1} 0        0        ${String(size).padStart(8)} Nov 20 09:14 ${n}`;
            });
            return lines(["200 PORT command successful. Consider using PASV.", "150 Here comes the directory listing.", ...rows, "226 Directory send OK."]);
        }
        case "get": case "recv": case "mget": {
            if (need()) return need();
            if (!rest[0]) return "usage: get remote-file [local-file]\n";
            const remote = resolvePath(rest[0]);
            if (!(remote in tree.files)) return "550 Failed to open file.\n";
            const content = String(tree.files[remote]);
            const size = Buffer.byteLength(content, "utf8");
            if (rest[1] === "-") {
                session.event({ type: "download", host: mode.host, remote, local: "-" });
                return `remote: ${rest[0]}\n150 Opening BINARY mode data connection for ${basename(remote)} (${size} bytes).\n${content.replace(/\n?$/, "\n")}226 Transfer complete.\n`;
            }
            const local = rest[1] || basename(remote);
            const saved = saveDownload(session, session.user, local, content);
            if (saved.error) return `local: ${local}: ${saved.error}\n`;
            session.event({ type: "download", host: mode.host, remote, local: saved.abs });
            return `local: ${local} remote: ${rest[0]}\n200 PORT command successful. Consider using PASV.\n150 Opening BINARY mode data connection for ${basename(remote)} (${size} bytes).\n226 Transfer complete.\n${size} bytes received in 00:00 (${(size / 10).toFixed(2)} KiB/s)\n`;
        }
        case "put": case "send": case "mput": case "delete": case "mkdir": case "rmdir": case "rename":
            return need() || "550 Permission denied.\n";
        case "cat": case "type":
            return "?Invalid command. (ftp has no cat: download the file with get FILE, or print it with get FILE -)\n";
        default:
            return "?Invalid command. (type help for the ftp commands)\n";
    }
};

// ---------- a captured root shell (the vsftpd backdoor on 6200) ----------

const shellOf = (session, mode) => {
    const r = resolve(netOf(session), mode.host);
    const spec = r && r.host ? r.host.ports[mode.port] : null;
    return spec ? spec.shell : null;
};

// Files + the folders they imply, for ls inside the shell
const shellTree = (shell) => {
    const files = Object.fromEntries(Object.entries(shell.files || {}).map(([p, c]) => [normalize(p), String(c)]));
    const dirs = new Set(["/"]);
    for (const p of Object.keys(files)) {
        let d = dirname(p);
        while (d !== "/") { dirs.add(d); d = dirname(d); }
    }
    const list = (dir) => {
        const names = new Set();
        for (const p of [...Object.keys(files), ...dirs]) {
            if (p !== dir && dirname(p) === dir) names.add(basename(p) + (dirs.has(p) ? "/" : ""));
        }
        return [...names].sort();
    };
    return { files, dirs, list };
};

// No prompt: the vsftpd backdoor is a raw shell. The learner types commands
// and gets output, running as root on the target.
const rootShellInput = (session, line) => {
    const mode = session.term.mode;
    const shell = shellOf(session, mode);
    if (!shell) { session.term.mode = null; return ""; }
    const tree = shellTree(shell);
    const host = shell.hostname || "target";
    const [cmd = "", ...rest] = line.trim().split(/\s+/);
    const abs = (p) => normalize(!p ? mode.cwd : p.startsWith("/") ? p : `${mode.cwd}/${p}`);
    switch (cmd) {
        case "": return "";
        case "exit": case "quit": session.term.mode = null; return "";
        case "id": return "uid=0(root) gid=0(root) groups=0(root)\n";
        case "whoami": return "root\n";
        case "hostname": return `${host}\n`;
        case "uname": return rest.includes("-a") ? `Linux ${host} 2.6.32 #1 SMP x86_64 GNU/Linux\n` : "Linux\n";
        case "pwd": return `${mode.cwd}\n`;
        case "cd": {
            const target = abs(rest[0] || "/");
            if (!tree.dirs.has(target)) return `bash: cd: ${rest[0]}: No such file or directory\n`;
            mode.cwd = target;
            return "";
        }
        case "ls": {
            const target = abs(rest.find((a) => !a.startsWith("-")));
            if (tree.files[target] !== undefined) return `${basename(target)}\n`;
            if (!tree.dirs.has(target)) return `ls: cannot access '${rest[0]}': No such file or directory\n`;
            const names = tree.list(target);
            return names.length ? `${names.join("  ")}\n` : "";
        }
        case "cat": {
            if (!rest[0]) return "cat: missing operand\n";
            const target = abs(rest[0]);
            if (tree.dirs.has(target)) return `cat: ${rest[0]}: Is a directory\n`;
            if (tree.files[target] === undefined) return `cat: ${rest[0]}: No such file or directory\n`;
            return tree.files[target].replace(/\n?$/, "\n");
        }
        default:
            return `bash: ${cmd}: command not found\n`;
    }
};

const MODES = {
    ftp: { prompt: ftpPrompt, ask: (session, mode) => (mode.stage === "pass" ? "Password: " : null), input: ftpInput },
    rootshell: { prompt: () => "", ask: () => null, input: rootShellInput }
};

const NET_COMMANDS = {
    ip, ifconfig, ping, traceroute, tracepath: traceroute, nmap, nc, netcat: nc, ncat: nc, curl, wget, ftp,
    host: host("host"), nslookup: host("nslookup"), dig: host("dig")
};

const NET_USAGE = {
    "ip a": ["ip a", "show this machine's IP address"],
    ping: ["ping HOST", "check that a host answers"],
    nmap: ["nmap [-p PORTS] [-sV] HOST", "scan a host for open ports (-p- for all of them)"],
    nc: ["nc HOST PORT", "connect to a port and see what it says"],
    curl: ["curl [-I] [-i] URL", "fetch a web page (-I: headers only, -i: headers too)"],
    wget: ["wget [-S] URL", "download a web page (-S: show the server's headers)"],
    ftp: ["ftp HOST", "connect to an FTP server (type help inside)"],
    traceroute: ["traceroute HOST", "show the routers on the way to a host"],
    host: ["host NAME", "look up a name's IP address"]
};

module.exports = { createNetwork, NET_COMMANDS, NET_USAGE, MODES, isCommonPort, resolve };
