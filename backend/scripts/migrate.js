// Brings the Postgres database up to date with the code.
//
//   npm run db:migrate            apply every pending migration
//   npm run db:migrate -- --status   list applied / pending, change nothing
//
// Safe to run any time: migrations already applied are skipped.

require("../config/env");
const { Client } = require("pg");
const { buildDatabaseUrl, describeDatabaseUrl } = require("../config/databaseUrl");
const { getStatus, migrate } = require("../database/migrator");
const { describePgError } = require("../services/healthService");

const main = async () => {
    // Same database as the app and Prisma (config/databaseUrl.js)
    const client = new Client({
        connectionString: buildDatabaseUrl(),
        connectionTimeoutMillis: 5000
    });

    try {
        await client.connect();
    } catch (error) {
        console.error(describePgError(error));
        process.exit(1);
    }

    try {
        if (process.argv.includes("--status")) {
            const { applied, pending } = await getStatus(client);
            applied.forEach((name) => console.log(`  ✓ ${name}`));
            pending.forEach((name) => console.log(`  … ${name} (pending)`));
            console.log(pending.length ? `${pending.length} pending. Run: npm run db:setup` : "Database is up to date.");
            return;
        }

        console.log(`Migrating ${describeDatabaseUrl()}`);
        const ran = await migrate(client);
        console.log(ran.length ? `Applied ${ran.length} migration(s). Database is up to date.` : "Database is up to date.");
    } catch (error) {
        console.error(`[SCHEMA] Migration failed, nothing from that file was kept: ${error.message}`);
        process.exitCode = 1;
    } finally {
        await client.end();
    }
};

main();
