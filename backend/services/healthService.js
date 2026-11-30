// Checks used at startup (server.js), by GET /api/health and by
// `npm run doctor`. Each returns { ok, message }; messages start with a
// category prefix ([DATABASE], [SCHEMA], [MONGO], [EMAIL]) and say how to
// fix the problem.

const { getStatus } = require("../database/migrator");

const pgTarget = () => `${process.env.DB_HOST || "localhost"}:${process.env.DB_PORT || 5432}`;

// Turns a pg error into one readable line
const describePgError = (error) => {
    const code = error.code || "";

    if (["ECONNREFUSED", "ENOTFOUND", "ETIMEDOUT", "EHOSTUNREACH"].includes(code) ||
        /timeout|terminated/i.test(error.message || "")) {
        return `[DATABASE] Postgres not reachable on ${pgTarget()}. Start it with: docker compose up -d (Docker Desktop must be running)`;
    }
    if (code === "28P01" || code === "28000") {
        return `[DATABASE] Wrong Postgres user or password. DB_PASSWORD in backend/.env must match the password the Docker volume was created with (see backend README, Troubleshooting)`;
    }
    if (code === "3D000") {
        return `[DATABASE] Database ${process.env.DB_NAME} doesn't exist on ${pgTarget()}. Check DB_NAME in backend/.env`;
    }
    if (code === "42P01" || code === "42703") {
        return `[SCHEMA] Database is behind the code (${error.message}). Run: npm run db:setup`;
    }

    return `[DATABASE] ${error.message || code}`;
};

const checkPostgres = async (pool) => {
    try {
        await pool.query("SELECT 1");
        return { ok: true, message: `Postgres reachable on ${pgTarget()}` };
    } catch (error) {
        return { ok: false, message: describePgError(error) };
    }
};

const checkSchema = async (pool) => {
    try {
        const { pending } = await getStatus(pool);

        if (pending.length > 0) {
            return {
                ok: false,
                message: `[SCHEMA] Database is behind the code (not applied: ${pending.join(", ")}). Run: npm run db:setup`
            };
        }

        return { ok: true, message: "All migrations applied" };
    } catch (error) {
        return { ok: false, message: describePgError(error) };
    }
};

const mongoTarget = () =>
    process.env.MONGODB_URI
        ? "MONGODB_URI"
        : `${process.env.MONGO_HOST || "127.0.0.1"}:${process.env.MONGO_PORT || 27017}`;

// Mongo errors: container down vs. wrong credentials
const describeMongoError = (error) => {
    const text = `${error.message || ""} ${error.cause?.message || ""}`;

    if (error.code === 18 || /auth(entication)? failed/i.test(text)) {
        return "[MONGO] MongoDB rejected the login. MONGO_APP_USER / MONGO_APP_PASSWORD in backend/.env differ from the ones the mongo_data volume was created with (see backend README, Troubleshooting)";
    }
    if (/ECONNREFUSED|Server selection timed out|getaddrinfo|ETIMEDOUT/i.test(text)) {
        return `[MONGO] MongoDB not reachable on ${mongoTarget()}. Start it with: docker compose up -d (docker ps should show the mongo container as healthy)`;
    }

    return `[MONGO] ${error.message}`;
};

const checkMongo = async (database) => {
    try {
        await database.command({ ping: 1 });
        return { ok: true, message: `MongoDB reachable on ${mongoTarget()}` };
    } catch (error) {
        return { ok: false, message: describeMongoError(error) };
    }
};

// Logging in to Gmail takes a moment, so the result is cached
const EMAIL_CHECK_TTL = 10 * 60 * 1000;
let emailCache = null;

const checkEmail = async (verifyTransport, { force = false } = {}) => {
    if (!force && emailCache && Date.now() - emailCache.at < EMAIL_CHECK_TTL) {
        return emailCache.result;
    }

    let result;

    if (!process.env.SMTP_USER || !process.env.SMTP_PASS) {
        result = { ok: false, message: "[EMAIL] SMTP_USER / SMTP_PASS not set, so OTP and verification emails won't send" };
    } else {
        try {
            await Promise.race([
                verifyTransport(),
                new Promise((_, reject) => setTimeout(() => reject(Object.assign(new Error("timed out"), { code: "TIMEOUT" })), 20000))
            ]);
            result = { ok: true, message: `Gmail login works for ${process.env.SMTP_USER}` };
        } catch (error) {
            const unreachable = ["TIMEOUT", "ETIMEDOUT", "ECONNECTION", "EDNS", "ESOCKET"].includes(error.code);
            result = {
                ok: false,
                message: unreachable
                    ? `[EMAIL] Couldn't reach Gmail's SMTP server (${error.code}), so emails may not send. Check the internet connection or firewall`
                    : `[EMAIL] Gmail login failed (${error.code || error.message}), so OTP and verification emails won't send. Check SMTP_USER / SMTP_PASS (Gmail app password) in backend/.env`
            };
        }
    }

    emailCache = { at: Date.now(), result };
    return result;
};

module.exports = {
    describePgError,
    describeMongoError,
    checkPostgres,
    checkSchema,
    checkMongo,
    checkEmail
};
