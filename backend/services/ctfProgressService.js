const pool = require("../config/db");
const { toIso } = require("../utils/dbTime");

// Challenge progress, one row per account per challenge, in one of two scopes:
//   RANGE                 the Cyber Range        ctf_progress        (migration 008)
//   { eventId: "<uuid>" } inside a CTF event     ctf_event_progress  (migration 009)
// The two never mix: solving in an event doesn't solve it in the Range.
// `user` is the decoded session from protect(): { userId, accountType }.
//
// Counters change in one SQL statement each (Postgres computes SET from the
// row as it is at that moment), so parallel requests can't lose an attempt or
// charge a hint twice.

const RANGE = Object.freeze({ eventId: null });

const fromSql = (row) => row && {
    eventId: row.event_id || null,
    accountId: row.account_id,
    accountType: row.account_type,
    challengeSlug: row.challenge_slug,
    status: row.status,
    hintsRevealed: row.hints_revealed,
    hintPenalty: row.hint_penalty,
    attempts: row.attempts,
    score: row.score,
    state: row.state,
    startedAt: row.started_at,
    solvedAt: row.solved_at,
    updatedAt: row.updated_at,
    // Cyber Range only (migration 010); event rows have no replays
    replays: row.replays ?? 0,
    replaySolvedAt: row.replay_solved_at ?? null
};

// A replay is being played: solved before, restarted, not solved again yet
const isReplaying = (row) => Boolean(row && row.replays > 0 && !row.replaySolvedAt);

// Table, WHERE clause and parameters for one row. `extra` values become
// $4, $5, ...; the event id (event scope) comes last.
const target = (scope, user, slug, extra = []) => {
    const params = [user.userId, user.accountType, slug, ...extra];
    let where = "account_id = $1 AND account_type = $2 AND challenge_slug = $3";

    if (scope && scope.eventId) {
        params.push(scope.eventId);
        where += ` AND event_id = $${params.length}`;
        return { table: "public.ctf_event_progress", where, params };
    }

    return { table: "public.ctf_progress", where, params };
};

const getProgress = async (user, slug, scope = RANGE) => {
    const t = target(scope, user, slug);
    const { rows } = await pool.query(`SELECT * FROM ${t.table} WHERE ${t.where}`, t.params);
    return fromSql(rows[0]);
};

