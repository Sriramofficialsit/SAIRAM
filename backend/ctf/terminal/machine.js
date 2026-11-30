// Turns a challenge's machine definition (what sim/machine.js build() returns)
// into a full fake Linux machine: users, groups, home folders, /etc files and
// the standard folders, plus the challenge's own files on top.
//
// Definition (every field but `user` is optional):
//   hostname   "training-01"
//   user       the account the learner is logged in as (must be in users)
//   users      { maya: { password: "...", groups: ["sudo"], home: "/home/maya" } }
//              root is added if missing; password null = can't log in
//   files      { "/home/maya/flag.txt": "text" | { content, owner, group, mode, run, mtime } | { type: "dir", ... } }
//   sudoers    [{ user: "maya", commands: "ALL" | ["/usr/bin/cat"], nopasswd: true,
//                 runasNotRoot: true }]   runasNotRoot = the "(ALL, !root)" spec
//   sudoVersion "1.8.27"   what `sudo --version` reports (default: a current one)
//   processes  [{ user: "root", cmd: "/usr/bin/backup --key=...", pid: 911 }]
//   env        { EDITOR: "nano" }  extra environment variables of the login user
//   motd       message of the day: extra lines in the login banner, and /etc/motd
//   network    hosts, ports and services the network tools see (network.js);
//              without it, nmap, curl, ftp... aren't on the machine
//   facts      anything the challenge's objectives and solve() need (never shown)

const { Vfs } = require("./vfs");
const { createNetwork, NET_COMMANDS } = require("./network");

const FIXED_GIDS = { root: 0, adm: 4, sudo: 27, shadow: 42, syslog: 110, users: 100 };

// Commands that exist as files in /usr/bin (the shell's built-ins live there too, for `which`)
const BIN = [
    "bash", "cat", "cd", "chmod", "clear", "date", "echo", "env", "file", "find", "grep", "head",
    "hostname", "id", "ls", "printenv", "ps", "pwd", "sh", "sort", "su", "sudo", "tail", "uname",
    "uniq", "wc", "which", "whoami", "searchsploit"
];

const fakeHash = (seedText) => {
    let h = 2166136261;
    for (const ch of seedText) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
    const part = (n) => (h = Math.imul(h ^ n, 2246822519) >>> 0).toString(36);
    return `$y$j9T$${part(1)}${part(2)}$${part(3)}${part(4)}${part(5)}${part(6)}`;
};

