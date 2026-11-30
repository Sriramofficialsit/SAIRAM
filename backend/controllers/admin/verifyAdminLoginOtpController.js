const jwt = require("jsonwebtoken");
const { setAdminSessionCookie } = require("../../utils/sessionCookie");
const { verifyLoginChallenge } = require("../../services/loginOtpService");
const { isNonEmptyString } = require("../../utils/validation");

// Prisma 8 runtime is ESM, so load it dynamically from this CommonJS controller.
const prisma8Promise = import("../../prisma/db.mjs");

/**
 * Verify Admin Login OTP
 * POST /api/admin/verify-login-otp   { loginToken, otp }
 *
 * loginToken is the value returned by POST /api/admin/login. It ties the
 * code to that login attempt, so knowing an admin's email is not enough to
 * guess codes. Each challenge allows 5 attempts; the code is single use.
 * On success the admin JWT is set in the httpOnly ct_admin_session cookie.
 */
const verifyAdminLoginOtp = async (req, res) => {
    try {
        const { loginToken, otp } = req.body || {};

        if (!isNonEmptyString(loginToken) || !isNonEmptyString(otp)) {
            return res.status(400).json({
                message: "Login session and OTP are required"
            });
        }

        const cleanOtp = otp.trim();

        if (!/^\d{6}$/.test(cleanOtp)) {
            return res.status(400).json({
                message: "Invalid OTP format: must be a 6-digit number"
            });
        }

        const result = await verifyLoginChallenge(loginToken.trim(), cleanOtp, "admin");

        if (!result.ok) {
            return res.status(result.status).json({
                message: result.message,
                attemptsLeft: result.attemptsLeft
            });
        }

        const { db } = await prisma8Promise;

        // Re-read the admin: it may have been removed since the password step
        const admin = await db.orm.public.Admins
            .where((a) => a.id.eq(result.accountId))
            .first();

        if (!admin) {
            return res.status(401).json({
                message: "Admin account not found"
            });
        }

        const token = jwt.sign(
            {
                adminId: admin.id,
                adminRole: admin.adminRole,
                tv: admin.tokenVersion ?? 0
            },
            process.env.JWT_SECRET,
            {
                expiresIn: "1d"
            }
        );

        setAdminSessionCookie(res, token);

        return res.status(200).json({
            message: "Admin login successful",
            admin: {
                id: admin.id,
                name: admin.name,
                username: admin.username,
                email: admin.email,
                adminRole: admin.adminRole
            }
        });

    } catch (error) {
        console.error("Verify admin OTP error:", error);

        return res.status(500).json({
            message: "Server error"
        });
    }
};

module.exports = {
    verifyAdminLoginOtp
};
