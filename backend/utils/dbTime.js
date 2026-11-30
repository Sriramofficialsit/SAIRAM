// The one place that handles database time values. Use these helpers for every
// timestamp you write to or read from PostgreSQL through the ORM.
//
// Every timestamp column is `timestamptz` (contract.prisma: Timestamptz), which
// Prisma 8 reads and writes as Temporal.Instant: an exact moment in UTC. Node 24
// has no built-in Temporal, so the polyfill is installed here, once, before the
// first query (prisma/db.mjs imports this file). Don't install another one.
const { Temporal: TemporalPolyfill } = require("@js-temporal/polyfill");

if (typeof globalThis.Temporal === "undefined") {
    globalThis.Temporal = TemporalPolyfill;
}
const { Temporal } = globalThis;

// --- Writing -------------------------------------------------------------

// The current moment, e.g. { updatedAt: now() }
const now = () => Temporal.Now.instant();

// A moment relative to now, e.g. { expiresAt: fromNow(30 * 60 * 1000) }
const fromNow = (ms) => Temporal.Instant.fromEpochMilliseconds(Date.now() + ms);

// A JavaScript Date as a database value
const fromDate = (date) => Temporal.Instant.fromEpochMilliseconds(date.getTime());

// --- Reading -------------------------------------------------------------

// Epoch millis from a Temporal.Instant (ORM), a Date (raw `pg` queries) or the
// text forms Postgres prints ("2026-10-05 07:17:56.888+00", "...Z", or no zone,
// which is taken as UTC). NaN when the value is missing or unparseable.
const toMillis = (value) => {
    if (!value) return NaN;
    if (value instanceof Date) return value.getTime();
    if (typeof value.epochMilliseconds === "number") return value.epochMilliseconds;

    let str = value.toString().trim().replace(" ", "T");

    if (/T.*[+-]\d{2}$/.test(str)) {
        str += ":00"; // "+00" -> "+00:00", which Date accepts
    } else if (!/(Z|[+-]\d{2}:?\d{2})$/i.test(str)) {
        str += "Z";
    }

    return new Date(str).getTime();
};

// ISO 8601 in UTC ("2026-10-05T07:17:56.888Z") for API responses and CSV; null when missing
const toIso = (value) => {
    const ms = toMillis(value);
    return Number.isFinite(ms) ? new Date(ms).toISOString() : null;
};

// True for a time value that came from the database (Instant or Date)
const isTime = (value) =>
    value instanceof Date ||
    (value !== null && typeof value === "object" && typeof value.epochMilliseconds === "number");

module.exports = {
    Temporal,
    now,
    fromNow,
    fromDate,
    toMillis,
    toIso,
    isTime
};
