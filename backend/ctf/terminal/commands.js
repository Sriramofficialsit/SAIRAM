// The Linux commands of the training terminal. Nothing here runs a real
// program or touches the real disk: every command reads the fake machine
// (session.vfs) and returns text.
//
// A command is (args, ctx) => { out, err, code }:
//   ctx.session  the shell session (shell.js): machine, vfs, term state
//   ctx.user     who runs it (root under sudo)
//   ctx.stdin    text piped in, or null
//   ctx.tty      true when the output goes to the screen (colours on)

const { normalize, dirname, basename, join, can, lookup, modeOf, modeString } = require("./vfs");
const { searchsploit } = require("./exploitdb");

const C = { dir: "\u001b[1;34m", exec: "\u001b[1;32m", match: "\u001b[1;31m", off: "\u001b[0m" };

const ok = (out = "", err = "") => ({ out, err, code: 0 });
const fail = (err, code = 1, out = "") => ({ out, err, code });
const lines = (list) => (list.length ? `${list.join("\n")}\n` : "");

// "-la" / "-l -a" / "--all" -> Set of letters. Stops at "--".
// -> { flags, rest } or { error }
const parseFlags = (cmd, args, allowed, long = {}) => {
    const flags = new Set();
    const rest = [];
    let done = false;
    for (const arg of args) {
        if (done || arg === "-" || !arg.startsWith("-")) {
            rest.push(arg);
        } else if (arg === "--") {
            done = true;
        } else if (arg.startsWith("--")) {
            if (!long[arg]) return { error: `${cmd}: unrecognized option '${arg}'\nTry '${cmd} --help' for more information.` };
            flags.add(long[arg]);
        } else {
            for (const letter of arg.slice(1)) {
                if (!allowed.includes(letter)) {
                    return { error: `${cmd}: invalid option -- '${letter}'\nTry '${cmd} --help' for more information.` };
                }
                flags.add(letter);
            }
        }
    }
    return { flags, rest };
};

// Shell wildcards (* ? [abc] [a-z] [!abc]) -> a matcher with .test(name).
// Not a RegExp on purpose: "*" compiled to ".*" backtracks exponentially
// (find / -name '*************Z' froze the whole API). This matcher is
// O(pattern × name) whatever the pattern.
const parseGlob = (pattern) => {
    const tokens = [];
    for (let i = 0; i < pattern.length; i += 1) {
        const ch = pattern[i];
        if (ch === "*") {
            if (tokens.length === 0 || tokens[tokens.length - 1].type !== "star") tokens.push({ type: "star" });
        } else if (ch === "?") {
            tokens.push({ type: "any" });
        } else if (ch === "[") {
            const end = pattern.indexOf("]", i + 2); // "[]...]" keeps a leading "]" literal
            if (end === -1) {
                tokens.push({ type: "char", ch });
                continue;
            }
            let body = pattern.slice(i + 1, end);
            const negate = body.startsWith("!") || body.startsWith("^");
            if (negate) body = body.slice(1);
            const ranges = [];
            for (let j = 0; j < body.length; j += 1) {
                if (body[j + 1] === "-" && j + 2 < body.length) {
                    ranges.push([body[j], body[j + 2]]);
                    j += 2;
                } else ranges.push([body[j], body[j]]);
            }
            tokens.push({ type: "set", ranges, negate });
            i = end;
        } else {
            tokens.push({ type: "char", ch });
        }
    }
    return tokens;
};

const tokenMatches = (token, c, ignoreCase) => {
    if (token.type === "any") return true;
    if (token.type === "char") return ignoreCase ? token.ch.toLowerCase() === c.toLowerCase() : token.ch === c;
    const inRange = (x) => token.ranges.some(([a, b]) => x >= a && x <= b);
    const hit = inRange(c) || (ignoreCase && (inRange(c.toLowerCase()) || inRange(c.toUpperCase())));
    return token.negate ? !hit : hit;
};

const globToRegex = (pattern, ignoreCase = false) => {
    const tokens = parseGlob(String(pattern));
    return {
        test(name) {
            const s = String(name);
            // Classic wildcard matching: remember the last "*" and retry from it
            let t = 0, i = 0, star = -1, mark = 0;
            while (i < s.length) {
                if (t < tokens.length && tokens[t].type !== "star" && tokenMatches(tokens[t], s[i], ignoreCase)) {
                    t += 1; i += 1;
                } else if (t < tokens.length && tokens[t].type === "star") {
                    star = t; mark = i; t += 1;
                } else if (star !== -1) {
                    t = star + 1; mark += 1; i = mark;
                } else {
                    return false;
                }
            }
            while (t < tokens.length && tokens[t].type === "star") t += 1;
            return t === tokens.length;
        }
    };
};

