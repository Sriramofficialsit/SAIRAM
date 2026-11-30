// npm run db:check
// Checks that the database matches prisma/contract.prisma (column types,
// nullability, indexes, unique and check constraints). Exit code 0 = match,
// 1 = drift found, 2 = the check couldn't run. See services/contractCheck.js.

// Loads .env, checks it, and sets DATABASE_URL (built from DB_*)
require("../config/env");
const { checkContract } = require("../services/contractCheck");

checkContract().then((result) => {
    const target = process.env.DATABASE_URL
        ? process.env.DATABASE_URL.replace(/\/\/[^@]*@/, "//****@")
        : "DATABASE_URL";
    console.log(`Checking ${target} against prisma/contract.prisma`);
    console.log(result.ok ? `✅ ${result.message}` : result.message);
    process.exit(result.ok ? 0 : result.ran ? 1 : 2);
});
