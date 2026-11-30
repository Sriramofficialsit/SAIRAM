const {
    COOKIE_SECURE,
    COOKIE_SAMESITE,
    COOKIE_DOMAIN
} = require("../config/env");

// The login JWT lives in an httpOnly cookie, so page JavaScript (and any
// XSS) can never read it.
//
// Learners and admins use separate cookies, so signing in as one in a
// browser doesn't sign out the other:
// - ct_session        learner session, sent to all of /api
// - ct_admin_session  admin session, sent only to /api/admin
const SESSION_COOKIE = "ct_session";
const ADMIN_SESSION_COOKIE = "ct_admin_session";

// State-changing requests authenticated by the cookie must carry this
// header. A custom header can't be added cross-origin without a CORS
// preflight, and CORS only allows the frontend, so this blocks CSRF.
const CSRF_HEADER = "x-csrf-protection";

const baseOptions = {
    httpOnly: true,
    secure: COOKIE_SECURE,
    sameSite: COOKIE_SAMESITE,
    domain: COOKIE_DOMAIN
};

const COOKIES = {
    user: { name: SESSION_COOKIE, options: { ...baseOptions, path: "/api" } },
    admin: { name: ADMIN_SESSION_COOKIE, options: { ...baseOptions, path: "/api/admin" } }
};

const MAX_AGE_MS = 24 * 60 * 60 * 1000; // same as the JWT expiry

const setCookie = (kind) => (res, token) => {
    const { name, options } = COOKIES[kind];
    res.cookie(name, token, { ...options, maxAge: MAX_AGE_MS });
};

const clearCookie = (kind) => (res) => {
    const { name, options } = COOKIES[kind];
    res.clearCookie(name, options);
};

const readCookie = (kind) => (req) => {
    const header = req.headers.cookie;
    const { name } = COOKIES[kind];

    if (!header) {
        return null;
    }

    for (const part of header.split(";")) {
        const index = part.indexOf("=");

        if (index > 0 && part.slice(0, index).trim() === name) {
            try {
                return decodeURIComponent(part.slice(index + 1).trim()) || null;
            } catch {
                return null;
            }
        }
    }

    return null;
};

module.exports = {
    CSRF_HEADER,
    SESSION_COOKIE,
    ADMIN_SESSION_COOKIE,
    setSessionCookie: setCookie("user"),
    clearSessionCookie: clearCookie("user"),
    readSessionCookie: readCookie("user"),
    setAdminSessionCookie: setCookie("admin"),
    clearAdminSessionCookie: clearCookie("admin"),
    readAdminSessionCookie: readCookie("admin")
};