// The text of a readable file, or { error } in the command's own words
const readFile = (ctx, cmd, path) => {
    const abs = ctx.session.resolve(path);
    const found = lookup(ctx.session, abs, ctx.user);
    if (found.error) return { error: `${cmd}: ${path}: ${found.error}` };
    if (found.node.type === "dir") return { error: `${cmd}: ${path}: Is a directory` };
    if (!can(ctx.session, abs, found.node, 4, ctx.user)) return { error: `${cmd}: ${path}: Permission denied` };
    ctx.session.event({ type: "read", path: abs, user: ctx.user, via: cmd });
    return { text: found.node.content, abs };
};

// Files given as arguments, or stdin. -> { sources: [{ name, text }], errors }
const inputs = (ctx, cmd, files) => {
    if (files.length === 0) return { sources: [{ name: "(standard input)", text: ctx.stdin || "" }], errors: [] };
    const sources = [];
    const errors = [];
    for (const file of files) {
        if (file === "-") {
            sources.push({ name: "(standard input)", text: ctx.stdin || "" });
            continue;
        }
        const r = readFile(ctx, cmd, file);
        if (r.error) errors.push(r.error);
        else sources.push({ name: file, text: r.text });
    }
    return { sources, errors };
};

const splitLines = (text) => {
    const list = String(text).split("\n");
    if (list[list.length - 1] === "") list.pop();
    return list;
};

const isExecutable = (session, abs, node) => node.type === "file" && (modeOf(session, abs, node) & 0o111) !== 0;

const colourName = (ctx, abs, node, name) => {
    if (!ctx.tty) return name;
    if (node.type === "dir") return `${C.dir}${name}${C.off}`;
    if (isExecutable(ctx.session, abs, node)) return `${C.exec}${name}${C.off}`;
    return name;
};

const sizeOf = (node) => (node.type === "dir" ? 4096 : Buffer.byteLength(node.content, "utf8"));

// ---------- files and folders ----------

const ls = (args, ctx) => {
    const parsed = parseFlags("ls", args, "alAhdF1", { "--all": "a", "--almost-all": "A" });
    if (parsed.error) return fail(parsed.error, 2);
    const { flags, rest } = parsed;
    const targets = rest.length ? rest : ["."];
    const errors = [];
    const fileRows = [];
    const blocks = [];
    const { session } = ctx;

    const longRow = (abs, node, name) =>
        `${modeString(node, modeOf(session, abs, node))} ${node.type === "dir" ? 2 : 1} ${node.owner.padEnd(6)} ${node.group.padEnd(6)} ${String(sizeOf(node)).padStart(5)} ${node.mtime} ${colourName(ctx, abs, node, name)}`;
    const shortName = (abs, node, name) => {
        const suffix = flags.has("F") ? (node.type === "dir" ? "/" : isExecutable(session, abs, node) ? "*" : "") : "";
        return colourName(ctx, abs, node, name) + suffix;
    };

    for (const target of targets) {
        const abs = session.resolve(target);
        const found = lookup(session, abs, ctx.user);
        if (found.error) {
            errors.push(`ls: cannot access '${target}': ${found.error}`);
            continue;
        }
        const { node } = found;
        if (node.type !== "dir" || flags.has("d")) {
            fileRows.push(flags.has("l") ? longRow(abs, node, target) : shortName(abs, node, target));
            continue;
        }
        if (!can(session, abs, node, 4, ctx.user)) {
            errors.push(`ls: cannot open directory '${target}': Permission denied`);
            continue;
        }
        session.event({ type: "list", path: abs, hidden: flags.has("a") || flags.has("A"), user: ctx.user });
        const names = session.vfs.list(abs).filter((name) => flags.has("a") || flags.has("A") || !name.startsWith("."));
        const entries = names.map((name) => ({ name, abs: join(abs, name), node: session.vfs.get(join(abs, name)) }));
        if (flags.has("a")) {
            entries.unshift({ name: ".", abs, node }, { name: "..", abs: dirname(abs), node: session.vfs.get(dirname(abs)) });
        }
        let body;
        if (flags.has("l")) {
            const blocksUsed = entries.reduce((sum, e) => sum + Math.ceil(sizeOf(e.node) / 4096) * 4, 0);
            body = [`total ${blocksUsed}`, ...entries.map((e) => longRow(e.abs, e.node, e.name))];
        } else {
            const row = entries.map((e) => shortName(e.abs, e.node, e.name));
            body = row.length ? [row.join(flags.has("1") ? "\n" : "  ")] : [];
        }
        blocks.push({ target, body });
    }

    const out = [];
    if (fileRows.length) out.push(flags.has("l") ? fileRows.join("\n") : fileRows.join("  "));
    const many = targets.length > 1;
    for (const block of blocks) {
        if (out.length) out.push("");
        if (many) out.push(`${block.target}:`);
        out.push(...block.body);
    }
    return { out: lines(out), err: lines(errors), code: errors.length ? 2 : 0 };
};

