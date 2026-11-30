// A shell session on a fake machine: parses what the learner typed (quotes,
// $VARS, ~, wildcards, pipes, ; and &&), runs the commands from commands.js,
// and handles the parts that need the session itself: su, sudo, exit, clear,
// password prompts and Tab completion.
//
// Everything the learner changes lives in `term` (saved in their progress
// state by router.js):
//   { user, cwd, oldpwd, stack: [{ user, cwd }], modes: { path: mode },
//     hist: [lines], pending: null | { kind: "su" | "sudo", ... }, sudoAuth, done: [objective ids],
//     mode: null | { kind: "ftp", ... }   an interactive program with its own prompt (network.js MODES),
//     files: { path: { owner, content } } files the learner downloaded (ftp get, wget) }

const { normalize, lookup, can, dirname, join, basename } = require("./vfs");
const { COMMANDS, USAGE, WINDOWS, runFile, globToRegex, lines, ok, fail } = require("./commands");
const { NET_COMMANDS, NET_USAGE, MODES } = require("./network");

const MAX_LINE = 500;
const MAX_HISTORY = 50;
const MAX_OUTPUT = 100 * 1024;

const newTerm = (machine) => ({
    user: machine.loginUser,
    cwd: machine.accounts[machine.loginUser].home,
    oldpwd: null,
    stack: [],
    modes: {},
    hist: [],
    pending: null,
    sudoAuth: false,
    done: [],
    mode: null,
    files: {}
});

// ---------- parsing ----------

const VAR_RE = /^\$(?:\{([A-Za-z_][A-Za-z0-9_]*)\}|([A-Za-z_][A-Za-z0-9_]*)|(\?))/;

