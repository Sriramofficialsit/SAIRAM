const bcrypt = require("bcrypt");

// Compared against when the admin doesn't exist, so timing stays the same
const DUMMY_HASH = bcrypt.hashSync("dummy-password-for-timing", 10);
const { sendLoginOtpEmail } = require("../../services/emailService");
const { createLoginChallenge } = require("../../services/loginOtpService");

// Prisma 8 runtime is ESM, so load it dynamically from this CommonJS controller.
const prisma8Promise = Promise.all([
    import("../../prisma/db.mjs"),
    import("@prisma/orm-postgres/orm-client")
]).then(([{ db }, { or }]) => ({ db, or }));

/**
 * Escapes characters for SQL LIKE / ILIKE patterns to avoid unintended wildcards.
 */
const escapeLike = (str) => String(str).replace(/[_%\\]/g, "\\$&");

/**
 * Admin Login
 * POST /api/admin/login   { emailOrUsername, password }
 *
 * Checks the password, then starts an OTP challenge (same as learner login,
 * see services/loginOtpService.js): the 6-digit code is emailed and stored
 * hashed, and the response carries a loginToken that must be sent back with
 * the code to POST /api/admin/verify-login-otp.
 * Admin email verification is NOT required.
 */
const adminLogin = async (req, res) => {
    try {
        const { emailOrUsername, password } = req.body || {};

        if (!emailOrUsername || typeof emailOrUsername !== "string" || !password || typeof password !== "string") {
            return res.status(400).json({
                message: "Email/username and password are required"
            });
        }

        const cleanIdentifier = emailOrUsername.trim();
        if (cleanIdentifier.length === 0 || cleanIdentifier.length > 255) {
            return res.status(400).json({
                message: "Invalid email/username format"
            });
        }

        if (password.length > 128) {
            return res.status(400).json({
                message: "Password cannot exceed 128 characters"
            });
        }

        const { db, or } = await prisma8Promise;

        // Find admin using email or username (case-insensitive)
        const admin = await db.orm.public.Admins.where((a) => or(
            a.email.ilike(escapeLike(cleanIdentifier.toLowerCase())),
            a.username.ilike(escapeLike(cleanIdentifier))
        )).first();

        // Always run bcrypt (against a dummy hash when there's no admin or no
        // password yet), so response time doesn't reveal which admins exist
        const hash = admin && admin.passwordHash ? admin.passwordHash : DUMMY_HASH;
        const isPasswordCorrect = await bcrypt.compare(password, hash);

        if (!admin || !admin.passwordHash || !isPasswordCorrect) {
            return res.status(401).json({
                message: "Invalid email or password"
            });
        }

        // Replaces any earlier challenge for this admin; OTP stored hashed,
        // expires in 5 minutes (UTC), max 5 attempts
        const { loginToken, otp } = await createLoginChallenge(admin.id, "admin");

        await sendLoginOtpEmail(
            admin.email,
            admin.name,
            otp
        );

        return res.status(200).json({
            message: "OTP sent to your registered email",
            loginToken
        });

    } catch (error) {
        console.error("Admin login error:", error);

        return res.status(500).json({
            message: "Server error"
        });
    }
};

module.exports = {
    adminLogin
};
