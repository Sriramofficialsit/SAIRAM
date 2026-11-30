const bcrypt = require("bcrypt");
const crypto = require("crypto");
const { fromNow, now, toMillis } = require("../../utils/dbTime");

const {
    generateVerificationToken,
    hashToken
} = require("../../utils/tokenUtils");

const {
    sendInBackground,
    sendAdminSetupEmail
} = require("../../services/emailService");

const {
    isNonEmptyString,
    normalizeEmail,
    validateEmail,
    validatePassword
} = require("../../utils/validation");

// Prisma 8 runtime is ESM, so load it dynamically from this CommonJS controller.
const prisma8Promise = Promise.all([
    import("../../prisma/db.mjs"),
    import("@prisma/orm-postgres/orm-client")
]).then(([{ db }, { or, and, not }]) => ({ db, or, and, not }));

/**
 * Escapes characters for SQL LIKE / ILIKE patterns to prevent wildcard injection.
 */
const escapeLike = (str) => String(str).replace(/[_%\\]/g, "\\$&");

const ALLOWED_ADMIN_ROLES = Object.freeze(["admin", "superior_admin"]);
const SETUP_TOKEN_EXPIRY_MS = 48 * 60 * 60 * 1000; // Exactly 48 hours

/**
 * Create Admin Account
 * POST /api/admin/admins
 *
 * Security measures:
 * - Only superior_admin authorized.
 * - Strict type checking on all fields to prevent NoSQL/object/injection attacks.
 * - Parameterized SQL queries via Prisma 8 to prevent SQL injection.
 * - Email validated and checked for duplicate case-insensitively.
 * - Creates admin with an unmatchable dummy hash (preventing pre-setup login).
 * - Generates cryptographically secure 256-bit token; stores only SHA-256 hash.
 * - Token expires in exactly 48 hours.
 */
const createAdminAccount = async (req, res) => {
    try {
        // 1. Authorization: Only superior_admin may create administrators
        if (!req.admin || req.admin.adminRole !== "superior_admin") {
            return res.status(403).json({
                message: "Forbidden: Only superior administrators can create admin accounts"
            });
        }

        // 2. Strict Input Type Validation & Sanitization
        const { email, adminRole, name } = req.body || {};

        if (!isNonEmptyString(email)) {
            return res.status(400).json({
                message: "Email is required"
            });
        }

        const cleanEmail = normalizeEmail(email);
        const emailError = validateEmail(cleanEmail);
        if (emailError) {
            return res.status(400).json({
                message: emailError
            });
        }

        // Validate role against strict whitelist
        let targetRole = "admin";
        if (adminRole !== undefined && adminRole !== null) {
            if (typeof adminRole !== "string") {
                return res.status(400).json({
                    message: "Invalid admin role format"
                });
            }
            const normalizedRole = adminRole.trim().toLowerCase();
            if (!ALLOWED_ADMIN_ROLES.includes(normalizedRole)) {
                return res.status(400).json({
                    message: "Invalid admin role. Allowed roles are: 'admin', 'superior_admin'"
                });
            }
            targetRole = normalizedRole;
        }

        // Validate or derive name (Admins.name has NOT NULL constraint, max 100 chars)
        let finalName = "";
        if (isNonEmptyString(name)) {
            finalName = name.trim().slice(0, 100);
        } else {
            const prefix = cleanEmail.split("@")[0] || "Admin";
            finalName = prefix.slice(0, 100);
        }

        const { db } = await prisma8Promise;

        // 3. Check for Duplicate Admin Email (case-insensitive parameterized check)
        const existingAdmin = await db.orm.public.Admins
            .where((a) => a.email.ilike(escapeLike(cleanEmail)))
            .first();

        if (existingAdmin) {
            return res.status(409).json({
                message: "An admin account with this email already exists"
            });
        }

        // 4. Secure Token & Password Generation
        // Create an unmatchable placeholder hash so login before password setup is impossible
        const dummyPasswordHash = "$2a$10$unusable." + crypto.randomBytes(24).toString("hex");

        // 256-bit cryptographically secure token
        const rawToken = generateVerificationToken();
        const tokenHash = hashToken(rawToken);
        const expiresAt = fromNow(SETUP_TOKEN_EXPIRY_MS);

        // 5. Atomic Creation via Database Transaction
        const createdAdmin = await db.transaction(async (tx) => {
            const admin = await tx.orm.public.Admins.create({
                name: finalName,
                email: cleanEmail,
                passwordHash: dummyPasswordHash,
                isEmailVerified: false,
                adminRole: targetRole,
                tokenVersion: 0
            });

            await tx.orm.public.AdminEmailVerificationTokens.create({
                adminId: admin.id,
                token: tokenHash,
                expiresAt: expiresAt
            });

            return admin;
        });

        // 6. Send Setup Email Asynchronously
        sendInBackground("admin setup", () =>
            sendAdminSetupEmail(
                cleanEmail,
                finalName,
                rawToken
            )
        );

        // 7. Secure Response (Never return the raw token or token hash)
        return res.status(201).json({
            message: "Admin account created successfully. A password setup link has been sent to the email address.",
            admin: {
                id: createdAdmin.id,
                name: createdAdmin.name,
                email: createdAdmin.email,
                adminRole: createdAdmin.adminRole
            }
        });

    } catch (error) {
        // Catch race condition unique constraint violation (Postgres error code 23505)
        const isUniqueViolation = error.code === "23505" || error.sqlState === "23505" || error.cause?.code === "23505";
        if (isUniqueViolation) {
            return res.status(409).json({
                message: "An admin account with this email already exists"
            });
        }

        console.error("Create admin account error:", error);
        return res.status(500).json({
            message: "Server error"
        });
    }
};

