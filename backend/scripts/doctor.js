// Checks everything the backend needs and prints ✅ / ❌ per line with the fix.
//
//   npm run doctor
//
// Nothing is changed. Exit code 1 when anything is ❌.

process.env.CT_SKIP_ENV_CHECK = "1"; // report env problems here instead of exiting
const { checkEnv } = require("../config/env");

const net = require("net");
const { execFileSync } = require("child_process");
const { Client } = require("pg");
const { MongoClient } = require("mongodb");
const { checkPostgres, checkSchema, checkMongo, checkEmail, describeMongoError } = require("../services/healthService");
const { checkContract } = require("../services/contractCheck");
const { buildDatabaseUrl } = require("../config/databaseUrl");

let failed = 0;
const pass = (message) => console.log(`✅ ${message}`);
const fail = (message) => { failed += 1; console.log(`❌ ${message}`); };
const warn = (message) => console.log(`⚠️  ${message}`);

const portInUse = (port) => new Promise((resolve) => {
    const socket = net.connect({ port, host: "127.0.0.1" });
    socket.setTimeout(1000);
    socket.once("connect", () => { socket.destroy(); resolve(true); });
    socket.once("timeout", () => { socket.destroy(); resolve(false); });
    socket.once("error", () => resolve(false));
});

const docker = (args) => execFileSync("docker", args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 15000 }).trim();

const main = async () => {
    // Node
    // The CommonJS code require()s an ES module (prisma/db.mjs), which works
    // without a flag from Node 20.19 and 22.12 (and every release from 23 on)
    const [major, minor] = process.versions.node.split(".").map(Number);
    const nodeOk = major >= 23 || (major === 22 && minor >= 12) || (major === 20 && minor >= 19);
    if (nodeOk) pass(`Node ${process.versions.node}`);
    else fail(`[NODE] Node ${process.versions.node} is too old. Install Node 24 (see .nvmrc); minimum 20.19 or 22.12`);

    // .env
    const { errors, warnings } = checkEnv();
    if (errors.length === 0) pass("backend/.env has every required value");
    errors.forEach((error) => fail(`[CONFIG] ${error}`));
    warnings.forEach((warning) => warn(`[EMAIL] ${warning}`));

    // Docker and containers
    let dockerUp = false;
    try {
        docker(["info", "--format", "{{.ServerVersion}}"]);
        dockerUp = true;
        pass("Docker is running");
    } catch {
        fail("[DOCKER] Docker isn't running (or isn't installed). Start Docker Desktop");
    }

    if (dockerUp) {
        for (const name of ["cybersecurity-postgres", "cybersecurity-mongo"]) {
            let status = "";
            try {
                status = docker(["inspect", "--format", "{{.State.Status}} {{if .State.Health}}{{.State.Health.Status}}{{end}}", name]);
            } catch {
                // not created yet
            }

            if (!status) fail(`[DOCKER] Container ${name} doesn't exist. Run in backend/: docker compose up -d`);
            else if (!status.startsWith("running")) fail(`[DOCKER] Container ${name} is ${status}. Run in backend/: docker compose up -d`);
            else if (status.includes("unhealthy")) fail(`[DOCKER] Container ${name} is unhealthy. Check: docker logs ${name}`);
            else pass(`Container ${name} is ${status.trim()}`);
        }
    }

    // Postgres + schema
    if (!errors.some((e) => e.startsWith("DB_"))) {
        const client = new Client({
            connectionString: buildDatabaseUrl(),
            connectionTimeoutMillis: 5000
        });

        const postgres = await (async () => {
            try {
                await client.connect();
            } catch (error) {
                return checkPostgres({ query: () => Promise.reject(error) });
            }
            return checkPostgres(client);
        })();

        if (postgres.ok) {
            pass(postgres.message);
            const schema = await checkSchema(client);
            schema.ok ? pass(`Schema: ${schema.message}`) : fail(schema.message);
            if (schema.ok) {
                const contract = await checkContract();
                if (contract.ok) pass(`Contract: ${contract.message}`);
                else if (contract.ran && !contract.warnOnly) fail(contract.message);
                else warn(contract.message);
            }
        } else {
            fail(postgres.message);
        }

        await client.end().catch(() => {});
    }

    // MongoDB
    if (!errors.some((e) => e.startsWith("MONGO"))) {
        const { MONGODB_URI, MONGO_HOST, MONGO_PORT, MONGO_DB, MONGO_APP_USER, MONGO_APP_PASSWORD } = process.env;
        const uri = MONGODB_URI ||
            `mongodb://${encodeURIComponent(MONGO_APP_USER)}:${encodeURIComponent(MONGO_APP_PASSWORD)}` +
            `@${MONGO_HOST || "127.0.0.1"}:${MONGO_PORT || 27017}/${MONGO_DB}?authSource=${MONGO_DB}`;
        const mongo = new MongoClient(uri, { serverSelectionTimeoutMS: 5000, connectTimeoutMS: 5000 });

        try {
            await mongo.connect();
            const result = await checkMongo(mongo.db(MONGO_DB || undefined));
            result.ok ? pass(result.message) : fail(result.message);
        } catch (error) {
            fail(describeMongoError(error));
        } finally {
            await mongo.close().catch(() => {});
        }
    }

    // Redis (only used, and then required, with several API processes)
    if (process.env.REDIS_URL) {
        const { createClient } = require("redis");
        const redis = createClient({ url: process.env.REDIS_URL, socket: { connectTimeout: 5000, reconnectStrategy: false } });
        redis.on("error", () => {});
        try {
            await redis.connect();
            await redis.ping();
            pass(`Redis reachable at ${process.env.REDIS_URL}`);
        } catch (error) {
            const { describeRedisError } = require("../utils/redisErrors");
            fail(`[REDIS] Can't reach Redis at ${process.env.REDIS_URL} (${describeRedisError(error)}). Start it with: docker compose --profile cluster up -d`);
        } finally {
            await redis.quit().catch(() => {});
        }
    }

    // Email (a warning: the API runs without it)
    if (process.env.SMTP_USER && process.env.SMTP_PASS) {
        const { verifyTransport } = require("../services/emailService");
        const email = await checkEmail(verifyTransport, { force: true });
        email.ok ? pass(email.message) : warn(email.message);
    }

    // Ports: in use is fine if it's our own server, so just report
    const apiPort = Number(process.env.PORT) || 5001;
    for (const [port, what] of [[apiPort, "backend"], [10300, "frontend"]]) {
        (await portInUse(port))
            ? warn(`[PORT] ${port} is in use (fine if the ${what} is already running; otherwise close whatever holds it)`)
            : pass(`Port ${port} is free for the ${what}`);
    }

    console.log(failed ? `\n${failed} problem(s) found.` : "\nEverything looks good.");
    process.exit(failed ? 1 : 0);
};

main();
