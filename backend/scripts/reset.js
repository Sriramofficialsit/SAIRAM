// npm run db:reset — delete the local Postgres database's tables and build
// it again from the migrations, with the test accounts. Local only; asks
// first (or --yes) and saves a backup to backend/database/backups/ before deleting.
// MongoDB isn't touched.

require("../config/env");
const { describeDatabaseUrl } = require("../config/databaseUrl");
const { migrate } = require("../database/migrator");
const { checkContract } = require("../services/contractCheck");
const { seed, printAccounts } = require("../database/seed");
const { notLocalReason, connect, confirm, backup, wipe } = require("../database/devTools");

const main = async () => {
    console.log(`Database: ${describeDatabaseUrl()}`);
    const refuse = notLocalReason();
    if (refuse) {
        console.error(`Refusing to reset: ${refuse}.`);
        process.exit(1);
    }

    if (!(await confirm("Delete every table in this database and build it again? Local Postgres data is lost (a backup is saved first)."))) {
        console.log("Nothing changed.");
        process.exit(1);
    }

    const db = await connect();
    try {
        const file = backup();
        if (file) console.log(`  Backup: ${file}`);
        await wipe(db);
        const ran = await migrate(db, { log: () => {} });
        console.log(`  Built from ${ran.length} migration(s)`);
        printAccounts(await seed(db));
        const contract = await checkContract();
        console.log(contract.ok ? `✅ ${contract.message}` : contract.message);
        process.exitCode = contract.ok ? 0 : 1;
    } catch (error) {
        console.error(error.message);
        process.exitCode = 1;
    } finally {
        await db.end();
    }
};

main();
