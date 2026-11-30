import postgres from "@prisma/orm-postgres/runtime";
// Installs the Temporal polyfill before the first query (timestamptz columns read
// and write Temporal.Instant). Use utils/dbTime.js for every timestamp value.
import "../utils/dbTime.js";
import contractJson from "./contract.json" with { type: "json" };
// Loads .env, checks it, and sets DATABASE_URL (built from DB_*)
import "../config/env.js";

export const db = postgres({
    contractJson,
    url: process.env.DATABASE_URL
});
