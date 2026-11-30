// Loads .env and checks required settings before anything else
const { PORT, FRONTEND_URL, CORS_ORIGINS, CORS_ALLOWED, TRUST_PROXY } = require("./config/env");

const express = require("express");
const cors = require("cors");
const helmet = require("helmet");

const authRoutes = require("./routes/authRoutes");
const userRoutes = require("./routes/userRoutes");
const adminRoutes = require("./routes/adminRoutes");
const initializeDatabase = require("./database/collegeDB");
const collegeRoutes = require("./routes/collegeRoutes");
const learnRoutes = require("./routes/learnRoutes");
const certificateRoutes = require("./routes/certificateRoutes");
const communityRoutes = require("./routes/communityRoutes");
const chatRoutes = require("./routes/chatRoutes");
const ctfRoutes = require("./routes/ctfRoutes");
const dashboardRoutes = require("./routes/dashboardRoutes");
const leaderboardRoutes = require("./routes/leaderboardRoutes");
const profileRoutes = require("./routes/profileRoutes");
const { connectMongo, getMongo, closeMongo } = require("./config/mongodb");
const { ensureLearnIndexes } = require("./services/learnProgressService");
const { ensureCertificateIndexes } = require("./services/certificateService");
const { ensureCommunityIndexes } = require("./services/communityService");
const { ensureChatIndexes } = require("./services/chatService");
const { ensureAchievementIndexes } = require("./services/profileService");
const { ensureModerationIndexes } = require("./services/chatModerationService");
const { ensureIntegrityIndexes } = require("./services/ctfIntegrityService");
const { initRealtime, closeAllStreams } = require("./services/realtime");
const { startCleanupJob } = require("./services/cleanupService");
const { requireStringFields } = require("./Middleware/validateInput");
const pool = require("./config/db");
const { verifyTransport } = require("./services/emailService");
const {
    describePgError,
    describeMongoError,
    checkPostgres,
    checkSchema,
    checkMongo,
    checkEmail
} = require("./services/healthService");
const { checkContract } = require("./services/contractCheck");


const app = express();

// Behind a reverse proxy, use its X-Forwarded-For so rate limits
// apply to the real client IP
app.set("trust proxy", TRUST_PROXY);

// Security headers (HSTS, nosniff, frame options, CSP, ...) and no
// X-Powered-By. The confirm pages POST a form and then redirect to the
// frontend, so the frontend must be allowed as a form target.
app.use(helmet({
    contentSecurityPolicy: {
        directives: {
            formAction: ["'self'", FRONTEND_URL],
            // Would turn the confirm pages' form POST into https on a
            // plain-http dev server; HSTS already covers https deployments
            upgradeInsecureRequests: null
        }
    }
}));

// Only the frontend may call the API from a browser. credentials lets it
// send the httpOnly session cookie; X-CSRF-Protection is the anti-CSRF
// header (see utils/sessionCookie.js).
app.use(cors({
    // CORS_ORIGINS, plus private-network addresses in development (config/env.js)
    origin: CORS_ALLOWED,
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
    allowedHeaders: ["Content-Type", "Authorization", "X-CSRF-Protection"]
}));

// Certificate design uploads (a JPEG data URL, up to 2.5 MB) get their own
// larger limit; express.json skips bodies already parsed, so every other
// route keeps the 100 KB limit below. Admin auth still runs on the route.
const TEMPLATE_UPLOAD_PATH = /^\/api\/admin\/ctf\/events\/[^/]+\/certificate-template(\/preview)?$/;
app.use(TEMPLATE_UPLOAD_PATH, express.json({ limit: "3600kb" }));
app.use(express.json({ limit: "100kb" }));
// Confirm pages (email links) submit a plain HTML form
app.use(express.urlencoded({ extended: false, limit: "10kb" }));
app.use(requireStringFields);

