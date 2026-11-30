// Text rules for Squads (and the word filter for Community).
// Plan: frontend/app/squads/SAFETY_PLAN.md.
//
// checkMessage(text, { trusted }) -> null when fine, or { rule, message }
//   rule "flag"       looks like a CTF flag (PREFIX{...}): flags are never shared
//   rule "words"      a word from the blocklist below
//   rule "shortener"  a link shortener (hides where a link goes: phishing, malware)
//   rule "link"       any link, from an account that isn't trusted yet (new accounts)
//
// The blocklist is deliberately short: slurs and strong abuse only, in
// English, Hindi and Tamil (written in English letters). Everyday swearing
// isn't blocked; reports handle the rest. Words are matched whole, after
// undoing common disguises (0->o, 1->i, 3->e, @->a, $->s, "fuuuuck" -> "fuck"),
// so names like "Scunthorpe" or "assessment" don't trigger.
//
// Adding a word: lowercase, plain letters, in the right list. Keep it to words
// that are abusive in every context.

const BLOCKED_WORDS = [
    // English: slurs and sexual abuse
    "nigger", "nigga", "faggot", "fag", "retard", "retarded", "tranny", "chink", "paki", "kike", "spic", "wetback",
    "whore", "slut", "cunt", "motherfucker",
    "kys", // "kill yourself"
    // Hindi / Hinglish
    "madarchod", "maderchod", "behenchod", "bhenchod", "benchod", "bhosdike", "bhosdi", "chutiya", "chutia", "gandu",
    "randi", "harami", "lavde", "lauda", "loda", "chootiya", "chutiye", "chodu", "bhadwa", "bhadwe",
    // Tamil (Tanglish)
    "otha", "ommala", "oombu", "thevidiya", "thevdiya", "thevidiyapaya", "punda", "pundai", "koothi", "sunni",
    "baadu", "otthaa", "pundamavane", "koodhi"
];

// Phrases matched across spaces ("kill yourself", "go die")
const BLOCKED_PHRASES = [
    "kill yourself", "go kill yourself", "go die", "hope you die", "end your life"
];

const SHORTENERS = [
    "bit.ly", "tinyurl.com", "t.co", "goo.gl", "ow.ly", "is.gd", "buff.ly", "cutt.ly", "rb.gy", "shorturl.at",
    "tiny.cc", "rebrand.ly", "t.ly", "s.id", "shorte.st", "adf.ly", "bl.ink", "lnkd.in", "v.gd", "tr.im"
];

// What a CTF flag looks like: a word, then {at least 6 flag-like characters}
const FLAG_RE = /\b[A-Za-z][A-Za-z0-9_]{1,19}\{[A-Za-z0-9_\-!@#$%^&*.+=?]{6,}\}/;

// http(s) links, www. links and bare domains like evil.example.com/path
const LINK_RE = /\b(?:https?:\/\/|www\.)\S+|\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|net|org|io|in|co|ly|me|gg|xyz|info|ru|cn|tk|ml|ga|cf|app|dev|site|online|link|click|top)\b(?:\/\S*)?/i;

const LEET = { 0: "o", 1: "i", 3: "e", 4: "a", 5: "s", 7: "t", "@": "a", $: "s", "!": "i" };

// Lowercase, undo leetspeak, squeeze letters repeated 3+ times to 2, keep words
const normalize = (text) =>
    String(text || "")
        .toLowerCase()
        .replace(/[013457@$!]/g, (c) => LEET[c] || c)
        .replace(/(.)\1{2,}/g, "$1$1")
        .replace(/[^a-z\s]/g, " ");

const words = (text) => normalize(text).split(/\s+/).filter(Boolean);

// A stretched word ("faaaaggot") is squeezed to doubles ("faaggot"); comparing
// with every doubled letter removed on both sides ("fagot") catches it
const undouble = (w) => w.replace(/(.)\1/g, "$1");
const BLOCKED = new Set(BLOCKED_WORDS);
const BLOCKED_UNDOUBLED = new Set(BLOCKED_WORDS.map(undouble));

const hasBlockedWord = (text) => {
    const list = words(text);
    if (list.some((w) => BLOCKED.has(w) || BLOCKED_UNDOUBLED.has(undouble(w)))) return true;
    const joined = ` ${list.join(" ")} `;
    return BLOCKED_PHRASES.some((p) => joined.includes(` ${p} `));
};

const findLinks = (text) => {
    const found = [];
    const re = new RegExp(LINK_RE.source, "gi");
    let m;
    while ((m = re.exec(String(text || "")))) found.push(m[0]);
    return found;
};

const isShortener = (link) => {
    const host = link.replace(/^https?:\/\//i, "").replace(/^www\./i, "").split(/[/?#]/)[0].toLowerCase();
    return SHORTENERS.some((s) => host === s || host.endsWith(`.${s}`));
};

// Squads messages
const checkMessage = (text, { trusted = true, newAccountDays = 3 } = {}) => {
    if (FLAG_RE.test(String(text || ""))) {
        return { rule: "flag", message: "Flags can't be shared in Squads, not even your own: every player's flag is different, so it wouldn't work for anyone else anyway." };
    }
    if (hasBlockedWord(text)) {
        return { rule: "words", message: "Your message has language that isn't allowed in Squads (see the Community Guidelines)." };
    }
    const links = findLinks(text);
    if (links.some(isShortener)) {
        return { rule: "shortener", message: "Shortened links (bit.ly and similar) aren't allowed: post the full link so people can see where it goes." };
    }
    if (links.length && !trusted) {
        return { rule: "link", message: `New accounts can post links after ${newAccountDays} days. Until then, write the site's name instead.` };
    }
    return null;
};

// Names and descriptions (squads, channels) and Community posts: words only
const checkWords = (text) =>
    hasBlockedWord(text) ? { rule: "words", message: "That text has language that isn't allowed (see the Community Guidelines)." } : null;

module.exports = { checkMessage, checkWords, normalize, findLinks, isShortener, FLAG_RE };