const cd = (args, ctx) => {
    const { session } = ctx;
    const term = session.term;
    if (args.length > 1) return fail("bash: cd: too many arguments");
    let target = args[0];
    if (target === undefined || target === "~") target = session.home(term.user);
    if (target === "-") {
        if (!term.oldpwd) return fail("bash: cd: OLDPWD not set");
        target = term.oldpwd;
    }
    const abs = session.resolve(target);
    const found = lookup(session, abs, ctx.user);
    if (found.error) return fail(`bash: cd: ${args[0]}: ${found.error}`);
    if (found.node.type !== "dir") return fail(`bash: cd: ${args[0]}: Not a directory`);
    if (!can(session, abs, found.node, 1, ctx.user)) return fail(`bash: cd: ${args[0]}: Permission denied`);
    term.oldpwd = term.cwd;
    term.cwd = abs;
    session.event({ type: "cd", path: abs, user: ctx.user });
    return ok(args[0] === "-" ? `${abs}\n` : "");
};

const pwd = (args, ctx) => ok(`${ctx.session.term.cwd}\n`);

const cat = (args, ctx) => {
    const parsed = parseFlags("cat", args, "nA");
    if (parsed.error) return fail(parsed.error);
    const { sources, errors } = inputs(ctx, "cat", parsed.rest);
    let out = sources.map((s) => s.text).join("");
    if (parsed.flags.has("n")) {
        out = lines(splitLines(out).map((line, i) => `${String(i + 1).padStart(6)}\t${line}`));
    }
    return { out, err: lines(errors), code: errors.length ? 1 : 0 };
};

// head / tail: -n 5, -n5, -5
const headTail = (cmd) => (args, ctx) => {
    let count = 10;
    const files = [];
    for (let i = 0; i < args.length; i += 1) {
        const arg = args[i];
        if (arg === "-n") {
            count = Number(args[i + 1]);
            i += 1;
        } else if (/^-n\d+$/.test(arg)) count = Number(arg.slice(2));
        else if (/^-\d+$/.test(arg)) count = Number(arg.slice(1));
        else if (arg.startsWith("-") && arg !== "-") return fail(`${cmd}: invalid option -- '${arg.slice(1)}'`);
        else files.push(arg);
    }
    if (!Number.isInteger(count) || count < 0) return fail(`${cmd}: invalid number of lines`);
    const { sources, errors } = inputs(ctx, cmd, files);
    const out = [];
    sources.forEach((source, i) => {
        if (sources.length > 1) out.push(`${i ? "\n" : ""}==> ${source.name} <==`);
        const all = splitLines(source.text);
        out.push(...(cmd === "head" ? all.slice(0, count) : all.slice(Math.max(0, all.length - count))));
    });
    return { out: lines(out), err: lines(errors), code: errors.length ? 1 : 0 };
};

const wc = (args, ctx) => {
    const parsed = parseFlags("wc", args, "lwc", { "--lines": "l", "--words": "w", "--bytes": "c" });
    if (parsed.error) return fail(parsed.error);
    const { flags, rest } = parsed;
    const show = flags.size ? flags : new Set(["l", "w", "c"]);
    const { sources, errors } = inputs(ctx, "wc", rest);
    const row = (text, name) => {
        const cols = [];
        if (show.has("l")) cols.push((text.match(/\n/g) || []).length);
        if (show.has("w")) cols.push(text.split(/\s+/).filter(Boolean).length);
        if (show.has("c")) cols.push(Buffer.byteLength(text, "utf8"));
        return `${cols.map((n) => String(n).padStart(show.size > 1 ? 7 : 1)).join(" ")}${rest.length ? ` ${name}` : ""}`;
    };
    const out = sources.map((s) => row(s.text, s.name));
    if (sources.length > 1) out.push(row(sources.map((s) => s.text).join(""), "total"));
    return { out: lines(out), err: lines(errors), code: errors.length ? 1 : 0 };
};

const sort = (args, ctx) => {
    const parsed = parseFlags("sort", args, "rnu");
    if (parsed.error) return fail(parsed.error);
    const { flags, rest } = parsed;
    const { sources, errors } = inputs(ctx, "sort", rest);
    let all = sources.flatMap((s) => splitLines(s.text));
    all.sort(flags.has("n") ? (a, b) => parseFloat(a) - parseFloat(b) || a.localeCompare(b) : (a, b) => a.localeCompare(b));
    if (flags.has("r")) all.reverse();
    if (flags.has("u")) all = all.filter((line, i) => i === 0 || line !== all[i - 1]);
    return { out: lines(all), err: lines(errors), code: errors.length ? 2 : 0 };
};

