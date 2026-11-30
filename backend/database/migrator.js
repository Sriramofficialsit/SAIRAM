// Applies database/migrations/*.sql in name order and records each one in
// the schema_migrations table, so every database can catch up with one
// command (`npm run db:migrate`) and the server can tell when it is behind.

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const MIGRATIONS_DIR = path.join(__dirname, "migrations");

// Databases set up before this runner existed have no schema_migrations
// table. For those, 000-004 count as applied when the column/table each one
// adds is already there, so they aren't run again (002 would clear pending
// logins and links a second time). Every later migration is always tracked.
const LEGACY_MARKERS = {
    // The full schema: a database that already has tables was built by the
    // former schema.sql, so it doesn't run again (001-007 update it instead)
    "000_baseline.sql":
        "SELECT to_regclass('public.users') IS NOT NULL AS ok",
    "001_sync_schema_constraints.sql":
        "SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'professionals' AND column_name = 'linkedin_profile'",
    "002_security_hardening.sql":
        "SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'login_otps' AND column_name = 'attempts'",
    "003_lab_progress.sql":
        "SELECT to_regclass('public.lab_progress') IS NOT NULL AS ok",
    "004_organizations.sql":
        "SELECT to_regclass('public.organizations') IS NOT NULL AS ok"
};

const listMigrationFiles = () =>
    fs.readdirSync(MIGRATIONS_DIR)
        // 005a_... sorts between 005_ and 006_, for a fix that must run before an
        // already-pushed migration (pushed files are never edited)
        .filter((name) => /^\d+[a-z]?_.+\.sql$/.test(name))
        .sort();

const sha256 = (text) => crypto.createHash("sha256").update(text).digest("hex");

// Line endings don't count: git on Windows checks files out with CRLF, so the
// same commit would otherwise give a different checksum on each machine.
const checksum = (sql) => sha256(sql.replace(/\r\n/g, "\n"));

const readMigration = (name) => {
    const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, name), "utf8");
    // Checksums recorded before line endings were ignored are still accepted
    const accepted = new Set([checksum(sql), sha256(sql), sha256(sql.replace(/\r?\n/g, "\r\n"))]);
    return { name, sql, checksum: checksum(sql), accepted };
};

const hasTrackingTable = async (db) => {
    const { rows } = await db.query("SELECT to_regclass('public.schema_migrations') IS NOT NULL AS ok");
    return rows[0].ok;
};

const legacyApplied = async (db, name) => {
    const marker = LEGACY_MARKERS[name];
    if (!marker) return false;

    const { rows } = await db.query(marker);
    return rows.length > 0 && rows[0].ok !== false;
};

// { tracked, applied: [names], pending: [names] } without changing anything.
// db is a pg Pool or Client.
const getStatus = async (db) => {
    const files = listMigrationFiles();
    const tracked = await hasTrackingTable(db);
    const applied = new Set();

    if (tracked) {
        const { rows } = await db.query("SELECT filename FROM public.schema_migrations");
        rows.forEach((row) => applied.add(row.filename));
    }

    // Legacy files still count via their marker until they are recorded
    for (const name of Object.keys(LEGACY_MARKERS)) {
        if (!applied.has(name) && files.includes(name) && await legacyApplied(db, name)) {
            applied.add(name);
        }
    }

    return {
        tracked,
        applied: files.filter((name) => applied.has(name)),
        pending: files.filter((name) => !applied.has(name))
    };
};

// Runs every pending migration in order. Each file has its own
// BEGIN/COMMIT and is safe to re-run, so a crash between running a file
// and recording it is harmless. Returns the names that ran.
// db must be a single pg Client (not a Pool), so a failed file's ROLLBACK
// reaches the same connection.
const migrate = async (db, { log = console.log } = {}) => {
    await db.query(`
        CREATE TABLE IF NOT EXISTS public.schema_migrations (
            filename   TEXT PRIMARY KEY,
            checksum   TEXT NOT NULL,
            applied_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
        )
    `);

    const files = listMigrationFiles();
    const { rows } = await db.query("SELECT filename, checksum FROM public.schema_migrations");
    const recorded = new Map(rows.map((row) => [row.filename, row.checksum]));
    const ran = [];

    for (const name of files) {
        const migration = readMigration(name);

        if (recorded.has(name)) {
            if (!migration.accepted.has(recorded.get(name))) {
                log(`  ! ${name} changed after it was applied (add a new migration instead of editing old ones)`);
            }
            continue;
        }

        if (await legacyApplied(db, name)) {
            await db.query(
                "INSERT INTO public.schema_migrations (filename, checksum) VALUES ($1, $2) ON CONFLICT DO NOTHING",
                [name, migration.checksum]
            );
            log(`  = ${name} (already in the database, recorded)`);
            continue;
        }

        log(`  > ${name}`);
        try {
            await db.query(migration.sql);
        } catch (error) {
            // The file's own transaction is now aborted; end it so the
            // connection is usable again, and nothing from the file is kept
            await db.query("ROLLBACK").catch(() => {});
            error.message = `${name}: ${error.message}`;
            throw error;
        }
        await db.query(
            "INSERT INTO public.schema_migrations (filename, checksum) VALUES ($1, $2) ON CONFLICT DO NOTHING",
            [name, migration.checksum]
        );
        ran.push(name);
    }

    return ran;
};

module.exports = {
    listMigrationFiles,
    getStatus,
    migrate
};
