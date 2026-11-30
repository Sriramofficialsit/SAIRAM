// Checks that the live PostgreSQL schema matches prisma/contract.prisma, using
// Prisma's own `prisma db verify --schema-only --strict`. Every column type,
// nullability, index, unique and check constraint must agree, in both
// directions (strict: nothing in the database that the contract doesn't know).
//
// Why: the schema is written down in two places (the numbered migrations in
// database/migrations/, prisma/contract.prisma). When they drift apart the ORM
// silently reads or writes the wrong thing. This check makes drift a loud,
// one-line error instead. Used by server.js at startup, `npm run db:check`,
// `npm run doctor` and the GitHub Actions workflow.
//
// Returns { ok, ran, message, issues: [readable line, ...] }. `ran: false` means
// the check itself couldn't run (not a drift finding). `warnOnly: true` means the
// only finding is extra elements in the database (the server warns, db:check fails).

const path = require("path");
const { execFile } = require("child_process");

const BACKEND_DIR = path.join(__dirname, "..");
const FIX_HINT =
    "Fix: run `npm run db:setup` (it applies new migrations, and offers to rebuild a local database that " +
    "still doesn't match). Changed the schema yourself? The migration and prisma/contract.prisma must agree, " +
    "then `npx prisma contract emit` (backend README → Changing the database schema)";

const prismaCli = () => {
    const pkgDir = path.dirname(require.resolve("prisma/package.json", { paths: [BACKEND_DIR] }));
    return path.join(pkgDir, require(path.join(pkgDir, "package.json")).bin.prisma);
};

const kindLabel = { column: "column", index: "index", unique: "unique constraint", check: "check constraint", foreignKey: "foreign key", primaryKey: "primary key" };

// One issue from `prisma db verify --json` as a readable line
const describeIssue = (issue) => {
    const parts = issue.path.slice(2); // drop "database", "public"
    const table = parts[0] || "?";
    const last = parts[parts.length - 1] || "";
    const [kind, name] = last.includes(":") ? last.split(/:(.*)/) : ["table", table];
    const where = kind === "table" ? `table ${table}` : `${table}.${name} (${kindLabel[kind] || kind})`;
    const { expected: e, actual: a } = issue;

    if (e && !a) return `${where}: in contract.prisma, missing in the database`;
    if (!e && a) return `${where}: in the database, missing in contract.prisma`;
    if (e && a) {
        const diffs = [];
        if (e.nativeType !== a.nativeType) diffs.push(`type: contract.prisma says ${e.nativeType}, the database has ${a.nativeType}`);
        if (e.nullable !== a.nullable) diffs.push(`nullable: contract.prisma says ${e.nullable}, the database has ${a.nullable}`);
        if (e.expression !== a.expression && (e.expression || a.expression)) diffs.push("definition differs");
        if (diffs.length === 0) diffs.push("differs");
        return `${where}: ${diffs.join("; ")}`;
    }
    return `${where}: differs`;
};

const checkContract = ({ timeoutMs = 60000 } = {}) =>
    new Promise((resolve) => {
        let cli;
        try {
            cli = prismaCli();
        } catch (error) {
            resolve({ ok: false, ran: false, issues: [], message: `[CONTRACT] Couldn't find the Prisma CLI (${error.message}). Run: npm install` });
            return;
        }

        execFile(
            process.execPath,
            [cli, "db", "verify", "--schema-only", "--strict", "--json"],
            { cwd: BACKEND_DIR, env: process.env, timeout: timeoutMs, maxBuffer: 20 * 1024 * 1024, windowsHide: true },
            (error, stdout) => {
                let result;
                try {
                    const lines = String(stdout).split("\n").filter((l) => l.trim().startsWith("{"));
                    const final = lines.map((l) => JSON.parse(l)).find((o) => o.kind === "result");
                    result = final && final.envelope && final.envelope.result;
                } catch (_) {
                    result = null;
                }

                if (result && result.ok) {
                    resolve({ ok: true, ran: true, issues: [], message: "Database matches prisma/contract.prisma" });
                    return;
                }

                const issues = (result && result.schema && result.schema.issues) || [];
                if (issues.length > 0) {
                    const lines = issues.map(describeIssue);
                    resolve({
                        ok: false,
                        ran: true,
                        issues: lines,
                        message: `[CONTRACT] The database and prisma/contract.prisma disagree (${lines.length}):\n  - ${lines.join("\n  - ")}\n${FIX_HINT}`
                    });
                    return;
                }

                // Something in the database that contract.prisma doesn't describe (e.g. a
                // table left over from older code): name it so it can be dropped
                const unclaimed = (result && Array.isArray(result.unclaimed) && result.unclaimed) || [];
                if (unclaimed.length > 0) {
                    // Extra elements don't break the app: the server only warns,
                    // db:check (and CI) still fail
                    resolve({
                        ok: false,
                        ran: true,
                        warnOnly: true,
                        issues: unclaimed.map((name) => `${name}: in the database, not in contract.prisma`),
                        message:
                            `[CONTRACT] The database has ${unclaimed.length} element(s) contract.prisma doesn't describe: ${unclaimed.join(", ")}\n` +
                            "Fix: left over from older code? `npm run db:setup` offers to rebuild a local database without it. " +
                            "If the app needs it, add it with a new migration and to prisma/contract.prisma"
                    });
                    return;
                }

                const why = (result && (result.summary || result.code)) || (error && error.message) || "no result";
                resolve({ ok: false, ran: false, issues: [], message: `[CONTRACT] Couldn't run the contract check (${why})` });
            }
        );
    });

module.exports = { checkContract, describeIssue };
