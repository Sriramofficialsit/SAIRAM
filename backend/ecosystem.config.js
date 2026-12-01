// pm2 config: runs the API as several processes, one per CPU core, all
// sharing port 5001 (pm2 "cluster mode"). Used by npm run cluster.
//
// Needs pm2 installed once:   npm install -g pm2@7.0.4
// and Redis (the processes share chat events, online status and rate-limit
// counters through it):       docker compose --profile cluster up -d
//                             REDIS_URL=redis://localhost:6380 in backend/.env
//
// API_INSTANCES sets the number of processes (default: one per CPU core).
// The backend refuses to start several of them without REDIS_URL.
//
// Production: keep the real settings outside the clone (backend/.env holds
// development values and is overwritten by every git pull) and point
// CYBERTHULIR_ENV_FILE at them, e.g.
//   CYBERTHULIR_ENV_FILE=/etc/cyberthulir/backend.env npm run cluster
// Values from that file win: dotenv never overrides a variable already set.

const fs = require("fs");
const os = require("os");

const envFile = process.env.CYBERTHULIR_ENV_FILE;
const fromEnvFile = envFile ? require("dotenv").parse(fs.readFileSync(envFile)) : {};

const instances = Number(process.env.API_INSTANCES || fromEnvFile.API_INSTANCES) || os.availableParallelism();

module.exports = {
    apps: [
        {
            name: "cyberthulir-api",
            script: "server.js",
            cwd: __dirname, // backend/.env is read from here
            exec_mode: "cluster",
            instances,
            env: {
                // A production env file means production: hides health details,
                // drops the dev LAN CORS origin and enables the secret checks
                ...(envFile ? { NODE_ENV: "production" } : {}),
                ...fromEnvFile,
                API_INSTANCES: String(instances)
            },

            // Startup checks Postgres, the schema, the contract and MongoDB
            // before listening, which can take a while on a cold start
            listen_timeout: 30000,
            // server.js finishes in-flight requests for up to 10 s on shutdown
            kill_timeout: 11000,
            // Windows has no SIGINT for pm2 to send (it would kill the process
            // outright), so ask server.js to shut down with a message instead
            shutdown_with_message: process.platform === "win32",

            // Restart a process that leaks memory instead of letting it swap
            max_memory_restart: "1G",
            time: true
        }
    ]
};
