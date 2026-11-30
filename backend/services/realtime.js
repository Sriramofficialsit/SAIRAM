// Real-time delivery for chat over Server-Sent Events (one long-lived GET
// per browser tab, authenticated by the normal session cookie).
//
// publish(keys, event) sends an event to every open stream of the given
// accounts ("<accountType>:<id>"). With one server process the hub is
// in-memory. With several instances, set REDIS_URL: every publish goes
// through a Redis channel and each instance delivers to its own streams.
//
// Online status works the same way: without Redis an account is online when
// this process holds one of its streams. With Redis each instance also
// records its online accounts in "presence:<accountKey>" (a sorted set of
// instance ids, scored by when the entry expires), refreshed every heartbeat,
// so onlineKeys() sees accounts connected to any instance. A crashed
// instance's entries simply expire.

const os = require("os");

const CHANNEL = "chat:events";
const HEARTBEAT_MS = 25 * 1000;
const MAX_STREAMS_PER_ACCOUNT = 8;
const PRESENCE_TTL_MS = 3 * HEARTBEAT_MS;
const CONNECT_TIMEOUT_MS = 5000;
const INSTANCE_ID = `${os.hostname()}:${process.pid}`;

// accountKey -> Set<res>
const streams = new Map();

let publisher = null;
let subscriber = null;
let presenceTimer = null;

const presenceKey = (key) => `presence:${key}`;
const redisReady = () => Boolean(publisher && publisher.isReady);

// Record (or refresh) this instance's online accounts in Redis
const markOnline = (keys) => {
    if (!redisReady() || !keys.length) return;
    const expiresAt = Date.now() + PRESENCE_TTL_MS;
    for (const key of keys) {
        publisher.zAdd(presenceKey(key), { score: expiresAt, value: INSTANCE_ID })
            .then(() => publisher.pExpire(presenceKey(key), PRESENCE_TTL_MS))
            .catch((err) => console.error("Realtime presence update failed:", err.message));
    }
};

const markOffline = (key) => {
    if (!redisReady()) return;
    publisher.zRem(presenceKey(key), INSTANCE_ID)
        .catch((err) => console.error("Realtime presence update failed:", err.message));
};

const deliverLocal = (keys, event) => {
    const payload = `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`;

    for (const key of new Set(keys)) {
        const set = streams.get(key);
        if (!set) continue;
        for (const res of set) {
            res.write(payload);
        }
    }
};

const initRealtime = async () => {
    if (!process.env.REDIS_URL || publisher) {
        return;
    }

    const { createClient } = require("redis");
    const { watchRedisErrors } = require("../utils/redisErrors");

    publisher = createClient({ url: process.env.REDIS_URL });
    subscriber = publisher.duplicate();

    const lastError = watchRedisErrors(publisher, "Realtime Redis");
    watchRedisErrors(subscriber, "Realtime Redis (subscriber)");

    // node-redis keeps retrying a refused connection forever, so give up
    // after a few seconds instead of hanging the startup
    let timer;
    try {
        await Promise.race([
            Promise.all([publisher.connect(), subscriber.connect()]),
            new Promise((_, reject) => {
                timer = setTimeout(() => reject(new Error(lastError() || `no answer within ${CONNECT_TIMEOUT_MS / 1000} s`)), CONNECT_TIMEOUT_MS);
            })
        ]);
    } catch (error) {
        for (const client of [publisher, subscriber]) {
            try { client.destroy(); } catch (_) { /* already closed */ }
        }
        throw error;
    } finally {
        clearTimeout(timer);
    }

    await subscriber.subscribe(CHANNEL, (message) => {
        try {
            const { keys, event } = JSON.parse(message);
            deliverLocal(keys, event);
        } catch (error) {
            console.error("Realtime: bad message", error.message);
        }
    });

    // Keep this instance's presence entries from expiring
    presenceTimer = setInterval(() => markOnline([...streams.keys()]), HEARTBEAT_MS);
    presenceTimer.unref();
};

const publish = (keys, event) => {
    if (!keys.length) return;

    if (publisher && publisher.isReady) {
        publisher.publish(CHANNEL, JSON.stringify({ keys, event })).catch((err) => {
            console.error("Realtime publish failed, delivering locally:", err.message);
            deliverLocal(keys, event);
        });
        return;
    }

    deliverLocal(keys, event);
};

// -> Set of the given account keys that have an open stream on any instance
const onlineKeys = async (keys) => {
    const online = new Set();
    const elsewhere = [];

    for (const key of new Set(keys)) {
        if (streams.has(key)) online.add(key);
        else elsewhere.push(key);
    }

    if (!elsewhere.length || !redisReady()) return online;

    try {
        const now = Date.now();
        const counts = await Promise.all(
            elsewhere.map((key) => publisher.zCount(presenceKey(key), now, "+inf"))
        );
        elsewhere.forEach((key, i) => {
            if (counts[i] > 0) online.add(key);
        });
    } catch (error) {
        // Online dots are cosmetic: fall back to this instance's view
        console.error("Realtime presence lookup failed:", error.message);
    }

    return online;
};

// GET handler body: keeps the response open as an event stream
const openStream = (req, res, key) => {
    const set = streams.get(key) || new Set();

    // A runaway client opening tabs in a loop: drop its oldest stream
    if (set.size >= MAX_STREAMS_PER_ACCOUNT) {
        const oldest = set.values().next().value;
        set.delete(oldest);
        oldest.end();
    }

    res.set({
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
        // Stop nginx and similar proxies from buffering the stream
        "X-Accel-Buffering": "no"
    });
    res.flushHeaders();
    res.write("retry: 3000\n\n");
    res.write(`event: ready\ndata: {"type":"ready"}\n\n`);

    const firstStream = !streams.has(key);
    set.add(res);
    streams.set(key, set);
    if (firstStream) markOnline([key]);

    const heartbeat = setInterval(() => res.write(": ping\n\n"), HEARTBEAT_MS);

    req.on("close", () => {
        clearInterval(heartbeat);
        set.delete(res);
        // Only if this set is still the account's (a reconnect may have replaced it)
        if (!set.size && streams.get(key) === set) {
            streams.delete(key);
            markOffline(key);
        }
    });
};

// Close every stream so the server can shut down
const closeAllStreams = () => {
    if (presenceTimer) clearInterval(presenceTimer);

    for (const [key, set] of streams) {
        for (const res of set) res.end();
        // Queued before quit() below, so other instances stop showing them at once
        markOffline(key);
    }
    streams.clear();

    for (const client of [subscriber, publisher]) {
        if (client) client.quit().catch(() => {});
    }
};

module.exports = {
    initRealtime,
    publish,
    onlineKeys,
    openStream,
    closeAllStreams
};
