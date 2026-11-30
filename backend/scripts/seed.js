// npm run db:seed — add the test accounts to the local database (see
// database/seed.js). Existing accounts are left as they are. Local only.

require("../config/env");
const { describeDatabaseUrl } = require("../config/databaseUrl");
const { seed, printAccounts } = require("../database/seed");
const { notLocalReason, connect, hasTables } = require("../database/devTools");

const main = async () => {
    console.log(`Database: ${describeDatabaseUrl()}`);
    const refuse = notLocalReason();
    if (refuse) {
        console.error(`Refusing to add test accounts: ${refuse}.`);
        process.exit(1);
    }

    const db = await connect();
    try {
        if (!(await hasTables(db))) {
            console.error("The database is empty. Run: npm run db:setup");
            process.exitCode = 1;
            return;
        }
        printAccounts(await seed(db));
    } catch (error) {
        console.error(error.message);
        process.exitCode = 1;
    } finally {
        await db.end();
    }
};

main();
