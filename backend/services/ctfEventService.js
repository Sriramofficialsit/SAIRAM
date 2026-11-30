const pool = require("../config/db");
const { withTransaction } = require("../config/db");
const { toIso, toMillis } = require("../utils/dbTime");

// CTF Arena events (migration 009, backend/ctf/notes.md section 14).
// An event is a set of Cyber Range challenges played in a time window, with
// its own progress (ctfProgressService with { eventId }), scoreboard and
// certificate threshold (min_score).

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isUuid = (value) => UUID_RE.test(String(value || ""));

// upcoming | live | ended, from the event's window
const phaseOf = (event, now = Date.now()) => {
    if (now < toMillis(event.startsAt)) return "upcoming";
    if (now < toMillis(event.endsAt)) return "live";
    return "ended";
};

const fromSql = (row) => row && {
    id: row.id,
    title: row.title,
    description: row.description,
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    status: row.status,
    organizationId: row.organization_id,
    minScore: row.min_score,
    // While live, participants can read Squads but not post (chatModerationService)
    chatLockdown: Boolean(row.chat_lockdown),
    createdBy: row.created_by,
    publishedAt: row.published_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    challenges: row.challenges || [],
    participants: Number(row.participants || 0)
};

// Events with their challenge slugs (in order) and participant counts
const SELECT_EVENTS = `
    SELECT e.*,
           COALESCE((SELECT array_agg(c.challenge_slug ORDER BY c.position, c.challenge_slug)
                       FROM public.ctf_event_challenges c WHERE c.event_id = e.id), '{}') AS challenges,
           (SELECT count(*) FROM public.ctf_event_participants p WHERE p.event_id = e.id) AS participants
      FROM public.ctf_events e`;

const getEvent = async (id) => {
    if (!isUuid(id)) return null;
    const { rows } = await pool.query(`${SELECT_EVENTS} WHERE e.id = $1`, [id]);
    return fromSql(rows[0]);
};

const listEvents = async ({ publishedOnly = false } = {}) => {
    const { rows } = await pool.query(
        `${SELECT_EVENTS} ${publishedOnly ? "WHERE e.status = 'published'" : ""} ORDER BY e.starts_at DESC`
    );
    return rows.map(fromSql);
};

