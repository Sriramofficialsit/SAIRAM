// Silence dotenv's tips here and in modules that import "dotenv/config"
process.env.DOTENV_CONFIG_QUIET = "true";
require("dotenv").config({ quiet: true });

// ---------------------------------------------------------------
// Check every setting before anything else runs, and exit with one
// readable line per problem instead of a stack trace later on.
// ---------------------------------------------------------------

const PLACEHOLDERS = [/^change-me/i, /^your-app-password$/i, /^you@example\.com$/i];
const isPlaceholder = (value) => PLACEHOLDERS.some((re) => re.test(value));

const checkEnv = (env = process.env) => {
    const errors = [];
    const warnings = [];

    const required = (name, hint) => {
        const value = (env[name] || "").trim();
        if (!value) {
            errors.push(`${name} is not set. ${hint}`);
        } else if (isPlaceholder(value)) {
            errors.push(`${name} is still the placeholder from .env.example. ${hint}`);
        }
    };

    // PostgreSQL: DB_* is the single source (DATABASE_URL is built from it)
    for (const name of ["DB_HOST", "DB_PORT", "DB_USER", "DB_PASSWORD", "DB_NAME"]) {
        required(name, "Set it in backend/.env");
    }

    // MongoDB: a full URI, or the parts docker-compose.yml also uses
    if (!env.MONGODB_URI) {
        for (const name of ["MONGO_DB", "MONGO_APP_USER", "MONGO_APP_PASSWORD"]) {
            required(name, "Set it (or MONGODB_URI) in backend/.env");
        }
    }

    // Anyone who knows the JWT secret can sign tokens for any user or admin
    const jwt = env.JWT_SECRET || "";
    if (jwt.length < 32 || isPlaceholder(jwt)) {
        errors.push(
            "JWT_SECRET must be a random value of at least 32 characters. Generate one with: " +
            "node -e \"console.log(require('crypto').randomBytes(64).toString('hex'))\""
        );
    }

    // Signs per-learner CTF flags; anyone who knows it can compute every flag
    const ctf = env.CTF_FLAG_SECRET || "";
    if (ctf.length < 32 || isPlaceholder(ctf)) {
        errors.push(
            "CTF_FLAG_SECRET must be a random value of at least 32 characters (CTF Arena flags). Generate one with: " +
            "node -e \"console.log(require('crypto').randomBytes(48).toString('hex'))\""
        );
    }

    // Several processes (npm run cluster) keep chat streams, online status and
    // rate-limit counters per process unless they share them through Redis
    if (Number(env.API_INSTANCES) > 1 && !(env.REDIS_URL || "").trim()) {
        errors.push(
            `REDIS_URL is not set, but API_INSTANCES is ${env.API_INSTANCES}. Several processes need Redis to share ` +
            "chat events, online status and rate limits. Start it with: docker compose --profile cluster up -d, " +
            "then set REDIS_URL=redis://localhost:6380 in backend/.env"
        );
    }

    // Production must not run on the development secrets committed in
    // backend/.env: anyone with repo access could forge logins (JWT_SECRET),
    // compute every CTF flag (CTF_FLAG_SECRET) or reach the databases.
    if (env.NODE_ENV === "production") {
        let committed = {};
        try {
            const path = require("path");
            committed = require("dotenv").parse(require("fs").readFileSync(path.join(__dirname, "..", ".env")));
        } catch {
            // no committed .env next to the code: nothing to compare against
        }
        for (const name of ["JWT_SECRET", "CTF_FLAG_SECRET", "DB_PASSWORD", "MONGO_APP_PASSWORD", "MONGO_ROOT_PASSWORD", "SMTP_PASS"]) {
            if (committed[name] && env[name] === committed[name]) {
                errors.push(
                    `${name} is the development value committed in backend/.env. Set a different one in the production env file ` +
                    "(CYBERTHULIR_ENV_FILE, see ecosystem.config.js)"
                );
            }
        }
        if (!(env.TRUST_PROXY || "").trim()) {
            warnings.push("TRUST_PROXY is not set. Behind a reverse proxy (nginx, a load balancer) set it to the number of proxies, or rate limits will treat every user as one client");
        }
    }

    // Email is needed for OTPs and links, but the API can run without it
    for (const name of ["SMTP_USER", "SMTP_PASS"]) {
        const value = (env[name] || "").trim();
        if (!value || isPlaceholder(value)) {
            warnings.push(`${name} is not set, so OTP and verification emails won't send`);
        }
    }

    return { errors, warnings };
};