/**
 * Set Admin Password via Setup Token
 * POST /api/admin/admins/set-password
 *
 * Security measures:
 * - Parameterized token lookup (preventing SQL injection).
 * - Enforces single-use token consumption inside an atomic transaction.
 * - Rejects tokens older than 48 hours.
 * - Validates password against standard security complexity and dictionary checks.
 * - Password hashed using bcrypt (10 rounds).
 * - Increments token_version to invalidate any existing admin sessions.
 */
const setAdminPassword = async (req, res) => {
    try {
        const { token, password } = req.body || {};

        // 1. Strict Input Type Validation
        if (!isNonEmptyString(token) || !isNonEmptyString(password)) {
            return res.status(400).json({
                message: "Token and password are required"
            });
        }

        const cleanToken = token.trim();
        if (cleanToken.length > 256) {
            return res.status(400).json({
                message: "Invalid or expired password setup token"
            });
        }

        // 2. Password Strength & Complexity Validation
        const passwordError = validatePassword(password);
        if (passwordError) {
            return res.status(400).json({
                message: passwordError
            });
        }

        const { db, and } = await prisma8Promise;

        // 3. Hash Token & Process Atomically
        const tokenHash = hashToken(cleanToken);
        const hashedPassword = await bcrypt.hash(password, 10);

        const outcome = await db.transaction(async (tx) => {
            // Find token record
            const record = await tx.orm.public.AdminEmailVerificationTokens
                .where((r) => r.token.eq(tokenHash))
                .first();

            if (!record) {
                return { status: 400, message: "Invalid or expired password setup token" };
            }

            // Check 48-hour expiration
            const expiresAtMillis = record.expiresAt ? toMillis(record.expiresAt) : 0;

            if (!Number.isFinite(expiresAtMillis) || expiresAtMillis <= Date.now()) {
                // Delete unverified admin account if 48-hour setup window expired
                await tx.orm.public.Admins
                    .where((a) => a.id.eq(record.adminId))
                    .where((a) => a.isEmailVerified.eq(false))
                    .deleteAll();

                await tx.orm.public.AdminEmailVerificationTokens
                    .where((r) => r.id.eq(record.id))
                    .deleteAll();

                return {
                    status: 400,
                    message: "The 48-hour password setup link has expired and the unverified account has been removed. Please request a new invitation."
                };
            }

            // Enforce single-use: Atomic delete
            const deleted = await tx.orm.public.AdminEmailVerificationTokens
                .where((r) => r.id.eq(record.id))
                .deleteAll();

            if (deleted.length === 0) {
                return { status: 400, message: "Invalid or expired password setup token" };
            }

            // Find associated Admin
            const admin = await tx.orm.public.Admins
                .where((a) => a.id.eq(record.adminId))
                .first();

            if (!admin) {
                return { status: 404, message: "Admin account not found" };
            }

            const nextTokenVersion = (admin.tokenVersion ?? 0) + 1;

            // Update Admin password, verify email, increment tokenVersion
            await tx.orm.public.Admins
                .where((a) => a.id.eq(record.adminId))
                .update({
                    passwordHash: hashedPassword,
                    isEmailVerified: true,
                    tokenVersion: nextTokenVersion,
                    updatedAt: now()
                });

            // Clean up any remaining setup tokens or OTPs for this admin
            await tx.orm.public.AdminEmailVerificationTokens
                .where((r) => r.adminId.eq(record.adminId))
                .deleteAll();

            await tx.orm.public.LoginOtps
                .where((o) => and(
                    o.accountId.eq(record.adminId),
                    o.accountType.eq("admin")
                ))
                .deleteAll();

            return { status: 200, message: "Password set successfully. You can now log in." };
        });

        return res.status(outcome.status).json({
            message: outcome.message
        });

    } catch (error) {
        console.error("Set admin password error:", error);
        return res.status(500).json({
            message: "Server error"
        });
    }
};

module.exports = {
    createAdminAccount,
    setAdminPassword
};
