// The one Postgres connection string for the whole backend: the app's pg pool
// (config/db.js), Prisma (prisma/db.mjs, prisma.config.ts), `npm run db:migrate`,
// `npm run db:check` and `npm run doctor` all connect with it, so they can never
// end up on different databases.
//
// Built from DB_*; an explicit DATABASE_URL (e.g. a hosted database) wins.
// No side effects, so any script can require it.
const buildDatabaseUrl = (env = process.env) => {
    if (env.DATABASE_URL) {
        return env.DATABASE_URL;
    }

    const user = encodeURIComponent(env.DB_USER || "");
    const password = encodeURIComponent(env.DB_PASSWORD || "");
    return `postgresql://${user}:${password}@${env.DB_HOST || "localhost"}:${env.DB_PORT || 5432}/${env.DB_NAME || ""}`;
};

// "host:port/database" for log lines (no credentials)
const describeDatabaseUrl = (url = buildDatabaseUrl()) => {
    try {
        const u = new URL(url);
        return `${u.hostname}:${u.port || 5432}${u.pathname}`;
    } catch (_) {
        return "DATABASE_URL";
    }
};

module.exports = { buildDatabaseUrl, describeDatabaseUrl };