// Opening a challenge starts it; later calls return the existing row
const startChallenge = async (user, slug, scope = RANGE) => {
    if (scope && scope.eventId) {
        await pool.query(
            `INSERT INTO public.ctf_event_progress (event_id, account_id, account_type, challenge_slug)
             VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING`,
            [scope.eventId, user.userId, user.accountType, slug]
        );
    } else {
        await pool.query(
            `INSERT INTO public.ctf_progress (account_id, account_type, challenge_slug)
             VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
            [user.userId, user.accountType, slug]
        );
    }
    return getProgress(user, slug, scope);
};

// Every row of this account in the scope
const listProgress = async (user, scope = RANGE) => {
    const event = scope && scope.eventId;
    const { rows } = await pool.query(
        event
            ? "SELECT * FROM public.ctf_event_progress WHERE account_id = $1 AND account_type = $2 AND event_id = $3"
            : "SELECT * FROM public.ctf_progress WHERE account_id = $1 AND account_type = $2",
        event ? [user.userId, user.accountType, scope.eventId] : [user.userId, user.accountType]
    );
    return rows.map(fromSql);
};

// Reveals hint `index` only if it is the next one, so hints open in order
// and each is charged once. Hints opened after solving are free.
// Returns the row; row.hintsRevealed <= index means it was out of order.
const revealHint = async (user, slug, index, cost, scope = RANGE) => {
    await startChallenge(user, slug, scope);

    const t = target(scope, user, slug, [index, Number(cost || 0)]);
    const { rows } = await pool.query(
        `UPDATE ${t.table}
            SET hints_revealed = hints_revealed + 1,
                hint_penalty = hint_penalty + CASE WHEN status = 'solved' THEN 0 ELSE $5::int END,
                updated_at = CURRENT_TIMESTAMP
          WHERE ${t.where} AND hints_revealed = $4
      RETURNING *`,
        t.params
    );

    return rows[0] ? fromSql(rows[0]) : getProgress(user, slug, scope);
};

// Logs the attempt and counts it; the first correct one solves the
// challenge and fixes the score at points minus hint penalties.
const recordSubmission = async (user, slug, { correct, points, answerHash }, scope = RANGE) => {
    await startChallenge(user, slug, scope);

    await pool.query(
        `INSERT INTO public.ctf_submissions (account_id, account_type, challenge_slug, answer_hash, correct, event_id)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [user.userId, user.accountType, slug, answerHash, Boolean(correct), (scope && scope.eventId) || null]
    );

    const solves = "$4::boolean AND status <> 'solved'";
    const t = target(scope, user, slug, [Boolean(correct), Number(points || 0)]);
    const { rows } = await pool.query(
        `UPDATE ${t.table}
            SET attempts = attempts + 1,
                score = CASE WHEN ${solves} THEN GREATEST($5::int - hint_penalty, 0) ELSE score END,
                solved_at = CASE WHEN ${solves} THEN CURRENT_TIMESTAMP ELSE solved_at END,
                status = CASE WHEN $4::boolean THEN 'solved' ELSE status END,
                updated_at = CURRENT_TIMESTAMP
          WHERE ${t.where}
      RETURNING *`,
        t.params
    );

    return fromSql(rows[0]);
};

// Replays (Cyber Range only): a solved challenge starts again on a new
// machine with a new flag (both depend on `replays`). Score, solved_at and
// revealed hints are kept; a replay earns nothing.
// Returns the row, or null when the challenge isn't solved.
const startReplay = async (user, slug) => {
    const t = target(RANGE, user, slug);
    const { rows } = await pool.query(
        `UPDATE ${t.table}
            SET replays = replays + 1,
                replay_solved_at = NULL,
                state = '{}'::jsonb,
                updated_at = CURRENT_TIMESTAMP
          WHERE ${t.where} AND status = 'solved'
      RETURNING *`,
        t.params
    );
    return rows[0] ? fromSql(rows[0]) : null;
};

// The current replay's flag was accepted (only the first time counts)
const markReplaySolved = async (user, slug) => {
    const t = target(RANGE, user, slug);
    const { rows } = await pool.query(
        `UPDATE ${t.table}
            SET replay_solved_at = COALESCE(replay_solved_at, CURRENT_TIMESTAMP),
                updated_at = CURRENT_TIMESTAMP
          WHERE ${t.where} AND replays > 0
      RETURNING *`,
        t.params
    );
    return rows[0] ? fromSql(rows[0]) : null;
};

// Challenge state for simulated targets, e.g. { ssh: true } after the fake
// SSH login. Never sent to the frontend; cleared by POST .../reset.
const getState = async (user, slug, scope = RANGE) => {
    const row = await getProgress(user, slug, scope);
    return row && row.state ? row.state : {};
};

const mergeState = async (user, slug, patch, scope = RANGE) => {
    await startChallenge(user, slug, scope);
    const t = target(scope, user, slug, [JSON.stringify(patch || {})]);
    await pool.query(
        `UPDATE ${t.table} SET state = state || $4::jsonb, updated_at = CURRENT_TIMESTAMP WHERE ${t.where}`,
        t.params
    );
};

const clearState = async (user, slug, scope = RANGE) => {
    const t = target(scope, user, slug);
    await pool.query(
        `UPDATE ${t.table} SET state = '{}'::jsonb, updated_at = CURRENT_TIMESTAMP WHERE ${t.where}`,
        t.params
    );
};

// Every solved row in the scope (scoreboards, solve counts). Small enough to
// aggregate in code for now; move to a GROUP BY when there are thousands.
const listSolves = async (scope = RANGE) => {
    const event = scope && scope.eventId;
    const { rows } = await pool.query(
        event
            ? "SELECT * FROM public.ctf_event_progress WHERE status = 'solved' AND event_id = $1"
            : "SELECT * FROM public.ctf_progress WHERE status = 'solved'",
        event ? [scope.eventId] : []
    );
    return rows.map(fromSql);
};

// What the frontend sees (no account ids, no state)
const toPublic = (row) =>
    row
        ? {
            status: row.status,
            hintsRevealed: row.hintsRevealed ?? 0,
            hintPenalty: row.hintPenalty ?? 0,
            attempts: row.attempts ?? 0,
            score: row.score ?? null,
            startedAt: toIso(row.startedAt),
            solvedAt: toIso(row.solvedAt),
            // Cyber Range replays: how many, and whether one is being played now
            replays: row.replays ?? 0,
            replaying: isReplaying(row),
            replaySolvedAt: row.replaySolvedAt ? toIso(row.replaySolvedAt) : null
        }
        : null;

module.exports = {
    RANGE,
    getProgress,
    startChallenge,
    listProgress,
    revealHint,
    recordSubmission,
    startReplay,
    markReplaySolved,
    isReplaying,
    getState,
    mergeState,
    clearState,
    listSolves,
    toPublic
};
