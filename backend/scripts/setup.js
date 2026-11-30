// npm run db:setup — the one database command to run after `git pull`.
//
//   empty database                    -> build it from the migrations, add test accounts
//   up to date / just needs migrations -> apply them
//   anything else (an older database the migrations can't bring up to date,
//   or one that doesn't match prisma/contract.prisma)
//                                      -> say what's wrong and offer to rebuild it
//                                         (local only, asks first, backs up first)
//
// Flags: --yes  rebuild without asking (local databases only)

require("../config/env");
const { describeDatabaseUrl } = require("../config/databaseUrl");
const { migrate } = require("../database/migrator");
const { checkContract } = require("../services/contractCheck");
const { seed, printAccounts } = require("../database/seed");
const { notLocalReason, connect, hasTables, confirm, backup, wipe } = require("../database/devTools");

const quiet = () => {};

const buildFresh = async (db) => {
    const ran = await migrate(db, { log: quiet });
    console.log(`  Built from ${ran.length} migration(s)`);
    printAccounts(await seed(db));
};

const finish = async () => {
    const contract = await checkContract();
    if (contract.ok) {
        console.log(`✅ ${contract.message}. Ready: npm run dev`);
        return true;
    }
    console.log(contract.message);
    return false;
};

const main = async () => {
    console.log(`Database: ${describeDatabaseUrl()}`);
    const db = await connect();

    try {
        if (!(await hasTables(db))) {
            console.log("Empty database: building it");
            await buildFresh(db);
            process.exitCode = (await finish()) ? 0 : 1;
            return;
        }

        // Existing database: try the normal update first
        let problem = null;
        try {
            const ran = await migrate(db);
            if (ran.length) console.log(`  Applied ${ran.length} migration(s)`);
        } catch (error) {
            await db.query("ROLLBACK").catch(() => {});
            problem = `[SCHEMA] A migration failed (nothing from it was kept): ${error.message}`;
        }

        if (!problem) {
            const contract = await checkContract();
            if (contract.ok) {
                console.log(`✅ ${contract.message}. Ready: npm run dev`);
                return;
            }
            if (!contract.ran) {
                // The check itself couldn't run (e.g. Prisma CLI missing): not a reason to rebuild
                console.warn(contract.message);
                return;
            }
            problem = contract.message;
        }

        console.log(`\n${problem}\n`);
        console.log("This database was built differently from what the migrations produce (usually an older local database).");

        const refuse = notLocalReason();
        if (refuse) {
            console.log(`Not offering to rebuild it: ${refuse}. Fix it with a migration instead.`);
            process.exitCode = 1;
            return;
        }

        const ok = await confirm("Rebuild it? Every table is deleted and re-created; local Postgres data is lost (a backup is saved first, MongoDB isn't touched).");
        if (!ok) {
            console.log("Left as it is. Rebuild later with: npm run db:reset");
            process.exitCode = 1;
            return;
        }

        const file = backup();
        if (file) console.log(`  Backup: ${file}`);
        await wipe(db);
        console.log("  Deleted every table");
        await buildFresh(db);
        process.exitCode = (await finish()) ? 0 : 1;
    } catch (error) {
        console.error(error.message);
        process.exitCode = 1;
    } finally {
        await db.end();
    }
};

main();