const uniq = (args, ctx) => {
    const parsed = parseFlags("uniq", args, "c");
    if (parsed.error) return fail(parsed.error);
    const { sources, errors } = inputs(ctx, "uniq", parsed.rest.slice(0, 1));
    const out = [];
    let prev = null;
    let count = 0;
    const flush = () => prev !== null && out.push(parsed.flags.has("c") ? `${String(count).padStart(7)} ${prev}` : prev);
    for (const line of splitLines(sources.map((s) => s.text).join(""))) {
        if (line === prev) count += 1;
        else {
            flush();
            prev = line;
            count = 1;
        }
    }
    flush();
    return { out: lines(out), err: lines(errors), code: errors.length ? 1 : 0 };
};

// grep: a plain-text search (the pattern is matched literally, never run as
// a regular expression, so no pattern can slow the server down)
const grep = (args, ctx) => {
    const files = [];
    const flags = new Set();
    let pattern = null;
    for (let i = 0; i < args.length; i += 1) {
        const arg = args[i];
        if (arg === "-e") {
            pattern = args[i + 1] ?? "";
            i += 1;
        } else if (arg === "--color" || arg.startsWith("--color=")) {
            // colours are on whenever the output goes to the screen
        } else if (arg.startsWith("-") && arg.length > 1 && pattern === null && files.length === 0) {
            for (const letter of arg.slice(1)) {
                if (!"inrRvclHhwEFo".includes(letter)) return fail(`grep: invalid option -- '${letter}'\nUsage: grep [OPTION]... PATTERNS [FILE]...`, 2);
                flags.add(letter === "R" ? "r" : letter);
            }
        } else if (pattern === null) pattern = arg;
        else files.push(arg);
    }
    if (pattern === null) return fail("Usage: grep [OPTION]... PATTERNS [FILE]...\nTry: grep WORD FILE   or   cat FILE | grep WORD", 2);

    const ignoreCase = flags.has("i");
    const needle = ignoreCase ? pattern.toLowerCase() : pattern;
    const matches = (line) => {
        const hay = ignoreCase ? line.toLowerCase() : line;
        if (!flags.has("w")) return hay.includes(needle);
        return new RegExp(`(^|\\W)${needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(\\W|$)`).test(hay);
    };
    const highlight = (line) => {
        if (!ctx.tty || !needle) return line;
        let out = "";
        let from = 0;
        const hay = ignoreCase ? line.toLowerCase() : line;
        for (let at = hay.indexOf(needle); at !== -1; at = hay.indexOf(needle, at + needle.length)) {
            out += line.slice(from, at) + C.match + line.slice(at, at + needle.length) + C.off;
            from = at + needle.length;
        }
        return out + line.slice(from);
    };

    // Sources: stdin, the files, or (with -r) every readable file below the folders
    const errors = [];
    const sources = [];
    const { session } = ctx;
    const walk = (abs, shown) => {
        const found = lookup(session, abs, ctx.user);
        if (found.error) return errors.push(`grep: ${shown}: ${found.error}`);
        const { node } = found;
        if (node.type === "file") {
            if (!can(session, abs, node, 4, ctx.user)) return errors.push(`grep: ${shown}: Permission denied`);
            session.event({ type: "read", path: abs, user: ctx.user, via: "grep" });
            return sources.push({ name: shown, text: node.content });
        }
        if (!flags.has("r")) return errors.push(`grep: ${shown}: Is a directory`);
        if (!can(session, abs, node, 4, ctx.user) || !can(session, abs, node, 1, ctx.user)) {
            return errors.push(`grep: ${shown}: Permission denied`);
        }
        for (const name of session.vfs.list(abs)) {
            walk(join(abs, name), shown.endsWith("/") ? `${shown}${name}` : `${shown}/${name}`);
        }
    };
    if (files.length === 0 && flags.has("r")) files.push(".");
    if (files.length === 0) sources.push({ name: "(standard input)", text: ctx.stdin || "" });
    for (const file of files) walk(session.resolve(file), file);

    const prefixName = !flags.has("h") && (flags.has("H") || flags.has("r") || sources.length > 1);
    const out = [];
    let total = 0;
    for (const source of sources) {
        const hits = [];
        splitLines(source.text).forEach((line, i) => {
            if (matches(line) !== flags.has("v")) hits.push({ line, n: i + 1 });
        });
        total += hits.length;
        if (flags.has("l")) {
            if (hits.length) out.push(source.name);
        } else if (flags.has("c")) {
            out.push(`${prefixName ? `${source.name}:` : ""}${hits.length}`);
        } else {
            for (const hit of hits) {
                const text = flags.has("o") && !flags.has("v") ? (ignoreCase ? hit.line.slice(hit.line.toLowerCase().indexOf(needle), hit.line.toLowerCase().indexOf(needle) + needle.length) : pattern) : hit.line;
                out.push(`${prefixName ? `${source.name}:` : ""}${flags.has("n") ? `${hit.n}:` : ""}${highlight(text)}`);
            }
        }
    }
    return { out: lines(out), err: lines(errors), code: errors.length ? 2 : total ? 0 : 1 };
};

