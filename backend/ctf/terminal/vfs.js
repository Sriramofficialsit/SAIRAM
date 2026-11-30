// The fake file system of a terminal challenge. Built from the challenge's
// machine definition (sim/machine.js) on every request, so it's never stored;
// only what the learner changed (chmod) lives in their progress state.
//
// Node: { type: "file" | "dir", owner, group, mode, content, run, mtime }
//   content  file text (string)
//   run      optional (ctx, args) => output, for "executable" files
//            (scripts the learner can run with ./name)

const DEFAULT_MTIME = "Nov 20 09:14";

const normalize = (input) => {
    const parts = [];
    for (const part of String(input).split("/")) {
        if (part === "" || part === ".") continue;
        if (part === "..") parts.pop();
        else parts.push(part);
    }
    return `/${parts.join("/")}`;
};

const dirname = (abs) => (abs === "/" ? "/" : normalize(`${abs}/..`));
const basename = (abs) => (abs === "/" ? "/" : abs.slice(abs.lastIndexOf("/") + 1));
const join = (dir, name) => (dir === "/" ? `/${name}` : `${dir}/${name}`);

class Vfs {
    constructor() {
        this.nodes = new Map();
        this.children = new Map();
        this.addDir("/", { owner: "root", mode: 0o755 });
    }

    // Adds a node, creating missing parent folders (755, owned like the node)
    add(path, node) {
        const abs = normalize(path);
        if (abs !== "/") {
            const parent = dirname(abs);
            if (!this.nodes.has(parent)) {
                this.addDir(parent, { owner: node.owner || "root", group: node.group, mode: 0o755 });
            }
            this.children.get(parent).add(basename(abs));
        }
        const owner = node.owner || "root";
        const full = {
            type: node.type,
            owner,
            group: node.group || owner,
            mode: node.mode,
            content: node.content || "",
            run: node.run || null,
            mtime: node.mtime || DEFAULT_MTIME
        };
        // Defining a folder twice (default home + the challenge's) merges them
        const existing = this.nodes.get(abs);
        if (existing && existing.type === "dir" && full.type === "dir") {
            Object.assign(existing, { owner: full.owner, group: full.group, mode: full.mode, mtime: full.mtime });
            return existing;
        }
        this.nodes.set(abs, full);
        if (full.type === "dir" && !this.children.has(abs)) {
            this.children.set(abs, new Set());
        }
        return full;
    }

    addDir(path, node = {}) {
        return this.add(path, { mode: 0o755, ...node, type: "dir" });
    }

    addFile(path, node = {}) {
        return this.add(path, { mode: 0o644, ...node, type: "file" });
    }

    get(abs) {
        return this.nodes.get(abs) || null;
    }

    list(abs) {
        return [...(this.children.get(abs) || [])].sort((a, b) => a.localeCompare(b));
    }
}

// ---------- permissions ----------

// The mode in effect: the learner's chmod (state) wins over the definition
const modeOf = (session, abs, node) => {
    const changed = session.term.modes && session.term.modes[abs];
    return typeof changed === "number" ? changed : node.mode;
};

// bit: 4 read, 2 write, 1 execute
const can = (session, abs, node, bit, user = session.user) => {
    const mode = modeOf(session, abs, node);
    if (user === "root") {
        // root reads and writes anything; executes a file only if some x bit is set
        return bit !== 1 || node.type === "dir" || (mode & 0o111) !== 0;
    }
    const groups = session.groupsOf(user);
    if (node.owner === user) return ((mode >> 6) & bit) !== 0;
    if (groups.includes(node.group)) return ((mode >> 3) & bit) !== 0;
    return (mode & bit) !== 0;
};

// Follows a path the way the kernel does: every folder on the way needs x.
// -> { node, abs } or { error: "No such file or directory" | "Permission denied" | "Not a directory" }
const lookup = (session, abs, user = session.user) => {
    const parts = abs.split("/").filter(Boolean);
    let current = "/";
    for (let i = 0; i < parts.length; i += 1) {
        const dir = session.vfs.get(current);
        if (!dir) return { error: "No such file or directory" };
        if (dir.type !== "dir") return { error: "Not a directory" };
        if (!can(session, current, dir, 1, user)) return { error: "Permission denied" };
        current = join(current, parts[i]);
    }
    const node = session.vfs.get(current);
    return node ? { node, abs: current } : { error: "No such file or directory" };
};

const modeString = (node, mode) => {
    const bits = ["r", "w", "x"];
    let out = node.type === "dir" ? "d" : "-";
    for (let shift = 6; shift >= 0; shift -= 3) {
        for (let i = 0; i < 3; i += 1) {
            out += (mode >> shift) & (4 >> i) ? bits[i] : "-";
        }
    }
    if (mode & 0o1000) out = `${out.slice(0, 9)}${out[9] === "x" ? "t" : "T"}`;
    return out;
};

module.exports = { Vfs, normalize, dirname, basename, join, can, lookup, modeOf, modeString };
