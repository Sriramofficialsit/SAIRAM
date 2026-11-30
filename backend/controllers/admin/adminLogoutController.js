const { clearAdminSessionCookie } = require("../../utils/sessionCookie");

// Prisma 8 runtime is ESM, so load it dynamically from this CommonJS controller.
const prisma8Promise = Promise.all([
    import("../../prisma/db.mjs"),
    import("@prisma/orm-postgres/orm-client")
]).then(([{ db }]) => ({ db }));

/**
 * Admin Logout
 * POST /api/admin/logout
 * Revokes the admin session on the server by bumping token_version,
 * and clears the httpOnly ct_admin_session cookie (the learner
 * ct_session cookie, if any, is left alone).
 */
const adminLogout = async (req, res) => {
    try {
        if (req.admin?.adminId) {
            const { db } = await prisma8Promise;
            const admin = await db.orm.public.Admins
                .where((a) => a.id.eq(req.admin.adminId))
                .first();

            if (admin) {
                const nextVersion = (admin.tokenVersion ?? 0) + 1;
                await db.orm.public.Admins
                    .where((a) => a.id.eq(req.admin.adminId))
                    .update({
                        tokenVersion: nextVersion
                    });
            }
        }

        clearAdminSessionCookie(res);

        return res.status(200).json({
            message: "Logout successful"
        });
    } catch (error) {
        console.error("Admin logout error:", error);

        return res.status(500).json({
            message: "Server error"
        });
    }
};

module.exports = {
    adminLogout
};