// fields: title, description, startsAt, endsAt, organizationId, minScore, chatLockdown (validated by the caller)
const createEvent = (fields, challenges, adminId) =>
    withTransaction(async (client) => {
        const { rows } = await client.query(
            `INSERT INTO public.ctf_events (title, description, starts_at, ends_at, organization_id, min_score, chat_lockdown, created_by)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
            [fields.title, fields.description, fields.startsAt, fields.endsAt, fields.organizationId, fields.minScore, Boolean(fields.chatLockdown), adminId || null]
        );
        await setChallenges(client, rows[0].id, challenges);
        return rows[0].id;
    }).then(getEvent);

const setChallenges = async (client, eventId, slugs) => {
    await client.query("DELETE FROM public.ctf_event_challenges WHERE event_id = $1", [eventId]);
    for (const [position, slug] of slugs.entries()) {
        await client.query(
            "INSERT INTO public.ctf_event_challenges (event_id, challenge_slug, position) VALUES ($1, $2, $3)",
            [eventId, slug, position]
        );
    }
};

// Only the given fields change; challenges (array of slugs) replaces the set
const updateEvent = (id, fields, challenges) =>
    withTransaction(async (client) => {
        const columns = {
            title: "title", description: "description", startsAt: "starts_at", endsAt: "ends_at",
            organizationId: "organization_id", minScore: "min_score", chatLockdown: "chat_lockdown"
        };
        const sets = [];
        const params = [id];
        for (const [key, column] of Object.entries(columns)) {
            if (fields[key] !== undefined) {
                params.push(fields[key]);
                sets.push(`${column} = $${params.length}`);
            }
        }
        sets.push("updated_at = CURRENT_TIMESTAMP");
        await client.query(`UPDATE public.ctf_events SET ${sets.join(", ")} WHERE id = $1`, params);
        if (challenges) {
            await setChallenges(client, id, challenges);
        }
    }).then(() => getEvent(id));

const setStatus = async (id, status) => {
    await pool.query(
        `UPDATE public.ctf_events
            SET status = $2::varchar,
                published_at = CASE WHEN $2::varchar = 'published' THEN CURRENT_TIMESTAMP ELSE NULL END,
                updated_at = CURRENT_TIMESTAMP
          WHERE id = $1`,
        [id, status]
    );
    return getEvent(id);
};

const deleteEvent = (id) => pool.query("DELETE FROM public.ctf_events WHERE id = $1", [id]);

// ---------- players ----------

// The organization of an organisation (student/faculty) account; null for others
const organizationOf = async (user) => {
    if (user.accountType !== "organisation") return null;
    const { rows } = await pool.query("SELECT organization_id FROM public.organisation WHERE id = $1", [user.userId]);
    return rows[0] ? rows[0].organization_id : null;
};

// Published, and open to everyone or to the user's organization
const canSee = (event, userOrganizationId) =>
    event.status === "published" && (!event.organizationId || event.organizationId === userOrganizationId);

const register = (eventId, user) =>
    pool.query(
        `INSERT INTO public.ctf_event_participants (event_id, account_id, account_type)
         VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
        [eventId, user.userId, user.accountType]
    );

// event id -> registered_at, for the events this account joined
const registrationsOf = async (user) => {
    const { rows } = await pool.query(
        "SELECT event_id, registered_at FROM public.ctf_event_participants WHERE account_id = $1 AND account_type = $2",
        [user.userId, user.accountType]
    );
    return new Map(rows.map((r) => [r.event_id, r.registered_at]));
};

const isRegistered = async (eventId, user) => {
    const { rows } = await pool.query(
        "SELECT 1 FROM public.ctf_event_participants WHERE event_id = $1 AND account_id = $2 AND account_type = $3",
        [eventId, user.userId, user.accountType]
    );
    return rows.length > 0;
};

// event id -> { score, solves } for this account, across all events
const scoresOf = async (user) => {
    const { rows } = await pool.query(
        `SELECT event_id, COALESCE(sum(score), 0)::int AS score, count(*)::int AS solves
           FROM public.ctf_event_progress
          WHERE account_id = $1 AND account_type = $2 AND status = 'solved'
          GROUP BY event_id`,
        [user.userId, user.accountType]
    );
    return new Map(rows.map((r) => [r.event_id, { score: r.score, solves: r.solves }]));
};

// Event-only challenges ("visibility": "event") that joined the Cyber Range:
// at least one published event uses them and every such event has ended
const releasedSlugs = async () => {
    const { rows } = await pool.query(
        `SELECT c.challenge_slug
           FROM public.ctf_event_challenges c
           JOIN public.ctf_events e ON e.id = c.event_id
          WHERE e.status = 'published'
          GROUP BY c.challenge_slug
         HAVING bool_and(e.ends_at <= CURRENT_TIMESTAMP)`
    );
    return new Set(rows.map((r) => r.challenge_slug));
};

// What players see of an event (no admin fields)
const toPublic = (event, now = Date.now()) => ({
    id: event.id,
    title: event.title,
    description: event.description,
    startsAt: toIso(event.startsAt),
    endsAt: toIso(event.endsAt),
    phase: phaseOf(event, now),
    minScore: event.minScore,
    chatLockdown: event.chatLockdown,
    challengeCount: event.challenges.length,
    participants: event.participants,
    collegeOnly: Boolean(event.organizationId)
});

module.exports = {
    isUuid,
    phaseOf,
    getEvent,
    listEvents,
    createEvent,
    updateEvent,
    setStatus,
    deleteEvent,
    organizationOf,
    canSee,
    register,
    registrationsOf,
    isRegistered,
    scoresOf,
    releasedSlugs,
    toPublic
};