const createMachine = (def) => {
    if (!def || typeof def !== "object") throw new Error("machine build() must return an object");
    const hostname = def.hostname || "training-01";
    const users = { root: { password: null, home: "/root" }, ...(def.users || {}) };

    if (!def.user || !users[def.user]) {
        throw new Error(`machine "user" must be one of its users (got ${JSON.stringify(def.user)})`);
    }

    // uids: root 0, the others 1000, 1001... in the order given
    let nextUid = 1000;
    const accounts = {};
    for (const [name, info] of Object.entries(users)) {
        accounts[name] = {
            name,
            uid: name === "root" ? 0 : nextUid++,
            password: info.password ?? null,
            home: info.home || (name === "root" ? "/root" : `/home/${name}`),
            groups: [name, ...(info.groups || [])],
            shell: info.shell || "/bin/bash",
            gecos: info.fullName || ""
        };
    }

    const gids = { ...FIXED_GIDS };
    for (const account of Object.values(accounts)) {
        if (gids[account.name] === undefined) gids[account.name] = account.uid;
        for (const group of account.groups) {
            if (gids[group] === undefined) gids[group] = 1000 + Object.keys(gids).length;
        }
    }

    const vfs = new Vfs();
    for (const dir of ["/bin", "/etc", "/home", "/opt", "/usr", "/usr/bin", "/usr/local", "/var", "/var/log", "/var/backups"]) {
        vfs.addDir(dir);
    }
    vfs.addDir("/tmp", { mode: 0o1777 });
    for (const name of BIN) {
        vfs.addFile(`/usr/bin/${name}`, { mode: 0o755, content: "\u007fELF (binary file)\n" });
    }

    const network = def.network ? createNetwork(def.network) : null;
    if (network) {
        for (const name of Object.keys(NET_COMMANDS)) {
            vfs.addFile(`/usr/bin/${name}`, { mode: 0o755, content: "\u007fELF (binary file)\n" });
        }
        vfs.addFile("/etc/resolv.conf", { content: "nameserver 127.0.0.53\noptions edns0 trust-ad\n" });
    }
    vfs.addFile("/etc/hosts", { content: `127.0.0.1\tlocalhost\n127.0.1.1\t${hostname}\n` });
    vfs.addFile("/etc/hostname", { content: `${hostname}\n` });
    if (def.motd) vfs.addFile("/etc/motd", { content: `${def.motd.replace(/\n$/, "")}\n` });
    vfs.addFile("/etc/os-release", {
        content: 'NAME="CyberThulir Linux"\nVERSION="1.0 (training)"\nID=cyberthulir\nPRETTY_NAME="CyberThulir Linux 1.0 (simulated)"\n'
    });
    vfs.addFile("/etc/passwd", {
        content: Object.values(accounts)
            .map((a) => `${a.name}:x:${a.uid}:${gids[a.name]}:${a.gecos}:${a.home}:${a.shell}`)
            .join("\n") + "\n"
    });
    vfs.addFile("/etc/group", {
        content: Object.entries(gids)
            .map(([group, gid]) => `${group}:x:${gid}:${Object.values(accounts).filter((a) => a.groups.includes(group) && a.name !== group).map((a) => a.name).join(",")}`)
            .join("\n") + "\n"
    });
    // Shadow hashes are decoration: the password is checked against the definition
    vfs.addFile("/etc/shadow", {
        group: "shadow",
        mode: 0o640,
        content: Object.values(accounts)
            .map((a) => `${a.name}:${a.password ? fakeHash(`${hostname}:${a.name}:${a.password}`) : "!"}:19700:0:99999:7:::`)
            .join("\n") + "\n"
    });
    vfs.addFile("/etc/sudoers", {
        mode: 0o440,
        content: [
            "# /etc/sudoers: who may run what as root",
            "Defaults\tenv_reset",
            "root\tALL=(ALL:ALL) ALL",
            ...(def.sudoers || []).map((rule) =>
                `${rule.user}\tALL=(${rule.runasNotRoot ? "ALL, !root" : "root"}) ${rule.nopasswd ? "NOPASSWD: " : ""}${rule.commands === "ALL" ? "ALL" : rule.commands.join(", ")}`)
        ].join("\n") + "\n"
    });

    // Home folders with the usual dotfiles
    for (const account of Object.values(accounts)) {
        const isRoot = account.name === "root";
        vfs.addDir(account.home, { owner: account.name, mode: isRoot ? 0o700 : 0o755 });
        vfs.addFile(`${account.home}/.bashrc`, {
            owner: account.name,
            content: "# ~/.bashrc: executed by bash for interactive shells\nalias ll='ls -alF'\nalias la='ls -A'\n"
        });
        vfs.addFile(`${account.home}/.profile`, {
            owner: account.name,
            content: "# ~/.profile: executed by the login shell\nif [ -f \"$HOME/.bashrc\" ]; then . \"$HOME/.bashrc\"; fi\n"
        });
    }

    // The challenge's own files last, so they can replace any default.
    // Without an owner, a file in someone's home folder belongs to them.
    const homeOwner = (path) => {
        const account = Object.values(accounts).find((a) => path === a.home || path.startsWith(`${a.home}/`));
        return account ? account.name : "root";
    };
    for (const [path, spec] of Object.entries(def.files || {})) {
        if (!path.startsWith("/")) throw new Error(`machine file path must be absolute: ${path}`);
        const node = { owner: homeOwner(path), ...(typeof spec === "string" ? { content: spec } : spec) };
        if (node.type === "dir") vfs.addDir(path, node);
        else vfs.addFile(path, node);
    }

    return {
        hostname,
        loginUser: def.user,
        accounts,
        gids,
        vfs,
        sudoers: def.sudoers || [],
        processes: def.processes || [],
        env: def.env || {},
        commands: def.commands || {},
        network,
        sudoVersion: def.sudoVersion,
        motd: def.motd,
        facts: def.facts || {}
    };
};

module.exports = { createMachine, BIN };