const find = (args, ctx) => {
    const { session } = ctx;
    const starts = [];
    let i = 0;
    while (i < args.length && !args[i].startsWith("-")) starts.push(args[i++]);
    if (starts.length === 0) starts.push(".");

    const tests = [];
    let maxDepth = Infinity;
    while (i < args.length) {
        const opt = args[i];
        const value = args[i + 1];
        if (["-name", "-iname", "-type", "-user", "-maxdepth", "-perm", "-group"].includes(opt) && value === undefined) {
            return fail(`find: missing argument to \`${opt}'`);
        }
        if (opt === "-name" || opt === "-iname") {
            const re = globToRegex(value, opt === "-iname");
            tests.push((e) => re.test(e.name));
        } else if (opt === "-type") {
            if (!["f", "d"].includes(value)) return fail(`find: Unknown argument to -type: ${value}`);
            tests.push((e) => (value === "d") === (e.node.type === "dir"));
        } else if (opt === "-user") {
            tests.push((e) => e.node.owner === value);
        } else if (opt === "-group") {
            tests.push((e) => e.node.group === value);
        } else if (opt === "-perm") {
            // -perm -u=x / -perm /111 / -perm 755: executable-ish checks are enough here
            const exact = /^[0-7]{3,4}$/.test(value) ? parseInt(value, 8) : null;
            tests.push((e) => {
                const mode = modeOf(session, e.abs, e.node);
                if (exact !== null) return (mode & 0o7777) === exact;
                if (/x|111|100/.test(value)) return (mode & 0o111) !== 0;
                if (/4000|u=s/.test(value)) return (mode & 0o4000) !== 0;
                return true;
            });
        } else if (opt === "-maxdepth") {
            maxDepth = Number(value);
            if (!Number.isInteger(maxDepth) || maxDepth < 0) return fail("find: Expected a positive decimal integer argument to -maxdepth");
        } else if (opt === "-print") {
            i += 1;
            continue;
        } else {
            return fail(`find: unknown predicate \`${opt}'`);
        }
        i += 2;
    }

    const out = [];
    const errors = [];
    const visit = (abs, shown, depth) => {
        const node = session.vfs.get(abs);
        const entry = { abs, node, name: basename(abs) };
        if (tests.every((test) => test(entry))) out.push(shown);
        if (node.type !== "dir" || depth >= maxDepth) return;
        if (!can(session, abs, node, 4, ctx.user) || !can(session, abs, node, 1, ctx.user)) {
            errors.push(`find: '${shown}': Permission denied`);
            return;
        }
        for (const name of session.vfs.list(abs)) {
            visit(join(abs, name), shown.endsWith("/") ? `${shown}${name}` : `${shown}/${name}`, depth + 1);
        }
    };
    for (const start of starts) {
        const abs = session.resolve(start);
        const found = lookup(session, abs, ctx.user);
        if (found.error) errors.push(`find: '${start}': ${found.error}`);
        else visit(abs, start, 0);
    }
    return { out: lines(out), err: lines(errors), code: errors.length ? 1 : 0 };
};

const file = (args, ctx) => {
    if (args.length === 0) return fail("Usage: file FILE...");
    const out = args.map((arg) => {
        const abs = ctx.session.resolve(arg);
        const found = lookup(ctx.session, abs, ctx.user);
        if (found.error) return `${arg}: cannot open \`${arg}' (${found.error})`;
        const { node } = found;
        if (node.type === "dir") return `${arg}: directory`;
        if (!can(ctx.session, abs, node, 4, ctx.user)) return `${arg}: regular file, no read permission`;
        if (node.content === "") return `${arg}: empty`;
        if (node.content.startsWith("\u007fELF")) return `${arg}: ELF 64-bit LSB pie executable, x86-64, dynamically linked, stripped`;
        if (node.content.startsWith("#!")) return `${arg}: Bourne-Again shell script, ASCII text executable`;
        return `${arg}: ASCII text`;
    });
    return ok(lines(out));
};

