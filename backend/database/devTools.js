// Helpers for the local-development database commands (db:setup, db:reset,
// db:seed). Everything that deletes data refuses to run unless the database
// is on this machine and NODE_ENV isn't "production".

const fs = require("fs");
const path = require("path");
const readline = require("readline");
const { execFileSync } = require("child_process");
const { Client } = require("pg");
const { buildDatabaseUrl, describeDatabaseUrl } = require("../config/databaseUrl");
const { describePgError } = require("../services/healthService");

const BACKUP_DIR = path.join(__dirname, "backups"); // gitignored
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

const isLocalDatabase = (url = buildDatabaseUrl()) => {
    try {
        return LOCAL_HOSTS.has(new URL(url).hostname) && process.env.NODE_ENV !== "production";
    } catch (_) {
        return false;
    }
};

// Why a destructive command refuses to run here, or null when it may
const notLocalReason = () =>
    process.env.NODE_ENV === "production"
        ? "NODE_ENV is production"
        : !isLocalDatabase()
            ? `the database (${describeDatabaseUrl()}) isn't on this machine`
            : null;

// Connected pg Client, or exits with a readable reason
const connect = async () => {
    const client = new Client({ connectionString: buildDatabaseUrl(), connectionTimeoutMillis: 5000 });
    try {
        await client.connect();
        return client;
    } catch (error) {
        console.error(describePgError(error));
        process.exit(1);
    }
};

const hasTables = async (db) => {
    const { rows } = await db.query("SELECT to_regclass('public.users') IS NOT NULL AS ok");
    return rows[0].ok;
};

// y/N question. Without a terminal (CI, piped input) the answer is no,
// unless --yes was passed.
const confirm = async (question) => {
    if (process.argv.includes("--yes") || process.argv.includes("-y")) return true;
    if (!process.stdin.isTTY) {
        console.log(`${question} (no terminal to ask in; pass --yes to agree)`);
        return false;
    }
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    const answer = await new Promise((resolve) => rl.question(`${question} (y/N) `, resolve));
    rl.close();
    return /^y(es)?$/i.test(answer.trim());
};

// pg_dump of the database into backend/database/backups/ (gitignored), via the
// Postgres container. Returns the file path, or null if it couldn't be made.
const backup = () => {
    const container = process.env.DB_CONTAINER || "cybersecurity-postgres";
    try {
        const sql = execFileSync(
            "docker",
            ["exec", container, "pg_dump", "-U", process.env.DB_USER, "-d", process.env.DB_NAME],
            { maxBuffer: 512 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"] }
        );
        fs.mkdirSync(BACKUP_DIR, { recursive: true });
        const file = path.join(BACKUP_DIR, `${process.env.DB_NAME}-${new Date().toISOString().replace(/[:.]/g, "-")}.sql`);
        fs.writeFileSync(file, sql);
        return file;
    } catch (error) {
        console.warn(`  ! Couldn't make a backup (${(error.stderr || error.message).toString().trim().split("\n")[0]})`);
        return null;
    }
};

// Deletes every table, index and constraint in the database (drops and
// re-creates the public schema). Callers check notLocalReason() first.
const wipe = async (db) => {
    await db.query(`
        DROP SCHEMA public CASCADE;
        CREATE SCHEMA public AUTHORIZATION pg_database_owner;
        GRANT USAGE ON SCHEMA public TO PUBLIC;
    `);
};

module.exports = { isLocalDatabase, notLocalReason, connect, hasTables, confirm, backup, wipe, BACKUP_DIR };