// -> [{ type: "word", value, glob } | { type: "op", value }] or { error }
const tokenize = (line, vars) => {
    const tokens = [];
    const readVar = (at) => {
        const m = VAR_RE.exec(line.slice(at));
        if (!m) return { value: "$", end: at + 1 };
        const name = m[1] || m[2] || m[3];
        return { value: vars[name] ?? "", end: at + m[0].length };
    };
    let i = 0;
    while (i < line.length) {
        const ch = line[i];
        if (/\s/.test(ch)) {
            i += 1;
            continue;
        }
        const two = line.slice(i, i + 2);
        if (["&&", "||", ">>"].includes(two)) {
            tokens.push({ type: "op", value: two });
            i += 2;
            continue;
        }
        if ("|;&<>".includes(ch)) {
            tokens.push({ type: "op", value: ch });
            i += 1;
            continue;
        }
        let value = "";
        let glob = false;
        let quoted = false;
        while (i < line.length && !/[\s|;&<>]/.test(line[i])) {
            const c = line[i];
            if (c === "'") {
                const end = line.indexOf("'", i + 1);
                if (end < 0) return { error: "bash: unexpected EOF while looking for matching `''" };
                value += line.slice(i + 1, end);
                i = end + 1;
                quoted = true;
            } else if (c === '"') {
                let j = i + 1;
                while (j < line.length && line[j] !== '"') {
                    if (line[j] === "\\" && /["\\$`]/.test(line[j + 1] || "")) {
                        value += line[j + 1];
                        j += 2;
                    } else if (line[j] === "$") {
                        const v = readVar(j);
                        value += v.value;
                        j = v.end;
                    } else {
                        value += line[j];
                        j += 1;
                    }
                }
                if (j >= line.length) return { error: 'bash: unexpected EOF while looking for matching `"\'' };
                i = j + 1;
                quoted = true;
            } else if (c === "\\") {
                value += line[i + 1] ?? "";
                i += 2;
            } else if (c === "$") {
                const v = readVar(i);
                value += v.value;
                i = v.end;
            } else if (c === "~" && value === "" && !quoted && (i + 1 === line.length || /[\s/|;&<>]/.test(line[i + 1]))) {
                value += vars.HOME;
                i += 1;
            } else {
                if (c === "*" || c === "?" || c === "[") glob = true;
                value += c;
                i += 1;
            }
        }
        tokens.push({ type: "word", value, glob });
    }
    return tokens;
};

// tokens -> [{ op: null | ";" | "&&" | "||", pipeline: [[word tokens]] }] or { error }
const toCommands = (tokens) => {
    const list = [];
    let pipeline = [[]];
    let joinOp = null;
    const close = (nextOp) => {
        if (pipeline.some((cmd) => cmd.length === 0)) {
            return pipeline.length === 1 && pipeline[0].length === 0 && nextOp === null;
        }
        list.push({ op: joinOp, pipeline });
        pipeline = [[]];
        joinOp = nextOp;
        return true;
    };
    for (const token of tokens) {
        if (token.type === "word") {
            pipeline[pipeline.length - 1].push(token);
        } else if (token.value === "|") {
            if (pipeline[pipeline.length - 1].length === 0) return { error: "bash: syntax error near unexpected token `|'" };
            pipeline.push([]);
        } else if ([";", "&&", "||"].includes(token.value)) {
            if (!close(token.value)) return { error: `bash: syntax error near unexpected token \`${token.value}'` };
        } else if ([">", ">>", "<"].includes(token.value)) {
            return { error: "bash: redirecting into or out of files is turned off: this training machine is read-only.\nTip: use a pipe instead, e.g. cat FILE | grep WORD" };
        } else if (token.value === "&") {
            return { error: "bash: running commands in the background (&) isn't supported here." };
        }
    }
    if (!close(null)) return { error: "bash: syntax error: unexpected end of command" };
    return list;
};

// ---------- the session ----------

class Session {
    constructor(machine, term) {
        this.machine = machine;
        this.vfs = machine.vfs;
        this.term = term && typeof term === "object" && machine.accounts[term.user] ? term : newTerm(machine);
        this.events = [];
        // Files the learner downloaded earlier
        for (const [path, file] of Object.entries(this.term.files || {})) {
            this.vfs.addFile(path, { owner: file.owner, content: file.content });
        }
        // `help` lists the network tools too when the machine has a network
        this.netUsage = machine.network ? NET_USAGE : null;
    }

    // Command names available on this machine (Tab completion)
    commandNames() {
        return [...new Set([
            ...Object.keys(COMMANDS),
            ...(this.machine.network ? Object.keys(NET_COMMANDS) : []),
            ...Object.keys(this.machine.commands),
            "su", "sudo", "exit", "clear"
        ])];
    }

    // What the terminal asks for, shown masked: a password for su / sudo / ftp login
    ask() {
        const pending = this.term.pending;
        if (pending) return pending.kind === "su" ? "Password: " : `[sudo] password for ${this.user}: `;
        const mode = this.term.mode && MODES[this.term.mode.kind];
        return mode ? mode.ask(this, this.term.mode) : null;
    }

    // Ctrl+C: drop a password prompt, or leave an interactive program
    cancel() {
        if (this.term.pending) {
            this.term.pending = null;
            return "";
        }
        if (this.term.mode) {
            this.term.mode = null;
            return "\n221 Goodbye.\n";
        }
        return "";
    }

    get user() {
        return this.term.user;
    }

    home(user) {
        return this.machine.accounts[user] ? this.machine.accounts[user].home : "/";
    }

    groupsOf(user) {
        return this.machine.accounts[user] ? this.machine.accounts[user].groups : [];
    }

    resolve(path) {
        const p = String(path);
        return normalize(p.startsWith("/") ? p : `${this.term.cwd}/${p}`);
    }

    event(e) {
        this.events.push(e);
    }

    env(user = this.user) {
        const home = this.home(user);
        return {
            SHELL: "/bin/bash",
            HOSTNAME: this.machine.hostname,
            USER: user,
            LOGNAME: user,
            HOME: home,
            PWD: this.term.cwd,
            LANG: "C.UTF-8",
            TERM: "xterm-256color",
            PATH: "/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin",
            ...(user === this.machine.loginUser ? this.machine.env : {})
        };
    }

    prompt() {
        const mode = this.term.mode && MODES[this.term.mode.kind];
        if (mode) return { raw: mode.prompt(this, this.term.mode) };
        const home = this.home(this.user);
        const cwd = this.term.cwd === home ? "~" : this.term.cwd.startsWith(`${home}/`) ? `~${this.term.cwd.slice(home.length)}` : this.term.cwd;
        return { user: this.user, host: this.machine.hostname, cwd, symbol: this.user === "root" ? "#" : "$" };
    }

    banner() {
        return [
            `Welcome to CyberThulir Linux 1.0 (simulated) on ${this.machine.hostname}`,
            "",
            " * Everything on this machine is simulated: it's safe to explore.",
            " * New to the terminal? Type help to see the commands you can use.",
            "",
            // The machine's own message of the day (also in /etc/motd)
            ...(this.machine.motd ? [...this.machine.motd.replace(/\n$/, "").split("\n"), ""] : []),
            "Last login: Fri Nov 20 09:14:02 2026 from 192.0.2.10"
        ].join("\n");
    }

    // ---------- su / sudo ----------

    checkPassword(user, password) {
        const account = this.machine.accounts[user];
        return Boolean(account && account.password !== null && account.password === password);
    }

    becomeUser(user, login) {
        this.term.stack.push({ user: this.term.user, cwd: this.term.cwd });
        this.term.user = user;
        if (login) {
            this.term.oldpwd = this.term.cwd;
            this.term.cwd = this.home(user);
        }
        this.event({ type: "user", user });
    }

    su(args) {
        const login = args.some((a) => a === "-" || a === "-l" || a === "--login");
        const names = args.filter((a) => !a.startsWith("-"));
        const target = names[0] || "root";
        if (!this.machine.accounts[target]) return fail(`su: user ${target} does not exist or the user entry does not contain all the required fields`);
        if (this.user === "root") {
            this.becomeUser(target, login);
            return ok();
        }
        this.term.pending = { kind: "su", user: target, login };
        return { out: "", err: "", code: 0, ask: "Password: " };
    }

    sudoRules(user) {
        return this.machine.sudoers.filter((rule) => rule.user === user);
    }

    sudoAllowed(user, path) {
        return this.sudoRules(user).some((rule) => rule.commands === "ALL" || rule.commands.includes(path));
    }

    // Where a command lives, for matching sudo rules
    commandPath(name) {
        return name.includes("/") ? this.resolve(name) : `/usr/bin/${name}`;
    }

    sudoVersion() {
        return this.machine.sudoVersion || "1.9.15p5";
    }

    sudo(args, ctx) {
        const user = this.user;
        if (args[0] === "-V" || args[0] === "--version") {
            const v = this.sudoVersion();
            return ok(`Sudo version ${v}\nSudoers policy plugin version ${v}\nSudoers file grammar version 46\nSudoers I/O plugin version ${v}\n`);
        }
        if (args.length === 0) return fail("usage: sudo -l | sudo COMMAND\nTry: sudo -l to see what you may run as root");
        const rules = this.sudoRules(user);
        const needsPassword = user !== "root" && !this.term.sudoAuth && !(rules.length > 0 && rules.every((r) => r.nopasswd));
        if (needsPassword) {
            this.term.pending = { kind: "sudo", args, tries: 0 };
            return { out: "", err: "", code: 0, ask: `[sudo] password for ${user}: ` };
        }
        return this.sudoRun(args, ctx);
    }

    sudoRun(args, ctx) {
        const user = this.user;
        const host = this.machine.hostname;
        const rules = this.sudoRules(user);
        if (user !== "root" && rules.length === 0) {
            return fail(`${user} is not in the sudoers file.  This incident will be reported.`);
        }
        if (args[0] === "-l") {
            this.event({ type: "sudo-list", user });
            const runas = (r) => (r.runasNotRoot ? "(ALL, !root)" : "(root)");
            const list = user === "root" ? ["    (ALL : ALL) ALL"] : rules.map((r) =>
                `    ${runas(r)} ${r.nopasswd ? "NOPASSWD: " : ""}${r.commands === "ALL" ? "ALL" : r.commands.join(", ")}`);
            return ok(lines([
                `Matching Defaults entries for ${user} on ${host}:`,
                "    env_reset, secure_path=/usr/local/sbin\\:/usr/local/bin\\:/usr/sbin\\:/usr/bin\\:/sbin\\:/bin",
                "",
                `User ${user} may run the following commands on ${host}:`,
                ...list
            ]));
        }
        // Who to run as: -u NAME, -uNAME, or -u#UID. The uid form -u#-1 (or
        // -u#4294967295) is CVE-2019-14287: it slips past a "!root" rule and
        // runs as root anyway.
        let rest = args;
        let runAs = "root";
        let viaBug = false;
        const first = rest[0] || "";
        if (first === "-u" || /^-u.+/.test(first)) {
            const spec = first === "-u" ? rest[1] : first.slice(2);
            rest = first === "-u" ? rest.slice(2) : rest.slice(1);
            if (!spec) return fail("usage: sudo -u user command");
            if (spec.startsWith("#")) {
                const uid = Number(spec.slice(1));
                if (uid === -1 || uid === 4294967295) { runAs = "root"; viaBug = true; }
                else {
                    const acct = Object.values(this.machine.accounts).find((a) => a.uid === uid);
                    if (!acct) return fail(`sudo: unknown user: #${spec.slice(1)}`);
                    runAs = acct.name;
                }
            } else {
                runAs = spec;
                if (!this.machine.accounts[runAs]) return fail(`sudo: unknown user: ${runAs}`);
            }
        }
        const allowedAll = user === "root" || this.sudoAllowed(user, "ALL");
        // A rule's runas spec: "(ALL, !root)" allows any user but root — except
        // the -u#-1 bug slips through to root.
        const runasOk = (path) => {
            if (user === "root") return true;
            const matching = rules.filter((r) => r.commands === "ALL" || r.commands.includes(path));
            if (matching.length === 0) return true; // command-allow is checked separately
            return matching.some((r) => (r.runasNotRoot ? viaBug || runAs !== "root" : true));
        };
        const denyRunas = () =>
            fail(`Sorry, user ${user} is not allowed to execute '${[this.commandPath(rest[0]), ...rest.slice(1)].join(" ")}' as ${runAs} on ${host}.`);

        // A root shell: sudo -i, sudo -s, sudo su, sudo bash
        if (["-i", "-s"].includes(rest[0]) || (["su", "bash", "sh"].includes(rest[0]) && rest.length <= 2)) {
            const path = ["-i", "-s"].includes(rest[0]) ? "/usr/bin/bash" : this.commandPath(rest[0]);
            if (!allowedAll && !this.sudoAllowed(user, path)) {
                return fail(`Sorry, user ${user} is not allowed to execute '${path}' as root on ${host}.`);
            }
            if (!runasOk(path)) return denyRunas();
            this.becomeUser(rest[0] === "su" ? rest.filter((a) => !a.startsWith("-"))[1] || "root" : runAs, rest[0] === "-i" || rest.includes("-"));
            return ok();
        }
        if (rest.length === 0) return fail("usage: sudo COMMAND");
        if (rest[0] === "cd") return fail("sudo: cd: command not found");
        const path = this.commandPath(rest[0]);
        if (!allowedAll && !this.sudoAllowed(user, path)) {
            return fail(`Sorry, user ${user} is not allowed to execute '${[path, ...rest.slice(1)].join(" ")}' as root on ${host}.`);
        }
        if (!runasOk(path)) return denyRunas();
        this.event({ type: "sudo", path, args: rest.slice(1), user, runAs, viaBug });
        return this.exec(rest, { ...ctx, user: runAs });
    }

    // A password typed after su / sudo asked for one
    answer(password) {
        const pending = this.term.pending;
        this.term.pending = null;
        if (pending.kind === "su") {
            if (!this.checkPassword(pending.user, password)) return fail("su: Authentication failure");
            this.becomeUser(pending.user, pending.login);
            return ok();
        }
        if (!this.checkPassword(this.user, password)) {
            const tries = (pending.tries || 0) + 1;
            if (tries >= 3) return fail("sudo: 3 incorrect password attempts");
            this.term.pending = { ...pending, tries };
            return { out: "", err: "Sorry, try again.\n", code: 1, ask: `[sudo] password for ${this.user}: ` };
        }
        this.term.sudoAuth = true;
        return this.sudoRun(pending.args, { session: this, user: this.user, stdin: null, tty: true });
    }

    exit() {
        const previous = this.term.stack.pop();
        if (!previous) {
            return ok("", "logout: this is your first shell, so there's nothing to go back to.\nTo start the machine over, use Reset machine.\n");
        }
        this.term.user = previous.user;
        this.term.cwd = previous.cwd;
        return ok("exit\n");
    }

    // ---------- running ----------

    expand(words) {
        const out = [];
        for (const word of words) {
            if (!word.glob) {
                out.push(word.value);
                continue;
            }
            const slash = word.value.lastIndexOf("/");
            const prefix = slash >= 0 ? word.value.slice(0, slash + 1) : "";
            const pattern = word.value.slice(slash + 1);
            const dir = this.resolve(prefix || ".");
            const found = lookup(this, dir);
            const matches = found.node && found.node.type === "dir" && can(this, dir, found.node, 4) && !/[*?[]/.test(prefix)
                ? this.vfs.list(dir).filter((name) => (pattern.startsWith(".") || !name.startsWith(".")) && globToRegex(pattern).test(name))
                : [];
            out.push(...(matches.length ? matches.map((name) => prefix + name) : [word.value]));
        }
        return out;
    }

    exec(argv, ctx) {
        const [name, ...args] = argv;
        const usage = USAGE[name] || (this.machine.network && NET_USAGE[name]);
        if (args.includes("--help") && usage) {
            return ok(`Usage: ${usage[0]}\n${usage[1]}\n`);
        }
        if (name === "su") return this.su(args);
        if (name === "sudo") return this.sudo(args, ctx);
        if (name === "exit" || name === "logout") return this.exit();
        if (name === "clear" || name === "reset") return { out: "", err: "", code: 0, clear: true };
        if (name.includes("/")) return runFile(name, args, ctx);
        const custom = this.machine.commands[name];
        if (typeof custom === "function") return custom(args, ctx);
        if (this.machine.network && NET_COMMANDS[name]) return NET_COMMANDS[name](args, ctx);
        if (COMMANDS[name]) return COMMANDS[name](args, ctx);
        const tip = WINDOWS[name.toLowerCase()];
        if (tip) return fail(`${name}: command not found\n'${name}' is a Windows command. On Linux, use: ${tip}`, 127);
        return fail(`${name}: command not found\nType help to see the commands you can use.`, 127);
    }

    // One line typed by the learner -> { output, ask?, clear? }
    run(input) {
        const line = String(input ?? "").replace(/\r/g, "").slice(0, MAX_LINE);

        if (this.term.pending) {
            const r = this.answer(line);
            return { output: r.err + r.out, ask: r.ask };
        }
        // Inside an interactive program (ftp): it reads the line, not bash
        if (this.term.mode && MODES[this.term.mode.kind]) {
            return { output: MODES[this.term.mode.kind].input(this, line) };
        }

        const trimmed = line.trim();
        if (trimmed === "") return { output: "" };
        this.term.hist = [...(this.term.hist || []), trimmed].slice(-MAX_HISTORY);

        const tokens = tokenize(trimmed, this.env());
        if (tokens.error) return { output: `${tokens.error}\n` };
        const commands = toCommands(tokens);
        if (commands.error) return { output: `${commands.error}\n` };

        let output = "";
        let lastCode = 0;
        let clear = false;
        for (const { op, pipeline } of commands) {
            if ((op === "&&" && lastCode !== 0) || (op === "||" && lastCode === 0)) continue;
            let stdin = null;
            let result = null;
            for (let i = 0; i < pipeline.length; i += 1) {
                const argv = this.expand(pipeline[i]);
                const tty = i === pipeline.length - 1;
                result = this.exec(argv, { session: this, user: this.user, stdin, tty });
                output += result.err || "";
                if (result.ask) {
                    // su / sudo now wait for a password; the rest of the line is dropped
                    return { output, ask: result.ask, clear };
                }
                if (result.clear) {
                    clear = true;
                    output = "";
                }
                stdin = result.out || "";
            }
            output += result.out || "";
            lastCode = result.code;
            if (output.length > MAX_OUTPUT) {
                output = `${output.slice(0, MAX_OUTPUT)}\n[output cut off: too long]\n`;
                break;
            }
        }
        return { output, clear };
    }

    // Tab: complete the last word -> { line, options }
    complete(input) {
        const line = String(input ?? "").slice(0, MAX_LINE);
        if (this.term.mode) return { line, options: [] };
        const at =Math.max(line.lastIndexOf(" "), line.lastIndexOf("|"), line.lastIndexOf(";")) + 1;
        const before = line.slice(0, at);
        const word = line.slice(at);
        const firstWord = before.split(/[|;&]/).pop().trim() === "" && !word.includes("/");

        let candidates;
        let prefix = "";
        let partial = word;
        if (firstWord) {
            candidates = this.commandNames().filter((n) => n.startsWith(word)).map((n) => ({ name: n, suffix: " " }));
        } else {
            const slash = word.lastIndexOf("/");
            prefix = slash >= 0 ? word.slice(0, slash + 1) : "";
            partial = word.slice(slash + 1);
            const typed = prefix.startsWith("~") ? this.home(this.user) + prefix.slice(1) : prefix;
            const dir = this.resolve(typed || ".");
            const found = lookup(this, dir);
            if (!found.node || found.node.type !== "dir" || !can(this, dir, found.node, 4)) return { line, options: [] };
            candidates = this.vfs.list(dir)
                .filter((n) => n.startsWith(partial) && (partial.startsWith(".") || !n.startsWith(".")))
                .map((n) => ({ name: n, suffix: this.vfs.get(join(dir, n)).type === "dir" ? "/" : " " }));
        }
        if (candidates.length === 0) return { line, options: [] };
        if (candidates.length === 1) {
            return { line: before + prefix + candidates[0].name + candidates[0].suffix, options: [] };
        }
        let common = candidates[0].name;
        for (const c of candidates) {
            while (!c.name.startsWith(common)) common = common.slice(0, -1);
        }
        return {
            line: before + prefix + (common.length > partial.length ? common : partial),
            options: common.length > partial.length ? [] : candidates.map((c) => c.name + (c.suffix === "/" ? "/" : ""))
        };
    }
}

module.exports = { Session, newTerm, tokenize, toCommands, dirname, basename };