// chmod 755 file / chmod +x file / chmod u+x,g-w file
const applyMode = (mode, spec) => {
    if (/^[0-7]{3,4}$/.test(spec)) return parseInt(spec, 8);
    let result = mode;
    for (const part of spec.split(",")) {
        const m = /^([ugoa]*)([+\-=])([rwxX]*)$/.exec(part);
        if (!m) return null;
        const who = m[1] === "" || m[1].includes("a") ? "ugo" : m[1];
        let bits = 0;
        for (const p of m[3]) bits |= p === "r" ? 4 : p === "w" ? 2 : 1;
        for (const w of who) {
            const shift = w === "u" ? 6 : w === "g" ? 3 : 0;
            if (m[2] === "+") result |= bits << shift;
            else if (m[2] === "-") result &= ~(bits << shift);
            else result = (result & ~(7 << shift)) | (bits << shift);
        }
    }
    return result;
};

const chmod = (args, ctx) => {
    const rest = args.filter((a) => a !== "-R" && a !== "-v");
    if (rest.length < 2) return fail("chmod: missing operand\nUsage: chmod MODE FILE   e.g. chmod +x script.sh");
    const [spec, ...files] = rest;
    const { session } = ctx;
    const errors = [];
    for (const target of files) {
        const abs = session.resolve(target);
        const found = lookup(session, abs, ctx.user);
        if (found.error) {
            errors.push(`chmod: cannot access '${target}': ${found.error}`);
            continue;
        }
        if (ctx.user !== "root" && found.node.owner !== ctx.user) {
            errors.push(`chmod: changing permissions of '${target}': Operation not permitted`);
            continue;
        }
        const next = applyMode(modeOf(session, abs, found.node), spec);
        if (next === null) return fail(`chmod: invalid mode: '${spec}'`);
        session.term.modes = { ...(session.term.modes || {}), [abs]: next };
        session.event({ type: "chmod", path: abs, mode: next, user: ctx.user });
    }
    return { out: "", err: lines(errors), code: errors.length ? 1 : 0 };
};

// Runs a file: ./script.sh, /opt/tool, bash script.sh
const runFile = (path, args, ctx, { needExec = true, shownAs = path } = {}) => {
    const { session } = ctx;
    const abs = session.resolve(path);
    const found = lookup(session, abs, ctx.user);
    if (found.error) return fail(`bash: ${shownAs}: ${found.error}`, 127);
    const { node } = found;
    if (node.type === "dir") return fail(`bash: ${shownAs}: Is a directory`, 126);
    if (needExec && !can(session, abs, node, 1, ctx.user)) return fail(`bash: ${shownAs}: Permission denied`, 126);
    if (!can(session, abs, node, 4, ctx.user)) return fail(`bash: ${shownAs}: Permission denied`, 126);
    session.event({ type: "exec", path: abs, user: ctx.user });
    if (typeof node.run === "function") {
        const out = node.run({ user: ctx.user, args, session, facts: session.machine.facts });
        return ok(out ? `${String(out).replace(/\n?$/, "\n")}` : "");
    }
    if (node.content.startsWith("\u007fELF")) return ok("");
    return ok("");
};

const shell = (name) => (args, ctx) => {
    if (args.length === 0) return ok("", `${name}: interactive shells can't be opened here. To run a script: ${name} script.sh\n`);
    if (args[0] === "-c") return fail(`${name}: -c isn't supported here. Type the command directly.`);
    return runFile(args[0], args.slice(1), ctx, { needExec: false, shownAs: `${name}: ${args[0]}` });
};

// ---------- users, system ----------

const whoami = (args, ctx) => ok(`${ctx.user}\n`);

const id = (args, ctx) => {
    const name = args[0] || ctx.user;
    const account = ctx.session.machine.accounts[name];
    if (!account) return fail(`id: '${name}': no such user`);
    const { gids } = ctx.session.machine;
    const groups = account.groups.map((g) => `${gids[g]}(${g})`).join(",");
    return ok(`uid=${account.uid}(${name}) gid=${gids[name]}(${name}) groups=${groups}\n`);
};

const hostname = (args, ctx) => ok(`${ctx.session.machine.hostname}\n`);

const uname = (args, ctx) => {
    const host = ctx.session.machine.hostname;
    if (args.includes("-a")) return ok(`Linux ${host} 5.15.0-112-generic #122-Ubuntu SMP x86_64 GNU/Linux\n`);
    if (args.includes("-r")) return ok("5.15.0-112-generic\n");
    if (args.includes("-n")) return ok(`${host}\n`);
    return ok("Linux\n");
};

const date = () => {
    const d = new Date();
    const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const two = (n) => String(n).padStart(2, "0");
    return ok(`${days[d.getUTCDay()]} ${months[d.getUTCMonth()]} ${two(d.getUTCDate())} ${two(d.getUTCHours())}:${two(d.getUTCMinutes())}:${two(d.getUTCSeconds())} UTC ${d.getUTCFullYear()}\n`);
};

