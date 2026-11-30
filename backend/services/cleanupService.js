const { db } = require("../prisma/db.mjs");
const { fromNow, now: currentTime } = require("../utils/dbTime");

const HOUR = 60 * 60 * 1000;

// Expired OTPs and tokens are useless; delete them so the tables
// don't grow forever
const cleanupExpired = async () => {
    try {
        const now = currentTime();

        await db.orm.public.LoginOtps
            .where((r) => r.expiresAt.lt(now))
            .deleteAll();

        await db.orm.public.EmailVerificationTokens
            .where((r) => r.expiresAt.lt(now))
            .deleteAll();

        await db.orm.public.PasswordResetTokens
            .where((r) => r.expiresAt.lt(now))
            .deleteAll();

        // 1. Delete unverified admins whose 48-hour setup window has passed
        const fortyEightHoursAgo = fromNow(-(48 * 60 * 60 * 1000));
        await db.orm.public.Admins
            .where((a) => a.isEmailVerified.eq(false))
            .where((a) => a.createdAt.lt(fortyEightHoursAgo))
            .deleteAll();

        // 2. Also delete unverified admins linked to any expired setup tokens
        const expiredTokens = await db.orm.public.AdminEmailVerificationTokens
            .where((r) => r.expiresAt.lt(now))
            .all();

        for (const tok of expiredTokens) {
            await db.orm.public.Admins
                .where((a) => a.id.eq(tok.adminId))
                .where((a) => a.isEmailVerified.eq(false))
                .deleteAll();
        }

        // 3. Clear remaining expired admin setup tokens
        await db.orm.public.AdminEmailVerificationTokens
            .where((r) => r.expiresAt.lt(now))
            .deleteAll();

        for (const model of ["Users", "Organisation", "Professionals"]) {
            await db.orm.public[model]
                .where((r) => r.emailChangeExpiresAt && r.emailChangeExpiresAt.lt(now))
                .update({
                    pendingEmail: null,
                    emailChangeToken: null,
                    emailChangeReportToken: null,
                    emailChangeExpiresAt: null
                });
        }
    } catch (error) {
        console.error("Token cleanup failed:", error.message);
    }
};

const startCleanupJob = () => {
    cleanupExpired();

    // unref: don't keep the process alive just for this timer
    setInterval(cleanupExpired, HOUR).unref();
};

module.exports = {
    cleanupExpired,
    startCleanupJob
};