app.use("/api/auth", authRoutes);
app.use("/api/user", userRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/colleges", collegeRoutes);
app.use("/api/learn", learnRoutes);
app.use("/api/certificates", certificateRoutes);
app.use("/api/community", communityRoutes);
app.use("/api/chat", chatRoutes);
app.use("/api/ctf", ctfRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/leaderboard", leaderboardRoutes);
app.use("/api/profile", profileRoutes);


app.get("/", (req, res) => {
    res.json({
        message: "Cybersecurity Learning Platform Backend is running"
    });
});

// What's working and what isn't (Postgres, schema, MongoDB, email).
// 200 when everything is fine, 503 otherwise. In production only the
// ok flags are returned, not the messages (they name hosts and users).
app.get("/api/health", async (req, res) => {
    let mongo;
    try {
        mongo = await checkMongo(getMongo());
    } catch (error) {
        mongo = { ok: false, message: describeMongoError(error) };
    }

    const checks = {
        postgres: await checkPostgres(pool),
        schema: await checkSchema(pool),
        mongo,
        email: await checkEmail(verifyTransport)
    };
    const ok = Object.values(checks).every((check) => check.ok);

    if (process.env.NODE_ENV === "production") {
        for (const check of Object.values(checks)) {
            delete check.message;
        }
    }

    res.set("Cache-Control", "no-store");
    res.status(ok ? 200 : 503).json({ ok, checks });
});

// Unknown routes
app.use((req, res) => {
    res.status(404).json({
        message: "Not found"
    });
});

// Errors (invalid JSON, body too large, unexpected failures) as JSON
// instead of Express's HTML error page
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
    if (err.type === "entity.parse.failed") {
        return res.status(400).json({ message: "Invalid JSON body" });
    }

    if (err.type === "entity.too.large") {
        return res.status(413).json({ message: "Request body is too large" });
    }

    console.error("Unhandled error:", err);

    // Name the category so the frontend can show something more useful
    // than "Something went wrong"
    const described = typeof err.code === "string" ? describePgError(err) : "";

    if (described.startsWith("[SCHEMA]")) {
        return res.status(500).json({ message: "The database is behind the code. Run: npm run db:setup", code: "SCHEMA_OUTDATED" });
    }

    if (/^\[DATABASE\] (Postgres not reachable|Wrong Postgres|Database .* doesn't exist)/.test(described)) {
        return res.status(503).json({ message: "The database is unavailable. See the backend terminal.", code: "DATABASE_UNAVAILABLE" });
    }

    return res.status(err.status || 500).json({
        message: "Server error",
        code: "SERVER_ERROR"
    });
});


// Print one readable line and stop, instead of starting half broken
const fail = (message) => {
    console.error(message);
    process.exit(1);
};

const start = async () => {
    // Postgres reachable, and its schema up to date with the code
    const postgres = await checkPostgres(pool);
    if (!postgres.ok) fail(postgres.message);

    const schema = await checkSchema(pool);
    if (!schema.ok) fail(schema.message);

    // The database must match prisma/contract.prisma (types, nullability,
    // indexes, constraints). Runs in the background while Mongo connects.
    const contractCheck = checkContract();

    // Finish DB setup before accepting requests
    await initializeDatabase();

    try {
        await connectMongo();
        await ensureLearnIndexes();
        await ensureCertificateIndexes();
        await ensureCommunityIndexes();
        await ensureChatIndexes();
        await ensureAchievementIndexes();
        await ensureModerationIndexes();
        await ensureIntegrityIndexes();
        await require("./services/certificateTemplateService").ensureTemplateIndexes();
    } catch (error) {
        fail(describeMongoError(error));
    }

    const contract = await contractCheck;
    if (!contract.ok) {
        // Drift stops the server; extra elements, or a check that couldn't run, only warn
        if (contract.ran && !contract.warnOnly) fail(contract.message);
        console.warn(contract.message);
    }

    // Email problems don't stop the API, but say so up front
    checkEmail(verifyTransport, { force: true }).then((email) => {
        if (!email.ok) console.warn(email.message);
    });

    // Under pm2 cluster mode every process would run the hourly cleanup;
    // one is enough (pm2 numbers its processes 0, 1, 2...)
    if ((process.env.NODE_APP_INSTANCE || "0") === "0") {
        startCleanupJob();
    }

    // Chat events go through Redis when REDIS_URL is set (several instances)
    try {
        await initRealtime();
    } catch (error) {
        // With REDIS_URL set, the rate limiters depend on Redis too, and several
        // processes would miss each other's chat events: stop instead of
        // running half broken. (Without REDIS_URL everything stays in memory.)
        fail(
            `[REDIS] Can't reach Redis at ${process.env.REDIS_URL} (${error.message}). ` +
            "Start it with: docker compose --profile cluster up -d (or remove REDIS_URL from backend/.env to run one process without it)"
        );
    }

    // Express 5 also calls this callback when listening fails, with the error
    const server = app.listen(PORT, (error) => {
        if (error) return; // reported by the "error" handler below
        console.log(`Server running on http://localhost:${PORT}`);
    });

    server.on("error", (error) => {
        if (error.code === "EADDRINUSE") {
            fail(
                `[PORT] ${PORT} is in use, another backend is already running. Close it, or find it with: ` +
                `Get-NetTCPConnection -LocalPort ${PORT} -State Listen (then Stop-Process -Id <pid>)`
            );
        }
        fail(`[PORT] Could not listen on ${PORT}: ${error.message}`);
    });

    // Finish in-flight requests and close DB connections on shutdown
    const shutdown = (signal) => {
        console.log(`${signal} received, shutting down`);
        // Open chat streams would otherwise keep server.close() waiting
        closeAllStreams();
        server.close(() => {
            closeMongo().finally(() => process.exit(0));
        });
        setTimeout(() => process.exit(1), 10000).unref();
    };

    process.on("SIGTERM", () => shutdown("SIGTERM"));
    process.on("SIGINT", () => shutdown("SIGINT"));
    // pm2 on Windows has no signals; it sends this message instead
    process.on("message", (message) => {
        if (message === "shutdown") shutdown("pm2 shutdown");
    });
};

start();