const echo = (args) => {
    const noNewline = args[0] === "-n";
    const words = args.filter((a, i) => !(i === 0 && (a === "-n" || a === "-e")));
    return ok(`${words.join(" ")}${noNewline ? "" : "\n"}`);
};

const env = (args, ctx) => {
    const vars = ctx.session.env(ctx.user);
    return ok(lines(Object.entries(vars).map(([k, v]) => `${k}=${v}`)));
};

const printenv = (args, ctx) => {
    if (args.length === 0) return env(args, ctx);
    const vars = ctx.session.env(ctx.user);
    const found = args.filter((name) => vars[name] !== undefined).map((name) => vars[name]);
    return { out: lines(found), err: "", code: found.length === args.length ? 0 : 1 };
};

const which = (args, ctx) => {
    const out = [];
    for (const name of args) {
        if (ctx.session.vfs.get(`/usr/bin/${name}`)) out.push(`/usr/bin/${name}`);
    }
    return { out: lines(out), err: "", code: out.length === args.length ? 0 : 1 };
};

const BASE_PROCESSES = [
    { user: "root", pid: 1, cmd: "/sbin/init", tty: "?", start: "08:59", stat: "Ss" },
    { user: "root", pid: 412, cmd: "/usr/sbin/cron -f", tty: "?", start: "08:59", stat: "Ss" },
    { user: "syslog", pid: 433, cmd: "/usr/sbin/rsyslogd -n -iNONE", tty: "?", start: "08:59", stat: "Ssl" },
    { user: "root", pid: 598, cmd: "sshd: /usr/sbin/sshd -D [listener] 0 of 10-100 startups", tty: "?", start: "08:59", stat: "Ss" }
];

const ps = (args, ctx) => {
    const { session } = ctx;
    const login = session.machine.loginUser;
    const extra = session.machine.processes.map((p, i) => ({
        tty: "?", start: "09:02", stat: "S", ...p, pid: p.pid || 700 + i * 13
    }));
    const mine = [
        { user: login, pid: 1337, cmd: "-bash", tty: "pts/0", start: "09:14", stat: "Ss" },
        ...session.term.stack.map((s, i) => ({ user: i + 1 < session.term.stack.length ? session.term.stack[i + 1].user : session.term.user, pid: 1400 + i * 3, cmd: "bash", tty: "pts/0", start: "09:20", stat: "S" })),
        { user: ctx.user, pid: 1499, cmd: `ps ${args.join(" ")}`.trim(), tty: "pts/0", start: "09:21", stat: "R+" }
    ];
    const all = [...BASE_PROCESSES, ...extra, ...mine].sort((a, b) => a.pid - b.pid);
    const flags = args.join("").replace(/-/g, "");
    session.event({ type: "ps", all: /[aex]/.test(flags), user: ctx.user });

    if (flags.includes("e") && flags.includes("f")) {
        const head = "UID          PID    PPID  C STIME TTY          TIME CMD";
        return ok(lines([head, ...all.map((p) =>
            `${p.user.padEnd(8)} ${String(p.pid).padStart(7)} ${String(p.pid === 1 ? 0 : 1).padStart(7)}  0 ${p.start} ${p.tty.padEnd(8)} 00:00:00 ${p.cmd}`)]));
    }
    if (flags.includes("a") || flags.includes("x") || flags.includes("e")) {
        const head = "USER         PID %CPU %MEM    VSZ   RSS TTY      STAT START   TIME COMMAND";
        return ok(lines([head, ...all.map((p) =>
            `${p.user.padEnd(8)} ${String(p.pid).padStart(7)}  0.0  0.1  ${String(8000 + p.pid * 7).padStart(6)} ${String(4000 + p.pid).padStart(5)} ${p.tty.padEnd(8)} ${p.stat.padEnd(4)} ${p.start}   0:00 ${p.cmd}`)]));
    }
    const head = "    PID TTY          TIME CMD";
    return ok(lines([head, ...mine.map((p) => `${String(p.pid).padStart(7)} ${p.tty.padEnd(8)}     00:00:00 ${p.cmd.split(" ")[0].replace(/^-/, "")}`)]));
};

// Like bash: the saved ~/.bash_history first, then this session's commands
const history = (args, ctx) => {
    const { session } = ctx;
    const saved = `${session.home(ctx.user)}/.bash_history`;
    const node = session.vfs.get(saved);
    let earlier = [];
    if (node && node.type === "file" && can(session, saved, node, 4, ctx.user)) {
        earlier = splitLines(node.content);
        session.event({ type: "read", path: saved, user: ctx.user, via: "history" });
    }
    const mine = ctx.user === session.term.user ? session.term.hist || [] : [];
    return ok(lines([...earlier, ...mine].map((line, i) => `${String(i + 1).padStart(5)}  ${line}`)));
};