// Postgres URL for everything (see config/databaseUrl.js)
const { buildDatabaseUrl } = require("./databaseUrl");

// Scripts like `npm run doctor` load this file only to reuse the checks
if (!process.env.CT_SKIP_ENV_CHECK) {
    const { errors, warnings } = checkEnv();

    for (const warning of warnings) {
        console.warn(`${warning.startsWith("SMTP_") ? "[EMAIL]" : "[CONFIG]"} ${warning}`);
    }

    if (errors.length > 0) {
        for (const error of errors) {
            console.error(`[CONFIG] ${error}`);
        }
        console.error("[CONFIG] Fix backend/.env (see .env.example), then restart.");
        process.exit(1);
    }
}

process.env.DATABASE_URL = buildDatabaseUrl();

const JWT_SECRET = process.env.JWT_SECRET || "";

const PORT = Number(process.env.PORT) || 5001;

const stripSlash = (url) => url.replace(/\/+$/, "");

const FRONTEND_URL = stripSlash(
    process.env.FRONTEND_URL || "http://localhost:10300"
);

const BACKEND_URL = stripSlash(
    process.env.BACKEND_URL || `http://localhost:${PORT}`
);

// Origins allowed to call the API from a browser (comma separated)
const CORS_ORIGINS = (process.env.CORS_ORIGINS || FRONTEND_URL)
    .split(",")
    .map((origin) => stripSlash(origin.trim()))
    .filter(Boolean);

// Development only: also accept the frontend from this computer's private
// network address (192.168.x.x, 10.x.x.x, 172.16-31.x.x on port 10300), so
// phones and other PCs on the same Wi-Fi can open http://<this PC's IP>:10300
// without editing CORS_ORIGINS each time the IP changes. Never in production.
const DEV_LAN_ORIGIN = /^http:\/\/(10(\.\d{1,3}){3}|192\.168(\.\d{1,3}){2}|172\.(1[6-9]|2\d|3[01])(\.\d{1,3}){2}):10300$/;
const CORS_ALLOWED = process.env.NODE_ENV === "production" ? CORS_ORIGINS : [...CORS_ORIGINS, DEV_LAN_ORIGIN];

// Number of reverse proxies in front of the app (0 = none).
// Needed so rate limiting sees the real client IP.
const TRUST_PROXY = Number(process.env.TRUST_PROXY) || 0;

// Session cookie. Secure (HTTPS only) whenever the API is served over
// HTTPS. SameSite=Lax works when the frontend and API share a site
// (localhost:10300 + localhost:5001, or app.example.com + api.example.com).
const COOKIE_SECURE = process.env.COOKIE_SECURE
    ? process.env.COOKIE_SECURE === "true"
    : BACKEND_URL.startsWith("https://");

const COOKIE_SAMESITE = process.env.COOKIE_SAMESITE || "lax";

// e.g. ".example.com" to share the cookie between subdomains (optional)
const COOKIE_DOMAIN = process.env.COOKIE_DOMAIN || undefined;

module.exports = {
    checkEnv,
    buildDatabaseUrl,
    JWT_SECRET,
    COOKIE_SECURE,
    COOKIE_SAMESITE,
    COOKIE_DOMAIN,
    PORT,
    FRONTEND_URL,
    BACKEND_URL,
    CORS_ORIGINS,
    CORS_ALLOWED,
    TRUST_PROXY
};
