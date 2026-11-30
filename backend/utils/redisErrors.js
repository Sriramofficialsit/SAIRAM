// Readable Redis connection errors.
//
// A refused connection arrives as an AggregateError with an empty message
// (one error per address tried), and node-redis reports it again on every
// reconnect attempt. describeRedisError() finds the useful text, and
// watchRedisErrors() logs each distinct problem once until the client is
// ready again, instead of a blank line several times a second.

const describeRedisError = (error) => {
    if (!error) return "unknown error";
    if (error.message) return error.message;
    const inner = Array.isArray(error.errors) ? error.errors.find((e) => e && (e.code || e.message)) : null;
    if (inner) return inner.code || inner.message;
    return error.code || String(error);
};

// -> () => the last error's text (or null)
const watchRedisErrors = (client, label) => {
    let last = null;
    client.on("error", (error) => {
        const text = describeRedisError(error);
        if (text !== last) console.error(`${label}: ${text}`);
        last = text;
    });
    client.on("ready", () => {
        if (last) console.log(`${label}: connected again`);
        last = null;
    });
    return () => last;
};

module.exports = { describeRedisError, watchRedisErrors };