const readOnly = (name) => () =>
    fail(`${name}: this training machine is read-only. You can look around, but not change files.`);

const noEditor = (name) => () =>
    fail(`${name}: editors aren't available here. To read a file, use: cat FILE`);

// What `help` lists, and what `<command> --help` prints
const USAGE = {
    ls: ["ls [-a] [-l] [FOLDER]", "list files (-a: include hidden ones, -l: details)"],
    cd: ["cd [FOLDER]", "change folder (cd .. goes up, cd ~ goes home)"],
    pwd: ["pwd", "show the folder you're in"],
    cat: ["cat FILE...", "print a file"],
    head: ["head [-n N] FILE", "print the first lines of a file"],
    tail: ["tail [-n N] FILE", "print the last lines of a file"],
    grep: ["grep [-i] [-n] [-r] WORD [FILE...]", "find the lines that contain WORD"],
    find: ["find [FOLDER] [-name PATTERN] [-type f|d]", "search for files by name"],
    wc: ["wc [-l] FILE", "count lines, words and bytes"],
    sort: ["sort [-r] [-n] FILE", "sort lines"],
    uniq: ["uniq [-c] FILE", "drop repeated lines"],
    file: ["file FILE", "say what kind of file it is"],
    whoami: ["whoami", "show which user you are"],
    id: ["id [USER]", "show a user's id and groups"],
    su: ["su [-] [USER]", "switch user (root if no user is given)"],
    sudo: ["sudo COMMAND / sudo -l", "run a command as root / list what you may run"],
    chmod: ["chmod MODE FILE", "change permissions, e.g. chmod +x script.sh"],
    ps: ["ps [aux]", "list running processes"],
    env: ["env", "show environment variables"],
    echo: ["echo TEXT", "print text"],
    history: ["history", "show the commands you typed"],
    hostname: ["hostname", "show the machine's name"],
    uname: ["uname [-a]", "show system information"],
    which: ["which COMMAND", "show where a command lives"],
    searchsploit: ["searchsploit TERM...", "search a local Exploit-DB by product and version"],
    clear: ["clear", "clear the screen"],
    exit: ["exit", "leave a shell opened with su"]
};

const help = (args, ctx) => {
    const net = ctx && ctx.session.netUsage ? Object.values(ctx.session.netUsage) : [];
    const width = Math.max(...[...Object.values(USAGE), ...net].map(([u]) => u.length));
    return ok([
        "Commands you can use on this machine:",
        "",
        ...Object.values(USAGE).map(([usage, what]) => `  ${usage.padEnd(width)}  ${what}`),
        ...(net.length ? ["", "Network:", ...net.map(([usage, what]) => `  ${usage.padEnd(width)}  ${what}`)] : []),
        "",
        "Also: pipes (cat FILE | grep WORD), ; and &&, wildcards (*.txt), Tab to complete,",
        "Up/Down for earlier commands. Run ./script.sh to run a script."
    ].join("\n") + "\n");
};

const COMMANDS = {
    ls, cd, pwd, cat, head: headTail("head"), tail: headTail("tail"), wc, sort, uniq, grep, find, file, chmod,
    whoami, id, hostname, uname, date, echo, env, printenv, which, ps, history, help,
    searchsploit: (args) => searchsploit(args),
    bash: shell("bash"), sh: shell("sh"),
    less: cat, more: cat,
    ll: (args, ctx) => ls(["-alF", ...args], ctx),
    la: (args, ctx) => ls(["-A", ...args], ctx),
    touch: readOnly("touch"), mkdir: readOnly("mkdir"), rm: readOnly("rm"), rmdir: readOnly("rmdir"),
    mv: readOnly("mv"), cp: readOnly("cp"), ln: readOnly("ln"), chown: readOnly("chown"), tee: readOnly("tee"),
    passwd: () => fail("passwd: changing passwords is turned off on this training machine."),
    kill: () => fail("kill: Operation not permitted"),
    nano: noEditor("nano"), vi: noEditor("vi"), vim: noEditor("vim"), emacs: noEditor("emacs"),
    man: (args) => fail(`No manual pages on this machine. Try: ${args[0] || "help"} --help, or type help`)
};

// Windows habits -> the Linux command
const WINDOWS = { dir: "ls", cls: "clear", type: "cat", copy: "cp", del: "rm", move: "mv", ipconfig: "ip a", findstr: "grep", tasklist: "ps aux", "cd..": "cd .." };

module.exports = { COMMANDS, USAGE, WINDOWS, runFile, globToRegex, lines, ok, fail, normalize };
