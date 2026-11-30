const { db } = require("../prisma/db.mjs");
const { verifyToken } = require("../utils/jwt");
const { CSRF_HEADER, readAdminSessionCookie } = require("../utils/sessionCookie");

const SAFE_METHODS = ["GET", "HEAD", "OPTIONS"];

const bearerToken = (req) => {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
        return null;
    }

    return authHeader.slice(7).trim() || null;
};

const adminProtect = async (req, res, next) => {
    let token = bearerToken(req);

    if (!token) {
        token = readAdminSessionCookie(req);

        // Browsers attach cookies to cross-site requests, so a
        // cookie alone is not enough for state-changing operations
        if (token && !SAFE_METHODS.includes(req.method) && req.headers[CSRF_HEADER] !== "1") {
            return res.status(403).json({
                message: "CSRF protection header missing"
            });
        }
    }

    if (!token) {
        return res.status(401).json({
            message: "Admin authentication required"
        });
    }

    let decoded;

    try {
        decoded = verifyToken(token);
    } catch {
        return res.status(401).json({
            message: "Invalid or expired admin token"
        });
    }

    if (!decoded.adminId || !Number.isInteger(decoded.tv)) {
        return res.status(403).json({
            message: "Admin access required"
        });
    }

    try {
        // Trust the database, not the token: the admin must still exist,
        // and the token must not have been revoked (token_version matches).
        // The role always comes from the DB.
        const admin = await db.orm.public.Admins
            .where((a) => a.id.eq(decoded.adminId))
            .select("adminRole", "tokenVersion")
            .first();

        const adminRole = admin ? (admin.adminRole ?? admin.admin_role) : null;
        const tokenVersion = admin ? (admin.tokenVersion ?? admin.token_version) : null;

        if (
            !admin ||
            tokenVersion !== decoded.tv ||
            !["admin", "superior_admin"].includes(adminRole)
        ) {
            return res.status(401).json({
                message: "Invalid or expired admin token"
            });
        }

        req.admin = {
            adminId: decoded.adminId,
            adminRole: adminRole
        };

        next();
    } catch (error) {
        next(error);
    }
};

const requireSuperiorAdmin = (req, res, next) => {
    if (!req.admin || req.admin.adminRole !== "superior_admin") {
        return res.status(403).json({
            message: "Forbidden: Superior admin access required"
        });
    }

    next();
};

module.exports = {
    adminProtect,
    requireSuperiorAdmin
};

