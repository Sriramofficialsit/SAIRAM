const bcrypt = require("bcrypt");
const crypto = require("crypto");
const { generateCsv } = require("../../utils/csvHelper");
const { now, toMillis, toIso, isTime } = require("../../utils/dbTime");
const { ACCOUNT_TYPE_BY_TABLE, deleteAccountMongoData } = require("../../services/accountDataService");
const { findDisplayNames } = require("../../services/accountService");

// Adds each member account's public nickname and profile picture (admins have neither)
const withPublicIdentity = async (users) => {
    const keys = users
        .filter((u) => ACCOUNT_TYPE_BY_TABLE[u.table || tableOfFormatted(u)])
        .map((u) => ({ accountType: ACCOUNT_TYPE_BY_TABLE[u.table || tableOfFormatted(u)], id: u.id }));
    const names = keys.length ? await findDisplayNames(keys) : new Map();
    return users.map((u) => {
        const accountType = ACCOUNT_TYPE_BY_TABLE[u.table || tableOfFormatted(u)];
        const info = accountType ? names.get(`${accountType}:${u.id}`) : null;
        return { ...u, account_type: accountType || "admin", nickname: info ? info.nickname : null, avatar: info ? info.avatar : null };
    });
};

// formatUserResponse output -> its table
const tableOfFormatted = (u) =>
    u.table === "admins" || u.admin_role ? "admins"
        : u.currently_doing !== undefined ? "users"
            : u.college_name !== undefined ? "organisation"
                : "professionals";

// Prisma 8 runtime is ESM, so load it dynamically from this CommonJS controller.
const prisma8Promise = Promise.all([
    import("../../prisma/db.mjs"),
    import("@prisma/orm-postgres/orm-client")
]).then(([{ db }, { or, and, not }]) => ({ db, or, and, not }));

// Validation Patterns & Constants
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
const USERNAME_REGEX = /^[a-zA-Z0-9_.]+$/;
const CONTACT_NUMBER_REGEX = /^[0-9+\-\s()]{7,20}$/;

const ALLOWED_TABLES = Object.freeze(["users", "organisation", "professionals", "admins"]);
const VALID_STATUSES = Object.freeze(["active", "pending", "disabled", "inactive"]);

// CSV Export Constants
const ALLOWED_EXPORT_ROLES = Object.freeze([
    "all",
    "learner",
    "users",
    "student",
    "faculty",
    "organisation",
    "organization",
    "professional",
    "recruiter",
    "professionals",
    "admin",
    "superior_admin",
    "admins"
]);

const CSV_EXPORT_COLUMNS = Object.freeze([
    { key: "id", label: "User ID" },
    { key: "name", label: "Name" },
    { key: "username", label: "Username" },
    { key: "email", label: "Email" },
    { key: "role", label: "Role" },
    { key: "account_type", label: "Account Category" },
    { key: "status", label: "Status" },
    { key: "contact_number", label: "Contact Number" },
    { key: "is_email_verified", label: "Email Verified" },
    { key: "organization_or_company", label: "College / Company" },
    { key: "department", label: "Department" },
    { key: "designation_or_details", label: "Designation / Academic Details" },
    { key: "linkedin_profile", label: "LinkedIn Profile" },
    { key: "last_active_at", label: "Last Active At" },
    { key: "created_at", label: "Created At" }
]);

// Postgres Schema Constraint Enums
const VALID_CURRENTLY_DOING = Object.freeze(["Student", "Freelancer", "Job seeking", "Other"]);
const VALID_ORGANISATION_USER_TYPES = Object.freeze(["student", "faculty"]);
const VALID_PROFESSIONAL_USER_TYPES = Object.freeze(["professional", "recruiter"]);
const VALID_PROFESSIONAL_DESIGNATIONS = Object.freeze(["HR", "Technical", "Management", "Talent Acquisition"]);

const SORT_FIELD_MAP = Object.freeze({
    created_at: "createdAt",
    last_active_at: "lastActiveAt",
    username: "username",
    email: "email",
    current_status: "currentStatus",
    user_type: "userType"
});

// String & Input Length Limits
const MIN_USERNAME_LENGTH = 3;
const MAX_USERNAME_LENGTH = 30;
const MAX_EMAIL_LENGTH = 255;
const MAX_CONTACT_LENGTH = 20;
const MAX_STRING_STANDARD = 150;
const MAX_DEPARTMENT_LENGTH = 100;
const MAX_YEAR_LENGTH = 20;
const MAX_BIO_LENGTH = 1000;
const MAX_URL_LENGTH = 500;
const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_LENGTH = 128;

const DEFAULT_BCRYPT_ROUNDS = 10;

/**
 * Reads configurable bcrypt cost factor from environment, clamped between 10 and 14.
 */
const getBcryptRounds = () => {
    const envVal = process.env.BCRYPT_ROUNDS || process.env.BCRYPT_SALT_ROUNDS;
    if (envVal) {
        const parsed = parseInt(envVal, 10);
        if (!isNaN(parsed) && parsed >= 10 && parsed <= 14) {
            return parsed;
        }
    }
    return DEFAULT_BCRYPT_ROUNDS;
};

/**
 * Escapes characters for SQL LIKE / ILIKE patterns to avoid unintended wildcards.
 */
const escapeLike = (str) => String(str).replace(/[_%\\]/g, "\\$&");

/**
 * Safe boolean parser preventing JavaScript's Boolean("false") === true bug.
 */
const safeParseBoolean = (val, defaultVal = false) => {
    if (val === undefined || val === null) return defaultVal;
    if (typeof val === "boolean") return val;
    if (typeof val === "number") return val === 1;
    if (typeof val === "string") {
        const lower = val.trim().toLowerCase();
        if (lower === "true" || lower === "1" || lower === "yes" || lower === "on") return true;
        if (lower === "false" || lower === "0" || lower === "no" || lower === "off") return false;
    }
    return Boolean(val);
};

/**
 * URL validation helper (checks HTTP/HTTPS protocols and length limits).
 */
const isValidUrl = (urlStr) => {
    if (!urlStr || typeof urlStr !== "string") return false;
    const trimmed = urlStr.trim();
    if (trimmed.length > MAX_URL_LENGTH) return false;
    try {
        const parsed = new URL(trimmed);
        return parsed.protocol === "http:" || parsed.protocol === "https:";
    } catch (_) {
        return false;
    }
};

/**
 * Strong password validator: enforces length (8-128 chars) and character diversity.
 */
const validatePassword = (pwd) => {
    if (!pwd || typeof pwd !== "string") {
        return { valid: false, message: "Password is required and must be a string" };
    }
    if (pwd.length < MIN_PASSWORD_LENGTH) {
        return { valid: false, message: `Password must be at least ${MIN_PASSWORD_LENGTH} characters long` };
    }
    if (pwd.length > MAX_PASSWORD_LENGTH) {
        return { valid: false, message: `Password cannot exceed ${MAX_PASSWORD_LENGTH} characters` };
    }
    const hasLetter = /[a-zA-Z]/.test(pwd);
    const hasDigitOrSpecial = /[\d!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/.test(pwd);
    if (!hasLetter || !hasDigitOrSpecial) {
        return {
            valid: false,
            message: "Password must contain at least one letter and at least one number or special character"
        };
    }
    return { valid: true };
};

/**
 * Structured Security Audit Logger (writes to standard stream without DB schema alterations).
 */
const logAdminAction = (req, action, details = {}) => {
    try {
        const admin = req.admin || {};
        const headers = req.headers || {};
        const ip = req.ip || headers["x-forwarded-for"] || (req.socket && req.socket.remoteAddress) || "unknown";
        const entry = {
            audit_event: "ADMIN_ACTION",
            action,
            admin_id: admin.adminId || null,
            admin_role: admin.adminRole || null,
            ip,
            timestamp: new Date().toISOString(),
            details
        };
        console.info(JSON.stringify(entry));
    } catch (logErr) {
        console.error("Failed to write audit log:", logErr);
    }
};

/**
 * Resolves a user's location across Users, Organisation, and Professionals models.
 * - organisation / organization / student / faculty -> organisation
 * - professionals / professional / recruiter -> professionals
 * - ANY OTHER user type automatically resolves to users.
 */
const resolveUserCategory = async (id, explicitSource = null) => {
    const { db } = await prisma8Promise;

    if (explicitSource) {
        const val = String(explicitSource).toLowerCase().trim();

        let targetTable;
        let modelDelegate;

        if (
            val === "organisation" ||
            val === "organization" ||
            val === "student" ||
            val === "faculty"
        ) {
            targetTable = "organisation";
            modelDelegate = db.orm.public.Organisation;
        } else if (
            val === "professionals" ||
            val === "professional" ||
            val === "recruiter"
        ) {
            targetTable = "professionals";
            modelDelegate = db.orm.public.Professionals;
        } else if (
            val === "admins" ||
            val === "admin" ||
            val === "superior_admin"
        ) {
            targetTable = "admins";
            modelDelegate = db.orm.public.Admins;
        } else {
            targetTable = "users";
            modelDelegate = db.orm.public.Users;
        }

        const user = await modelDelegate.where((m) => m.id.eq(id)).first();

        if (!user) {
            return {
                error: "not_found",
                message: `User not found in ${targetTable}`
            };
        }

        return {
            table: targetTable,
            user: { ...user, _table: targetTable }
        };
    }

    const [userMatch, orgMatch, profMatch, adminMatch] = await Promise.all([
        db.orm.public.Users.where((m) => m.id.eq(id)).first(),
        db.orm.public.Organisation.where((m) => m.id.eq(id)).first(),
        db.orm.public.Professionals.where((m) => m.id.eq(id)).first(),
        db.orm.public.Admins.where((m) => m.id.eq(id)).first()
    ]);

    const matches = [];
    if (userMatch) matches.push({ table: "users", user: { ...userMatch, _table: "users" } });
    if (orgMatch) matches.push({ table: "organisation", user: { ...orgMatch, _table: "organisation" } });
    if (profMatch) matches.push({ table: "professionals", user: { ...profMatch, _table: "professionals" } });
    if (adminMatch) matches.push({ table: "admins", user: { ...adminMatch, _table: "admins" } });

    if (matches.length === 0) {
        return {
            error: "not_found",
            message: "User not found"
        };
    }

    if (matches.length > 1) {
        return {
            error: "ambiguous",
            message: `Ambiguous user ID found in multiple tables (${matches.map(m => m.table).join(", ")}). Please specify the target table or user type.`
        };
    }

    return {
        table: matches[0].table,
        user: matches[0].user
    };
};

/**
 * Duplicate check across Users, Organisation, and Professionals models.
 */
const checkDuplicateUser = async (email, username, excludeId = null, excludeTable = null) => {
    const { db, or, and } = await prisma8Promise;
    const cleanEmail = email.toLowerCase().trim();
    const cleanUsername = username.trim();

    const buildQuery = (collection, tableKey) => {
        const emailFilter = (m) => m.email.ilike(escapeLike(cleanEmail));
        const usernameFilter = (m) => m.username.ilike(escapeLike(cleanUsername));

        if (excludeId && excludeTable === tableKey) {
            return collection
                .where((m) => and(m.id.neq(excludeId), or(emailFilter(m), usernameFilter(m))))
                .select("id", "email", "username")
                .first();
        }

        return collection
            .where((m) => or(emailFilter(m), usernameFilter(m)))
            .select("id", "email", "username")
            .first();
    };

    const [userDup, orgDup, profDup] = await Promise.all([
        buildQuery(db.orm.public.Users, "users"),
        buildQuery(db.orm.public.Organisation, "organisation"),
        buildQuery(db.orm.public.Professionals, "professionals")
    ]);

    const records = [userDup, orgDup, profDup].filter(Boolean);

    for (const record of records) {
        if (record.email && record.email.toLowerCase() === cleanEmail) {
            return { duplicate: true, field: "email", message: "Email already registered" };
        }
        if (record.username && record.username.toLowerCase() === cleanUsername.toLowerCase()) {
            return { duplicate: true, field: "username", message: "Username already registered" };
        }
    }

    return { duplicate: false };
};

/**
 * Formats a user row for the API response.
 * Returns genuine database columns corresponding to the user's table.
 * Preserves camelCase and snake_case compatibility.
 * Never exposes passwords, hashes, tokens, or internal secrets.
 */
const formatUserResponse = (row, profile = null) => {
    const table = row._table || (
        row.adminRole !== undefined || row.admin_role !== undefined ? "admins" :
        row.currentlyDoing !== undefined || row.currently_doing !== undefined ? "users" :
        row.collegeName !== undefined || row.college_name !== undefined ? "organisation" :
        "professionals"
    );

    const base = {
        id: row.id,
        name: row.name || row.fullName || row.full_name || row.username || null,
        username: row.username,
        email: row.email,
        contact_number: row.contactNumber || row.contact_number || null,
        role: row.role || row.adminRole || row.admin_role || row.userType || row.user_type || (table === "users" ? "learner" : table === "admins" ? (row.adminRole || row.admin_role || "admin") : null),
        status: row.currentStatus || row.current_status || row.status || (table === "admins" ? "active" : null),
        current_status: row.currentStatus || row.current_status || row.status || (table === "admins" ? "active" : null),
        user_type: row.userType || row.user_type || (table === "users" ? "learner" : table === "admins" ? (row.adminRole || row.admin_role || "admin") : null),
        is_email_verified: Boolean(row.isEmailVerified !== undefined ? row.isEmailVerified : row.is_email_verified),
        two_factor_enabled: Boolean(row.twoFactorEnabled !== undefined ? row.twoFactorEnabled : row.two_factor_enabled),
        last_active_at: toIso(row.lastActiveAt || row.last_active_at || row.updatedAt || row.updated_at),
        created_at: toIso(row.createdAt || row.created_at),
        updated_at: toIso(row.updatedAt || row.updated_at),
        linkedin_profile: row.linkedinProfile || row.linkedin_profile || null
    };

    base.table = table;

    if (table === "admins") {
        base.admin_role = row.adminRole || row.admin_role || "admin";
        base.table = "admins";
    } else if (table === "users") {
        base.currently_doing = row.currentlyDoing || row.currently_doing || null;
    } else if (table === "organisation") {
        base.college_name = row.collegeName || row.college_name || null;
        base.organization_id = row.organizationId || row.organization_id || null;
        base.department = row.department || null;
        base.year = row.year || null;
        base.designation = row.designation || null;
    } else if (table === "professionals") {
        base.company_name = row.companyName || row.company_name || null;
        base.designation = row.designation || null;
    }

    // Include user_profiles data if present
    base.profile_image = (profile && (profile.profileImage || profile.profile_image)) || row.profileImage || row.profile_image || null;
    base.bio = (profile && profile.bio) || row.bio || null;

    return base;
};

/**
 * Applies database-level sorting to a Prisma 8 query collection.
 */
const applySorting = (collection, tableName, sortColName, sortDir) => {
    const isAsc = String(sortDir).toUpperCase() === "ASC";
    let mappedField = SORT_FIELD_MAP[sortColName] || "createdAt";

    if (tableName === "admins") {
        if (sortColName === "user_type" || sortColName === "role") {
            mappedField = "adminRole";
        } else if (sortColName === "last_active_at") {
            mappedField = "updatedAt";
        }
    }

    return collection.orderBy((m) => {
        let fieldAccessor = m[mappedField];
        // Users table does not have a userType column; fallback to createdAt
        if (!fieldAccessor || typeof fieldAccessor.asc !== "function") {
            fieldAccessor = m.createdAt;
        }
        return isAsc ? fieldAccessor.asc() : fieldAccessor.desc();
    });
};

/**
 * Sorts merged candidate rows across multiple tables in memory.
 */
const sortRowsInMemory = (rows, sortCol, sortDir) => {
    const sortField = SORT_FIELD_MAP[sortCol] || "createdAt";
    const isAsc = String(sortDir).toUpperCase() === "ASC";

    rows.sort((a, b) => {
        let valA = a[sortField];
        if (valA === undefined) {
            if ((sortCol === "user_type" || sortCol === "role") && a.adminRole !== undefined) {
                valA = a.adminRole;
            } else if (sortCol === "last_active_at") {
                valA = a.updatedAt || a.createdAt;
            } else if (sortCol === "current_status") {
                valA = a.currentStatus || (a._table === "admins" ? "active" : null);
            } else {
                valA = a[sortCol] !== undefined ? a[sortCol] : a.createdAt;
            }
        }

        let valB = b[sortField];
        if (valB === undefined) {
            if ((sortCol === "user_type" || sortCol === "role") && b.adminRole !== undefined) {
                valB = b.adminRole;
            } else if (sortCol === "last_active_at") {
                valB = b.updatedAt || b.createdAt;
            } else if (sortCol === "current_status") {
                valB = b.currentStatus || (b._table === "admins" ? "active" : null);
            } else {
                valB = b[sortCol] !== undefined ? b[sortCol] : b.createdAt;
            }
        }

        // Database times (Temporal.Instant or Date) compare by moment; missing ones sort last
        if (isTime(valA) || isTime(valB)) {
            if (valA == null && valB == null) return 0;
            if (valA == null) return 1;
            if (valB == null) return -1;

            const comparison = toMillis(valA) - toMillis(valB);
            return isAsc ? comparison : -comparison;
        }

        if (typeof valA === "string") valA = valA.toLowerCase();
        if (typeof valB === "string") valB = valB.toLowerCase();

        if (valA < valB) return isAsc ? -1 : 1;
        if (valA > valB) return isAsc ? 1 : -1;
        return 0;
    });
};

/**
 * 1. LIST USERS
 * GET /api/admin/users
 * Optimized pagination: pushes counts and limit/offsets to the DB to avoid loading all records into memory.
 */
const listUsers = async (req, res) => {
    try {
        const { db, or } = await prisma8Promise;

        let {
            page = 1,
            limit = 10,
            per_page,
            search = "",
            role = "",
            user_type = "",
            userType = "",
            table = "",
            status = "",
            current_status = "",
            sort_by = "created_at",
            sort_order = "DESC",
            order,
            college_name = "",
            collegeName = "",
            college = "",
            department = "",
            dept = "",
            year = ""
        } = req.query;

        page = parseInt(page, 10);
        if (isNaN(page) || page < 1) page = 1;
        if (page > 10000) page = 10000;

        const effectiveLimit = per_page || limit;
        limit = parseInt(effectiveLimit, 10);
        if (isNaN(limit) || limit < 1) limit = 10;
        if (limit > 100) limit = 100;

        const offset = (page - 1) * limit;

        const sortCol = String(sort_by || "created_at").toLowerCase().trim();
        const effectiveOrder = order || sort_order;
        const sortDir = String(effectiveOrder).toUpperCase() === "ASC" ? "ASC" : "DESC";

        const tableFilter = String(table || "").trim().toLowerCase().slice(0, 50);
        const typeFilter = String(user_type || userType || role || "").trim().toLowerCase().slice(0, 50);
        const effectiveStatus = String(current_status || status || "").trim().toLowerCase().slice(0, 30);

        const collegeFilter = String(college_name || collegeName || college || "").trim().slice(0, MAX_STRING_STANDARD);
        const deptFilter = String(department || dept || "").trim().slice(0, MAX_DEPARTMENT_LENGTH);
        const yearFilter = (year !== undefined && year !== null ? String(year) : "").trim().slice(0, MAX_YEAR_LENGTH);

        let includeUsers = true;
        let includeOrg = true;
        let includeProf = true;
        let includeAdmins = true;

        if (tableFilter === "users") {
            includeOrg = false;
            includeProf = false;
            includeAdmins = false;
        } else if (tableFilter === "organisation" || tableFilter === "organization") {
            includeUsers = false;
            includeProf = false;
            includeAdmins = false;
        } else if (tableFilter === "professionals" || tableFilter === "professional") {
            includeUsers = false;
            includeOrg = false;
            includeAdmins = false;
        } else if (tableFilter === "admins" || tableFilter === "admin") {
            includeUsers = false;
            includeOrg = false;
            includeProf = false;
        }

        let userCol = db.orm.public.Users;
        let orgCol = db.orm.public.Organisation;
        let profCol = db.orm.public.Professionals;
        let adminCol = db.orm.public.Admins;

        if (effectiveStatus && VALID_STATUSES.includes(effectiveStatus)) {
            userCol = userCol.where((m) => m.currentStatus.eq(effectiveStatus));
            orgCol = orgCol.where((m) => m.currentStatus.eq(effectiveStatus));
            profCol = profCol.where((m) => m.currentStatus.eq(effectiveStatus));
            if (effectiveStatus !== "active") {
                includeAdmins = false;
            }
        }

        if (typeFilter) {
            if (typeFilter === "organisation" || typeFilter === "organization") {
                includeUsers = false;
                includeProf = false;
                includeAdmins = false;
            } else if (typeFilter === "professionals" || typeFilter === "professional") {
                includeUsers = false;
                includeOrg = false;
                includeAdmins = false;
            } else if (typeFilter === "users" || typeFilter === "general" || typeFilter === "learner") {
                includeOrg = false;
                includeProf = false;
                includeAdmins = false;
            } else if (typeFilter === "student" || typeFilter === "faculty") {
                includeUsers = false;
                includeProf = false;
                includeAdmins = false;
                orgCol = orgCol.where((m) => m.userType.ilike(typeFilter));
            } else if (typeFilter === "recruiter") {
                includeUsers = false;
                includeOrg = false;
                includeAdmins = false;
                profCol = profCol.where((m) => m.userType.ilike("recruiter"));
            } else if (typeFilter === "admin" || typeFilter === "superior_admin") {
                includeUsers = false;
                includeOrg = false;
                includeProf = false;
                adminCol = adminCol.where((a) => a.adminRole.eq(typeFilter));
            } else if (typeFilter === "admins") {
                includeUsers = false;
                includeOrg = false;
                includeProf = false;
            } else {
                includeOrg = false;
                includeProf = false;
                includeAdmins = false;
            }
        }

        if (collegeFilter) {
            includeUsers = false;
            includeProf = false;
            includeAdmins = false;
            const collegePattern = `%${escapeLike(collegeFilter)}%`;
            orgCol = orgCol.where((o) => o.collegeName.ilike(collegePattern));
        }

        if (deptFilter) {
            includeUsers = false;
            includeProf = false;
            includeAdmins = false;
            const deptPattern = `%${escapeLike(deptFilter)}%`;
            orgCol = orgCol.where((o) => o.department.ilike(deptPattern));
        }

        if (yearFilter) {
            includeUsers = false;
            includeProf = false;
            includeAdmins = false;
            const yearPattern = `%${escapeLike(yearFilter)}%`;
            orgCol = orgCol.where((o) => o.year.ilike(yearPattern));
        }

        const trimmedSearch = String(search || "").trim().slice(0, 100);
        if (trimmedSearch) {
            const searchPattern = `%${escapeLike(trimmedSearch)}%`;

            userCol = userCol.where((u) => or(
                u.username.ilike(searchPattern),
                u.email.ilike(searchPattern),
                u.contactNumber.ilike(searchPattern),
                u.currentlyDoing.ilike(searchPattern)
            ));

            orgCol = orgCol.where((o) => or(
                o.username.ilike(searchPattern),
                o.email.ilike(searchPattern),
                o.contactNumber.ilike(searchPattern),
                o.collegeName.ilike(searchPattern),
                o.department.ilike(searchPattern),
                o.userType.ilike(searchPattern)
            ));

            profCol = profCol.where((p) => or(
                p.username.ilike(searchPattern),
                p.name.ilike(searchPattern),
                p.email.ilike(searchPattern),
                p.contactNumber.ilike(searchPattern),
                p.companyName.ilike(searchPattern),
                p.userType.ilike(searchPattern)
            ));

            adminCol = adminCol.where((a) => or(
                a.username.ilike(searchPattern),
                a.name.ilike(searchPattern),
                a.email.ilike(searchPattern),
                a.adminRole.ilike(searchPattern)
            ));
        }

        // Active model collections participating in the search
        const activeCollections = [];
        if (includeUsers) activeCollections.push({ name: "users", col: userCol });
        if (includeOrg) activeCollections.push({ name: "organisation", col: orgCol });
        if (includeProf) activeCollections.push({ name: "professionals", col: profCol });
        if (includeAdmins) activeCollections.push({ name: "admins", col: adminCol });

        // Stats query using Prisma 8 aggregate count
        const getCount = async (collection, statusVal = null) => {
            let col = collection;
            if (statusVal) {
                col = col.where((m) => m.currentStatus.eq(statusVal));
            }
            const agg = await col.aggregate((a) => ({ count: a.count() }));
            return Number(agg?.count || 0);
        };

        const getAdminCount = async () => {
            const agg = await db.orm.public.Admins.aggregate((a) => ({ count: a.count() }));
            return Number(agg?.count || 0);
        };

        const statsPromise = Promise.all([
            getCount(db.orm.public.Users),
            getCount(db.orm.public.Users, "active"),
            getCount(db.orm.public.Users, "pending"),
            getCount(db.orm.public.Users, "disabled"),

            getCount(db.orm.public.Organisation),
            getCount(db.orm.public.Organisation, "active"),
            getCount(db.orm.public.Organisation, "pending"),
            getCount(db.orm.public.Organisation, "disabled"),

            getCount(db.orm.public.Professionals),
            getCount(db.orm.public.Professionals, "active"),
            getCount(db.orm.public.Professionals, "pending"),
            getCount(db.orm.public.Professionals, "disabled"),

            getAdminCount()
        ]);

        // Compute total matching rows for the active query using aggregate count
        const countPromises = activeCollections.map(async (t) => {
            const agg = await t.col.aggregate((a) => ({ count: a.count() }));
            return Number(agg?.count || 0);
        });

        const [countsArray, statsRaw] = await Promise.all([
            Promise.all(countPromises),
            statsPromise
        ]);

        const total = countsArray.reduce((acc, curr) => acc + curr, 0);
        const totalPages = Math.ceil(total / limit) || 1;

        let pagedRows = [];

        if (total > 0 && offset < total) {
            if (activeCollections.length === 1) {
                // Single table optimization: push sorting, limit, and offset directly to database
                const active = activeCollections[0];
                const query = applySorting(active.col, active.name, sortCol, sortDir).offset(offset).limit(limit);
                const rows = await query.all();
                pagedRows = rows.map((r) => ({ ...r, _table: active.name }));
            } else {
                // Multi-table optimization: fetch at most (offset + limit) sorted rows from each table
                const fetchPromises = activeCollections.map(async (t) => {
                    const query = applySorting(t.col, t.name, sortCol, sortDir).limit(offset + limit);
                    const rows = await query.all();
                    return rows.map((r) => ({ ...r, _table: t.name }));
                });

                const candidateBatches = await Promise.all(fetchPromises);
                const candidateRows = candidateBatches.flat();

                sortRowsInMemory(candidateRows, sortCol, sortDir);
                pagedRows = candidateRows.slice(offset, offset + limit);
            }
        }

        const [
            totalUsers, activeUsers, pendingUsers, disabledUsers,
            totalOrg, activeOrg, pendingOrg, disabledOrg,
            totalProf, activeProf, pendingProf, disabledProf,
            totalAdmins
        ] = statsRaw;

        const stats = {
            total: totalUsers + totalOrg + totalProf + totalAdmins,
            active: activeUsers + activeOrg + activeProf + totalAdmins,
            pending: pendingUsers + pendingOrg + pendingProf,
            disabled: disabledUsers + disabledOrg + disabledProf,
            users_count: totalUsers,
            organisation_count: totalOrg,
            professionals_count: totalProf,
            admins_count: totalAdmins
        };

        // Fetch associated user profiles in bulk for the paged subset only
        const userIds = pagedRows.map((u) => u.id);
        let profileMap = new Map();
        if (userIds.length > 0) {
            const profiles = await db.orm.public.UserProfiles
                .where((p) => p.userId.in(userIds))
                .all();
            profileMap = new Map(profiles.map((p) => [p.userId, p]));
        }

        const formattedUsers = await withPublicIdentity(pagedRows.map((row) => formatUserResponse(row, profileMap.get(row.id))));

        return res.status(200).json({
            success: true,
            message: "Users fetched successfully",
            data: formattedUsers,
            users: formattedUsers,
            pagination: {
                current_page: page,
                page: page,
                per_page: limit,
                limit: limit,
                total: total,
                total_pages: totalPages
            },
            stats: stats
        });

    } catch (error) {
        console.error("Error listing users:", error);
        return res.status(500).json({
            message: "Server error"
        });
    }
};

/**
 * 2. GET SINGLE USER
 * GET /api/admin/users/:id
 */
const getUser = async (req, res) => {
    try {
        const { db } = await prisma8Promise;
        const { id } = req.params;
        const requestedSource = req.query.table || req.query.user_type || req.query.userType || req.query.user_source || null;

        if (!id || !UUID_REGEX.test(id)) {
            return res.status(400).json({
                message: "Invalid user ID format"
            });
        }

        const resolved = await resolveUserCategory(id, requestedSource);
        if (resolved.error) {
            if (resolved.error === "invalid_source" || resolved.error === "ambiguous") {
                return res.status(400).json({ message: resolved.message });
            }
            return res.status(404).json({ message: resolved.message });
        }

        const profile = await db.orm.public.UserProfiles
            .where((p) => p.userId.eq(id))
            .first();

        const [formatted] = await withPublicIdentity([{ ...formatUserResponse({ ...resolved.user, _table: resolved.table }, profile) }]);

        return res.status(200).json({
            message: "User fetched successfully",
            data: formatted,
            user: formatted
        });

    } catch (error) {
        console.error("Error getting user:", error);
        return res.status(500).json({
            message: "Server error"
        });
    }
};

/**
 * 3. CREATE USER
 * POST /api/admin/users
 */
const createUser = async (req, res) => {
    try {
        const { db } = await prisma8Promise;

        let {
            username,
            email,
            password,
            table,
            user_type,
            userType,
            role,
            status = "active",
            current_status,
            is_email_verified = true,
            two_factor_enabled = false,
            college_name,
            department,
            year,
            designation,
            company_name,
            contact_number,
            currently_doing,
            linkedin_profile,
            bio,
            profile_image
        } = req.body;

        const finalStatus = current_status || status || "active";

        const rawType = user_type || userType || role || table || "";
        const normalizedType = String(rawType).toLowerCase().trim();

        let targetTable;
        let finalUserType;

        if (
            normalizedType === "organisation" ||
            normalizedType === "organization" ||
            normalizedType === "student" ||
            normalizedType === "faculty"
        ) {
            targetTable = "organisation";
            finalUserType = normalizedType === "faculty" ? "faculty" : "student";
        } else if (
            normalizedType === "professionals" ||
            normalizedType === "professional" ||
            normalizedType === "recruiter"
        ) {
            targetTable = "professionals";
            finalUserType = normalizedType === "recruiter" ? "recruiter" : "professional";
        } else {
            targetTable = "users";
            if (rawType && normalizedType !== "users" && normalizedType !== "general") {
                finalUserType = String(rawType).trim();
            } else {
                finalUserType = "learner";
            }
        }

        // Validate basic inputs and length limits
        if (!username || typeof username !== "string") {
            return res.status(400).json({ message: "Username is required and must be a string" });
        }
        const cleanUsername = username.trim();
        if (cleanUsername.length < MIN_USERNAME_LENGTH || cleanUsername.length > MAX_USERNAME_LENGTH || !USERNAME_REGEX.test(cleanUsername)) {
            return res.status(400).json({
                message: `Username must be between ${MIN_USERNAME_LENGTH} and ${MAX_USERNAME_LENGTH} characters and contain only letters, numbers, underscores, or dots`
            });
        }

        if (!email || typeof email !== "string") {
            return res.status(400).json({ message: "A valid email address is required" });
        }
        const cleanEmail = email.trim().toLowerCase();
        if (cleanEmail.length > MAX_EMAIL_LENGTH || !EMAIL_REGEX.test(cleanEmail)) {
            return res.status(400).json({ message: "A valid email address is required (maximum 255 characters)" });
        }

        // Password Validation
        let effectivePassword = password;
        if (!effectivePassword) {
            effectivePassword = crypto.randomBytes(8).toString("hex") + "A1!";
        } else {
            const pwdCheck = validatePassword(effectivePassword);
            if (!pwdCheck.valid) {
                return res.status(400).json({ message: pwdCheck.message });
            }
        }

        if (!VALID_STATUSES.includes(finalStatus)) {
            return res.status(400).json({
                message: `Invalid status: ${finalStatus}. Allowed: active, pending, disabled`
            });
        }

        // Contact Number Validation
        if (contact_number !== undefined && contact_number !== null && contact_number !== "") {
            const contactStr = String(contact_number).trim();
            if (contactStr.length > MAX_CONTACT_LENGTH || !CONTACT_NUMBER_REGEX.test(contactStr)) {
                return res.status(400).json({ message: "Contact number must be between 7 and 20 valid phone characters" });
            }
        }

        // External Link / URL Validation
        if (linkedin_profile !== undefined && linkedin_profile !== null && linkedin_profile !== "") {
            if (!isValidUrl(linkedin_profile)) {
                return res.status(400).json({ message: "linkedin_profile must be a valid HTTP/HTTPS URL under 500 characters" });
            }
        }

        if (profile_image !== undefined && profile_image !== null && profile_image !== "") {
            if (!isValidUrl(profile_image)) {
                return res.status(400).json({ message: "profile_image must be a valid HTTP/HTTPS URL under 500 characters" });
            }
        }

        if (bio !== undefined && bio !== null && String(bio).length > MAX_BIO_LENGTH) {
            return res.status(400).json({ message: `Bio cannot exceed ${MAX_BIO_LENGTH} characters` });
        }

        // Model-specific Schema Constraints
        if (targetTable === "users") {
            if (currently_doing !== undefined && currently_doing !== null && currently_doing !== "") {
                const matchedDoing = VALID_CURRENTLY_DOING.find(
                    (val) => val.toLowerCase() === String(currently_doing).trim().toLowerCase()
                );
                if (!matchedDoing) {
                    return res.status(400).json({
                        message: `Invalid currently_doing value. Allowed: ${VALID_CURRENTLY_DOING.join(", ")}`
                    });
                }
                currently_doing = matchedDoing;
            }
        } else if (targetTable === "organisation") {
            if (college_name && String(college_name).length > MAX_STRING_STANDARD) {
                return res.status(400).json({ message: `college_name cannot exceed ${MAX_STRING_STANDARD} characters` });
            }
            if (department && String(department).length > MAX_DEPARTMENT_LENGTH) {
                return res.status(400).json({ message: `department cannot exceed ${MAX_DEPARTMENT_LENGTH} characters` });
            }
            if (year && String(year).length > MAX_YEAR_LENGTH) {
                return res.status(400).json({ message: `year cannot exceed ${MAX_YEAR_LENGTH} characters` });
            }
            if (designation && String(designation).length > MAX_STRING_STANDARD) {
                return res.status(400).json({ message: `designation cannot exceed ${MAX_STRING_STANDARD} characters` });
            }
        } else if (targetTable === "professionals") {
            if (company_name && String(company_name).length > MAX_STRING_STANDARD) {
                return res.status(400).json({ message: `company_name cannot exceed ${MAX_STRING_STANDARD} characters` });
            }
            if (designation !== undefined && designation !== null && designation !== "") {
                const matchedDesig = VALID_PROFESSIONAL_DESIGNATIONS.find(
                    (val) => val.toLowerCase() === String(designation).trim().toLowerCase()
                );
                if (!matchedDesig) {
                    return res.status(400).json({
                        message: `Invalid designation for professionals. Allowed: ${VALID_PROFESSIONAL_DESIGNATIONS.join(", ")}`
                    });
                }
                designation = matchedDesig;
            }
        }

        // Check duplicate email & username across Prisma models
        const dupCheck = await checkDuplicateUser(cleanEmail, cleanUsername);
        if (dupCheck.duplicate) {
            return res.status(409).json({ message: dupCheck.message });
        }

        // Strict allowlist validation before raw table access
        if (!ALLOWED_TABLES.includes(targetTable)) {
            return res.status(400).json({ message: "Invalid target table" });
        }

        const saltRounds = getBcryptRounds();
        const passwordHash = await bcrypt.hash(effectivePassword, saltRounds);

        const emailVerifiedBool = safeParseBoolean(is_email_verified, true);
        const twoFactorBool = safeParseBoolean(two_factor_enabled, false);

        let createdRow = null;

        if (targetTable === "users") {
            createdRow = await db.orm.public.Users.create({
                username: cleanUsername,
                email: cleanEmail,
                passwordHash,
                contactNumber: contact_number ? String(contact_number).trim() : null,
                isEmailVerified: emailVerifiedBool,
                currentStatus: finalStatus,
                currentlyDoing: currently_doing || null,
                linkedinProfile: linkedin_profile ? String(linkedin_profile).trim() : null
            });
            createdRow._table = "users";
        } else if (targetTable === "organisation") {
            let resolvedOrgId = req.body.organization_id || req.body.organizationId || null;
            if (!resolvedOrgId && college_name) {
                const matchedOrg = await db.orm.public.Organizations
                    .where((o) => o.name.ilike(String(college_name).trim()))
                    .where((o) => o.type.eq("college"))
                    .select("id")
                    .first();
                if (matchedOrg) resolvedOrgId = matchedOrg.id;
            }
            createdRow = await db.orm.public.Organisation.create({
                username: cleanUsername,
                email: cleanEmail,
                passwordHash,
                contactNumber: contact_number ? String(contact_number).trim() : null,
                userType: finalUserType,
                collegeName: college_name ? String(college_name).trim() : null,
                organizationId: resolvedOrgId,
                department: department ? String(department).trim() : null,
                year: year ? String(year).trim() : null,
                designation: designation ? String(designation).trim() : null,
                linkedinProfile: linkedin_profile ? String(linkedin_profile).trim() : null,
                isEmailVerified: emailVerifiedBool,
                currentStatus: finalStatus
            });
            createdRow._table = "organisation";
        } else if (targetTable === "professionals") {
            createdRow = await db.orm.public.Professionals.create({
                name: cleanUsername,
                fullName: cleanUsername,
                username: cleanUsername,
                email: cleanEmail,
                passwordHash,
                contactNumber: contact_number ? String(contact_number).trim() : null,
                userType: finalUserType,
                companyName: company_name ? String(company_name).trim() : null,
                designation: designation || null,
                linkedinProfile: linkedin_profile ? String(linkedin_profile).trim() : null,
                isEmailVerified: emailVerifiedBool,
                currentStatus: finalStatus
            });
            createdRow._table = "professionals";
        }

        // Maintain 2FA setting if column exists in database
        if (twoFactorBool) {
            try {
                const plan = db.raw.sql([`UPDATE "${targetTable}" SET two_factor_enabled = `, ' WHERE id = ', '::uuid'], twoFactorBool, createdRow.id).affectedCount().build();
                await db.runtime().execute(plan);
                createdRow.two_factor_enabled = twoFactorBool;
            } catch (rawErr) {
                console.warn(`[adminUsersController] 2FA update fallback on ${targetTable}:`, rawErr.message);
            }
        }

        // Optional profile bio/image
        let profile = null;
        if (bio || profile_image) {
            profile = await db.orm.public.UserProfiles.create({
                userId: createdRow.id,
                bio: bio ? String(bio).trim() : null,
                profileImage: profile_image ? String(profile_image).trim() : null
            });
        }

        logAdminAction(req, "USER_CREATED", {
            userId: createdRow.id,
            table: targetTable,
            username: cleanUsername,
            email: cleanEmail
        });

        const formatted = formatUserResponse(createdRow, profile);

        return res.status(201).json({
            message: "User created successfully",
            data: formatted,
            user: formatted
        });

    } catch (error) {
        console.error("Error creating user:", error);
        return res.status(500).json({
            message: "Server error"
        });
    }
};

/**
 * 4. UPDATE USER
 * PUT /api/admin/users/:id
 * PATCH /api/admin/users/:id
 */
const updateUser = async (req, res) => {
    try {
        const { db } = await prisma8Promise;
        const { id } = req.params;
        const requestedSource = req.query.table || req.query.user_type || req.query.userType || req.query.user_source || req.body.table || req.body.user_source || null;

        if (!id || !UUID_REGEX.test(id)) {
            return res.status(400).json({
                message: "Invalid user ID format"
            });
        }

        const resolved = await resolveUserCategory(id, requestedSource);
        if (resolved.error) {
            if (resolved.error === "invalid_source" || resolved.error === "ambiguous") {
                return res.status(400).json({ message: resolved.message });
            }
            return res.status(404).json({ message: resolved.message });
        }

        const targetTable = resolved.table;
        const existing = resolved.user;

        // Strict allowlist validation before raw table access
        if (!ALLOWED_TABLES.includes(targetTable)) {
            return res.status(400).json({ message: "Invalid target table" });
        }

        let {
            name,
            fullName,
            full_name,
            username,
            email,
            contact_number,
            status,
            current_status,
            is_email_verified,
            two_factor_enabled,
            user_type,
            userType,
            role,
            adminRole,
            admin_role,
            currently_doing,
            linkedin_profile,
            college_name,
            department,
            year,
            designation,
            company_name,
            bio,
            profile_image
        } = req.body;

        const inputName = name !== undefined ? name : (fullName !== undefined ? fullName : full_name);
        if (inputName !== undefined && inputName !== null && inputName !== "") {
            if (typeof inputName !== "string" || String(inputName).trim().length > 100) {
                return res.status(400).json({ message: "Name must be a valid string up to 100 characters" });
            }
        }

        const finalStatus = current_status !== undefined ? current_status : status;

        // Protection against Admin Self-Disable or Disabling the Last Admin
        if (finalStatus !== undefined && (finalStatus === "disabled" || finalStatus === "pending")) {
            const adminId = req.admin && req.admin.adminId;
            if (adminId && adminId === id) {
                return res.status(400).json({
                    message: "You cannot disable your own administrator account"
                });
            }

            if (adminId) {
                const currentAdmin = await db.orm.public.Admins.where((a) => a.id.eq(adminId)).first();
                if (currentAdmin && existing.email && existing.email.toLowerCase() === currentAdmin.email.toLowerCase()) {
                    return res.status(400).json({
                        message: "You cannot disable your own administrator account"
                    });
                }
            }

            const targetAdmin = await db.orm.public.Admins.where((a) => a.id.eq(id)).first();
            if (targetAdmin) {
                const adminCountAgg = await db.orm.public.Admins.aggregate((a) => ({ count: a.count() }));
                if (Number(adminCountAgg?.count || 0) <= 1) {
                    return res.status(400).json({
                        message: "Cannot disable the last remaining administrator"
                    });
                }
            }
        }

        const newEmail = email !== undefined ? String(email).trim().toLowerCase() : existing.email;
        const newUsername = username !== undefined ? String(username).trim() : existing.username;

        if (username !== undefined) {
            if (newUsername.length < MIN_USERNAME_LENGTH || newUsername.length > MAX_USERNAME_LENGTH || !USERNAME_REGEX.test(newUsername)) {
                return res.status(400).json({
                    message: `Invalid username: must be between ${MIN_USERNAME_LENGTH} and ${MAX_USERNAME_LENGTH} characters and contain only letters, numbers, underscores, or dots`
                });
            }
        }

        if (email !== undefined) {
            if (newEmail.length > MAX_EMAIL_LENGTH || !EMAIL_REGEX.test(newEmail)) {
                return res.status(400).json({ message: "Invalid email format (maximum 255 characters)" });
            }
        }

        if (finalStatus !== undefined && !VALID_STATUSES.includes(finalStatus)) {
            return res.status(400).json({
                message: `Invalid status: ${finalStatus}. Allowed: active, pending, disabled`
            });
        }

        if (contact_number !== undefined && contact_number !== null && contact_number !== "") {
            const contactStr = String(contact_number).trim();
            if (contactStr.length > MAX_CONTACT_LENGTH || !CONTACT_NUMBER_REGEX.test(contactStr)) {
                return res.status(400).json({ message: "Contact number must be between 7 and 20 valid phone characters" });
            }
        }

        if (linkedin_profile !== undefined && linkedin_profile !== null && linkedin_profile !== "") {
            if (!isValidUrl(linkedin_profile)) {
                return res.status(400).json({ message: "linkedin_profile must be a valid HTTP/HTTPS URL under 500 characters" });
            }
        }

        if (profile_image !== undefined && profile_image !== null && profile_image !== "") {
            if (!isValidUrl(profile_image)) {
                return res.status(400).json({ message: "profile_image must be a valid HTTP/HTTPS URL under 500 characters" });
            }
        }

        if (bio !== undefined && bio !== null && String(bio).length > MAX_BIO_LENGTH) {
            return res.status(400).json({ message: `Bio cannot exceed ${MAX_BIO_LENGTH} characters` });
        }

        // Duplicate check if email or username is changing
        if (newEmail !== existing.email || newUsername !== existing.username) {
            const dupCheck = await checkDuplicateUser(newEmail, newUsername, id, targetTable);
            if (dupCheck.duplicate) {
                return res.status(409).json({ message: dupCheck.message });
            }
        }

        const data = {};
        if (username !== undefined) data.username = newUsername;
        if (email !== undefined) data.email = newEmail;
        if (contact_number !== undefined) data.contactNumber = contact_number ? String(contact_number).trim() : null;
        if (finalStatus !== undefined) data.currentStatus = finalStatus;
        if (is_email_verified !== undefined) data.isEmailVerified = safeParseBoolean(is_email_verified);
        if (linkedin_profile !== undefined) data.linkedinProfile = linkedin_profile ? String(linkedin_profile).trim() : null;

        // Model-specific fields and constraints
        if (targetTable === "users") {
            if (currently_doing !== undefined) {
                if (currently_doing !== null && currently_doing !== "") {
                    const matchedDoing = VALID_CURRENTLY_DOING.find(
                        (val) => val.toLowerCase() === String(currently_doing).trim().toLowerCase()
                    );
                    if (!matchedDoing) {
                        return res.status(400).json({
                            message: `Invalid currently_doing value. Allowed: ${VALID_CURRENTLY_DOING.join(", ")}`
                        });
                    }
                    data.currentlyDoing = matchedDoing;
                } else {
                    data.currentlyDoing = null;
                }
            }
        } else if (targetTable === "organisation") {
            const newType = user_type || userType || role;
            if (newType !== undefined) {
                const cleanType = String(newType).toLowerCase().trim();
                if (!VALID_ORGANISATION_USER_TYPES.includes(cleanType)) {
                    return res.status(400).json({
                        message: `Invalid user_type for organisation. Allowed: ${VALID_ORGANISATION_USER_TYPES.join(", ")}`
                    });
                }
                data.userType = cleanType;
            }
            const reqOrgId = req.body.organization_id !== undefined ? req.body.organization_id : req.body.organizationId;
            if (reqOrgId !== undefined) {
                data.organizationId = reqOrgId ? String(reqOrgId).trim() : null;
            }
            if (college_name !== undefined) {
                if (college_name && String(college_name).length > MAX_STRING_STANDARD) {
                    return res.status(400).json({ message: `college_name cannot exceed ${MAX_STRING_STANDARD} characters` });
                }
                data.collegeName = college_name ? String(college_name).trim() : null;
                if (!data.organizationId && college_name) {
                    const matchedOrg = await db.orm.public.Organizations
                        .where((o) => o.name.ilike(String(college_name).trim()))
                        .where((o) => o.type.eq("college"))
                        .select("id")
                        .first();
                    if (matchedOrg) data.organizationId = matchedOrg.id;
                }
            }
            if (department !== undefined) {
                if (department && String(department).length > MAX_DEPARTMENT_LENGTH) {
                    return res.status(400).json({ message: `department cannot exceed ${MAX_DEPARTMENT_LENGTH} characters` });
                }
                data.department = department ? String(department).trim() : null;
            }
            if (year !== undefined) {
                if (year && String(year).length > MAX_YEAR_LENGTH) {
                    return res.status(400).json({ message: `year cannot exceed ${MAX_YEAR_LENGTH} characters` });
                }
                data.year = year ? String(year).trim() : null;
            }
            if (designation !== undefined) {
                if (designation && String(designation).length > MAX_STRING_STANDARD) {
                    return res.status(400).json({ message: `designation cannot exceed ${MAX_STRING_STANDARD} characters` });
                }
                data.designation = designation ? String(designation).trim() : null;
            }
        } else if (targetTable === "professionals") {
            const newType = user_type || userType || role;
            if (newType !== undefined) {
                const cleanType = String(newType).toLowerCase().trim();
                if (!VALID_PROFESSIONAL_USER_TYPES.includes(cleanType)) {
                    return res.status(400).json({
                        message: `Invalid user_type for professionals. Allowed: ${VALID_PROFESSIONAL_USER_TYPES.join(", ")}`
                    });
                }
                data.userType = cleanType;
            }
            if (company_name !== undefined) {
                if (company_name && String(company_name).length > MAX_STRING_STANDARD) {
                    return res.status(400).json({ message: `company_name cannot exceed ${MAX_STRING_STANDARD} characters` });
                }
                data.companyName = company_name ? String(company_name).trim() : null;
            }
            if (designation !== undefined) {
                if (designation !== null && designation !== "") {
                    const matchedDesig = VALID_PROFESSIONAL_DESIGNATIONS.find(
                        (val) => val.toLowerCase() === String(designation).trim().toLowerCase()
                    );
                    if (!matchedDesig) {
                        return res.status(400).json({
                            message: `Invalid designation for professionals. Allowed: ${VALID_PROFESSIONAL_DESIGNATIONS.join(", ")}`
                        });
                    }
                    data.designation = matchedDesig;
                } else {
                    data.designation = null;
                }
            }
            if (department !== undefined) {
                data.department = department ? String(department).trim() : null;
            }
            if (inputName !== undefined) {
                data.name = inputName ? String(inputName).trim().slice(0, 100) : existing.name;
                if (inputName) data.fullName = String(inputName).trim().slice(0, 100);
            }
        } else if (targetTable === "admins") {
            const newRole = role || adminRole || admin_role || user_type || userType;
            if (newRole !== undefined) {
                const cleanRole = String(newRole).toLowerCase().trim();
                if (!["admin", "superior_admin"].includes(cleanRole)) {
                    return res.status(400).json({
                        message: "Invalid admin role. Allowed: admin, superior_admin"
                    });
                }
                data.adminRole = cleanRole;
            }
            if (inputName !== undefined) {
                data.name = inputName ? String(inputName).trim().slice(0, 100) : existing.name;
            }
        }

        let updatedRow = existing;
        if (Object.keys(data).length > 0) {
            data.updatedAt = now();
            if (targetTable === "users") {
                updatedRow = await db.orm.public.Users.where((u) => u.id.eq(id)).update(data);
            } else if (targetTable === "organisation") {
                updatedRow = await db.orm.public.Organisation.where((o) => o.id.eq(id)).update(data);
            } else if (targetTable === "professionals") {
                updatedRow = await db.orm.public.Professionals.where((p) => p.id.eq(id)).update(data);
            } else if (targetTable === "admins") {
                const adminData = {};
                if (data.username !== undefined) adminData.username = data.username;
                if (data.email !== undefined) adminData.email = data.email;
                if (data.name !== undefined) adminData.name = data.name;
                if (data.adminRole !== undefined) adminData.adminRole = data.adminRole;
                if (data.isEmailVerified !== undefined) adminData.isEmailVerified = data.isEmailVerified;
                adminData.updatedAt = now();
                updatedRow = await db.orm.public.Admins.where((a) => a.id.eq(id)).update(adminData);
            }
            if (!updatedRow) {
                updatedRow = existing;
            }
            updatedRow._table = targetTable;
        }

        if (two_factor_enabled !== undefined) {
            const twoFactorBool = safeParseBoolean(two_factor_enabled);
            try {
                const plan = db.raw.sql([`UPDATE "${targetTable}" SET two_factor_enabled = `, ' WHERE id = ', '::uuid'], twoFactorBool, id).affectedCount().build();
                await db.runtime().execute(plan);
                updatedRow.two_factor_enabled = twoFactorBool;
            } catch (rawErr) {
                console.warn(`[adminUsersController] 2FA update fallback on ${targetTable}:`, rawErr.message);
            }
        }

        // Handle user_profiles bio and image upsert via Prisma 8
        let profile = null;
        if (bio !== undefined || profile_image !== undefined) {
            profile = await db.orm.public.UserProfiles.upsert({
                conflictOn: { userId: id },
                create: {
                    userId: id,
                    bio: bio !== undefined ? (bio ? String(bio).trim() : null) : null,
                    profileImage: profile_image !== undefined ? (profile_image ? String(profile_image).trim() : null) : null,
                    updatedAt: now()
                },
                update: {
                    ...(bio !== undefined ? { bio: bio ? String(bio).trim() : null } : {}),
                    ...(profile_image !== undefined ? { profileImage: profile_image ? String(profile_image).trim() : null } : {}),
                    updatedAt: now()
                }
            });
        } else {
            profile = await db.orm.public.UserProfiles.where((p) => p.userId.eq(id)).first();
        }

        logAdminAction(req, "USER_UPDATED", {
            userId: id,
            table: targetTable,
            updatedFields: Object.keys(data)
        });

        const formatted = formatUserResponse(updatedRow, profile);

        return res.status(200).json({
            message: "User updated successfully",
            data: formatted,
            user: formatted
        });

    } catch (error) {
        console.error("Error updating user:", error);
        return res.status(500).json({
            message: "Server error"
        });
    }
};

/**
 * 5. DELETE USER
 * DELETE /api/admin/users/:id
 */
const deleteUser = async (req, res) => {
    try {
        const { db, and } = await prisma8Promise;
        const { id } = req.params;
        const requestedSource = req.query.table || req.query.user_type || req.query.userType || req.query.user_source || null;

        if (!id || !UUID_REGEX.test(id)) {
            return res.status(400).json({
                message: "Invalid user ID format"
            });
        }

        // Protection against Admin Self-Delete
        const adminId = req.admin && req.admin.adminId;
        if (adminId && adminId === id) {
            return res.status(400).json({
                message: "You cannot delete your own administrator account"
            });
        }

        const resolved = await resolveUserCategory(id, requestedSource);
        if (resolved.error) {
            if (resolved.error === "invalid_source" || resolved.error === "ambiguous") {
                return res.status(400).json({ message: resolved.message });
            }
            return res.status(404).json({ message: resolved.message });
        }

        const targetTable = resolved.table;
        const targetUser = resolved.user;

        // Protection against deleting self by matching admin email
        if (adminId) {
            const currentAdmin = await db.orm.public.Admins.where((a) => a.id.eq(adminId)).first();
            if (currentAdmin && targetUser.email && targetUser.email.toLowerCase() === currentAdmin.email.toLowerCase()) {
                return res.status(400).json({
                    message: "You cannot delete your own administrator account"
                });
            }
        }

        // Protection against deleting the last administrator
        const targetAdmin = await db.orm.public.Admins.where((a) => a.id.eq(id)).first();
        if (targetAdmin) {
            const adminCountAgg = await db.orm.public.Admins.aggregate((a) => ({ count: a.count() }));
            if (Number(adminCountAgg?.count || 0) <= 1) {
                return res.status(400).json({
                    message: "Cannot delete the last remaining administrator"
                });
            }
        }

        if (!ALLOWED_TABLES.includes(targetTable)) {
            return res.status(400).json({ message: "Invalid target table" });
        }

        // MongoDB first: it can't join the Postgres transaction, and every step
        // is safe to repeat, so if anything below fails the admin can retry the
        // delete. (The other way round, a failure here would leave data no
        // account points to any more.)
        await deleteAccountMongoData(targetTable, id, { adminId });

        const accountType = ACCOUNT_TYPE_BY_TABLE[targetTable];

        // Transactional cleanup via Prisma 8
        await db.transaction(async (tx) => {
            if (accountType) {
                await tx.orm.public.LabProgress
                    .where((p) => and(p.accountId.eq(id), p.accountType.eq(accountType)))
                    .deleteAndCount();
                await tx.orm.public.CtfProgress
                    .where((p) => and(p.accountId.eq(id), p.accountType.eq(accountType)))
                    .deleteAndCount();
                await tx.orm.public.CtfSubmissions
                    .where((s) => and(s.accountId.eq(id), s.accountType.eq(accountType)))
                    .deleteAndCount();
                await tx.orm.public.CtfEventProgress
                    .where((p) => and(p.accountId.eq(id), p.accountType.eq(accountType)))
                    .deleteAndCount();
                await tx.orm.public.CtfEventParticipants
                    .where((p) => and(p.accountId.eq(id), p.accountType.eq(accountType)))
                    .deleteAndCount();
                // Frees the nickname for someone else
                await tx.orm.public.AccountProfiles
                    .where((p) => and(p.accountId.eq(id), p.accountType.eq(accountType)))
                    .deleteAndCount();
            }
            await tx.orm.public.EmailVerificationTokens.where((t) => t.userId.eq(id)).deleteAndCount();
            await tx.orm.public.PasswordResetTokens.where((t) => t.userId.eq(id)).deleteAndCount();
            await tx.orm.public.LoginOtps.where((o) => o.accountId.eq(id)).deleteAndCount();
            await tx.orm.public.UserProfiles.where((p) => p.userId.eq(id)).deleteAndCount();

            if (targetTable === "users") {
                await tx.orm.public.Users.where((u) => u.id.eq(id)).delete();
            } else if (targetTable === "organisation") {
                await tx.orm.public.Organisation.where((o) => o.id.eq(id)).delete();
            } else if (targetTable === "professionals") {
                await tx.orm.public.Professionals.where((p) => p.id.eq(id)).delete();
            } else if (targetTable === "admins") {
                await tx.orm.public.AdminEmailVerificationTokens.where((t) => t.adminId.eq(id)).deleteAll();
                await tx.orm.public.Admins.where((a) => a.id.eq(id)).delete();
            }
        });

        logAdminAction(req, "USER_DELETED", {
            userId: id,
            table: targetTable,
            email: targetUser.email
        });

        return res.status(200).json({
            message: "User deleted successfully"
        });

    } catch (error) {
        console.error("Error deleting user:", error);
        return res.status(500).json({
            message: "Server error"
        });
    }
};

/**
 * 6. TOGGLE 2FA
 * PATCH /api/admin/users/:id/2fa
 */
const toggleUser2FA = async (req, res) => {
    try {
        const { db } = await prisma8Promise;
        const { id } = req.params;
        const { enabled, two_factor_enabled } = req.body;
        const requestedSource = req.query.table || req.query.user_type || req.query.userType || req.body.table || req.body.user_type || null;

        if (!id || !UUID_REGEX.test(id)) {
            return res.status(400).json({
                message: "Invalid user ID format"
            });
        }

        // Safe boolean evaluation preventing string coercion bugs
        const flag = enabled !== undefined ? safeParseBoolean(enabled) : safeParseBoolean(two_factor_enabled);

        const resolved = await resolveUserCategory(id, requestedSource);
        if (resolved.error) {
            if (resolved.error === "invalid_source" || resolved.error === "ambiguous") {
                return res.status(400).json({ message: resolved.message });
            }
            return res.status(404).json({ message: resolved.message });
        }

        const targetTable = resolved.table;
        if (!ALLOWED_TABLES.includes(targetTable)) {
            return res.status(400).json({ message: "Invalid target table" });
        }

        let updatedRow = resolved.user;

        try {
            const plan = db.raw.sql([`UPDATE "${targetTable}" SET two_factor_enabled = `, ', updated_at = CURRENT_TIMESTAMP WHERE id = ', '::uuid'], flag, id).affectedCount().build();
            await db.runtime().execute(plan);
            updatedRow.two_factor_enabled = flag;
            updatedRow.updated_at = new Date();
        } catch (rawErr) {
            console.warn(`[adminUsersController] 2FA column update fallback on ${targetTable}:`, rawErr.message);
            if (targetTable === "users") {
                updatedRow = await db.orm.public.Users.where((u) => u.id.eq(id)).update({ updatedAt: now() });
            } else if (targetTable === "organisation") {
                updatedRow = await db.orm.public.Organisation.where((o) => o.id.eq(id)).update({ updatedAt: now() });
            } else if (targetTable === "professionals") {
                updatedRow = await db.orm.public.Professionals.where((p) => p.id.eq(id)).update({ updatedAt: now() });
            }
            if (!updatedRow) {
                updatedRow = resolved.user;
            }
            updatedRow.two_factor_enabled = flag;
        }
        updatedRow._table = targetTable;

        const profile = await db.orm.public.UserProfiles.where((p) => p.userId.eq(id)).first();

        logAdminAction(req, "USER_2FA_TOGGLED", {
            userId: id,
            table: targetTable,
            twoFactorEnabled: flag
        });

        const formatted = formatUserResponse(updatedRow, profile);

        return res.status(200).json({
            message: `Two-factor authentication ${flag ? "enabled" : "disabled"} successfully`,
            data: formatted,
            user: formatted
        });

    } catch (error) {
        console.error("Error toggling user 2FA:", error);
        return res.status(500).json({
            message: "Server error"
        });
    }
};

/**
 * 7. ADMIN RESET USER PASSWORD
 * POST /api/admin/users/:id/reset-password
 */
const adminResetPassword = async (req, res) => {
    try {
        const { db } = await prisma8Promise;
        const { id } = req.params;
        const { new_password, newPassword, password } = req.body;
        const requestedSource = req.query.table || req.query.user_type || req.query.userType || req.body.table || req.body.user_type || null;

        if (!id || !UUID_REGEX.test(id)) {
            return res.status(400).json({
                message: "Invalid user ID format"
            });
        }

        const pwd = new_password || newPassword || password;
        const pwdCheck = validatePassword(pwd);
        if (!pwdCheck.valid) {
            return res.status(400).json({ message: pwdCheck.message });
        }

        const resolved = await resolveUserCategory(id, requestedSource);
        if (resolved.error) {
            if (resolved.error === "invalid_source" || resolved.error === "ambiguous") {
                return res.status(400).json({ message: resolved.message });
            }
            return res.status(404).json({ message: resolved.message });
        }

        const targetTable = resolved.table;
        const targetUser = resolved.user;
        if (!ALLOWED_TABLES.includes(targetTable)) {
            return res.status(400).json({ message: "Invalid target table" });
        }

        const saltRounds = getBcryptRounds();
        const passwordHash = await bcrypt.hash(pwd, saltRounds);

        // Transactional password update and comprehensive token/session invalidation
        await db.transaction(async (tx) => {
            if (targetTable === "users") {
                await tx.orm.public.Users.where((u) => u.id.eq(id)).update({
                    passwordHash,
                    updatedAt: now()
                });
            } else if (targetTable === "organisation") {
                await tx.orm.public.Organisation.where((o) => o.id.eq(id)).update({
                    passwordHash,
                    updatedAt: now()
                });
            } else if (targetTable === "professionals") {
                await tx.orm.public.Professionals.where((p) => p.id.eq(id)).update({
                    passwordHash,
                    updatedAt: now()
                });
            } else if (targetTable === "admins") {
                await tx.orm.public.Admins.where((a) => a.id.eq(id)).update({
                    passwordHash,
                    tokenVersion: (targetUser.tokenVersion ?? 0) + 1,
                    isEmailVerified: true,
                    updatedAt: now()
                });
                await tx.orm.public.AdminEmailVerificationTokens.where((t) => t.adminId.eq(id)).deleteAll();
            }

            // Invalidate password reset tokens, active login OTPs, and email verification tokens
            await tx.orm.public.PasswordResetTokens.where((t) => t.userId.eq(id)).deleteAndCount();
            await tx.orm.public.LoginOtps.where((o) => o.accountId.eq(id)).deleteAndCount();
            await tx.orm.public.EmailVerificationTokens.where((t) => t.userId.eq(id)).deleteAndCount();
        });

        logAdminAction(req, "USER_PASSWORD_RESET", {
            userId: id,
            table: targetTable
        });

        return res.status(200).json({
            message: "User password reset successfully"
        });

    } catch (error) {
        console.error("Error resetting user password:", error);
        return res.status(500).json({
            message: "Server error"
        });
    }
};

/**
 * Formats a single user row across any of the 4 models for CSV export.
 * Excludes sensitive fields (passwords, tokens, secrets).
 */
const formatUserForCsv = (row, table) => {
    let name = row.name || row.fullName || row.full_name || row.username || "";
    let role = "";
    let accountType = table;
    let status = row.currentStatus || row.current_status || (table === "admins" ? "active" : "");
    let orgOrCompany = "";
    let department = row.department || "";
    let designationOrDetails = "";

    if (table === "users") {
        role = "learner";
        designationOrDetails = row.currentlyDoing || row.currently_doing || "";
    } else if (table === "organisation") {
        role = row.userType || row.user_type || "student";
        orgOrCompany = row.collegeName || row.college_name || "";
        const parts = [];
        if (row.year) parts.push(`Year: ${row.year}`);
        if (row.designation) parts.push(`Designation: ${row.designation}`);
        designationOrDetails = parts.join(", ");
    } else if (table === "professionals") {
        role = row.userType || row.user_type || "professional";
        orgOrCompany = row.companyName || row.company_name || "";
        designationOrDetails = row.designation || "";
    } else if (table === "admins") {
        role = row.adminRole || row.admin_role || "admin";
        accountType = "admins";
        status = "active";
    }

    const formatDate = (val) => toIso(val) || "";

    return {
        id: row.id || "",
        name: name,
        username: row.username || "",
        email: row.email || "",
        role: role,
        account_type: accountType,
        status: status,
        contact_number: row.contactNumber || row.contact_number || "",
        is_email_verified: Boolean(row.isEmailVerified !== undefined ? row.isEmailVerified : row.is_email_verified),
        organization_or_company: orgOrCompany,
        department: department,
        designation_or_details: designationOrDetails,
        linkedin_profile: row.linkedinProfile || row.linkedin_profile || "",
        last_active_at: formatDate(row.lastActiveAt || row.last_active_at || row.updatedAt || row.updated_at),
        created_at: formatDate(row.createdAt || row.created_at)
    };
};

/**
 * 8. EXPORT USERS TO CSV
 * GET /api/admin/users/export
 * Generates an RFC 4180 compliant CSV of platform users, optionally filtered by role.
 * Accessible only by superior admins via adminProtect and requireSuperiorAdmin.
 * Strictly excludes password hashes, tokens, OTPs, and authentication secrets.
 */
const exportUsersCsv = async (req, res) => {
    try {
        const { db } = await prisma8Promise;

        const rawRole = req.query.role || req.query.user_type || req.query.userType || "";
        const roleParam = String(rawRole).trim().toLowerCase().slice(0, 50);

        if (roleParam && roleParam !== "all" && !ALLOWED_EXPORT_ROLES.includes(roleParam)) {
            return res.status(400).json({
                message: "Invalid role parameter. Supported roles: learner, student, faculty, professional, recruiter, admin, superior_admin"
            });
        }

        let includeUsers = true;
        let includeOrg = true;
        let includeProf = true;
        let includeAdmins = true;

        let orgFilter = null;
        let profFilter = null;
        let adminFilter = null;

        if (roleParam && roleParam !== "all") {
            if (roleParam === "learner" || roleParam === "users") {
                includeOrg = false;
                includeProf = false;
                includeAdmins = false;
            } else if (roleParam === "student" || roleParam === "faculty") {
                includeUsers = false;
                includeProf = false;
                includeAdmins = false;
                orgFilter = roleParam;
            } else if (roleParam === "organisation" || roleParam === "organization") {
                includeUsers = false;
                includeProf = false;
                includeAdmins = false;
            } else if (roleParam === "professional" || roleParam === "recruiter") {
                includeUsers = false;
                includeOrg = false;
                includeAdmins = false;
                profFilter = roleParam;
            } else if (roleParam === "professionals") {
                includeUsers = false;
                includeOrg = false;
                includeAdmins = false;
            } else if (roleParam === "admin" || roleParam === "superior_admin") {
                includeUsers = false;
                includeOrg = false;
                includeProf = false;
                adminFilter = roleParam;
            } else if (roleParam === "admins") {
                includeUsers = false;
                includeOrg = false;
                includeProf = false;
            }
        }

        const fetchPromises = [];

        if (includeUsers) {
            fetchPromises.push(
                db.orm.public.Users
                    .select(
                        "id",
                        "username",
                        "email",
                        "contactNumber",
                        "isEmailVerified",
                        "currentStatus",
                        "lastActiveAt",
                        "createdAt",
                        "currentlyDoing",
                        "linkedinProfile"
                    )
                    .all()
                    .then((rows) => rows.map((r) => ({ ...r, _table: "users" })))
            );
        }

        if (includeOrg) {
            let query = db.orm.public.Organisation
                .select(
                    "id",
                    "username",
                    "email",
                    "contactNumber",
                    "isEmailVerified",
                    "currentStatus",
                    "userType",
                    "lastActiveAt",
                    "collegeName",
                    "department",
                    "year",
                    "designation",
                    "linkedinProfile",
                    "createdAt"
                );

            if (orgFilter) {
                query = query.where((m) => m.userType.ilike(orgFilter));
            }

            fetchPromises.push(
                query.all().then((rows) => rows.map((r) => ({ ...r, _table: "organisation" })))
            );
        }

        if (includeProf) {
            let query = db.orm.public.Professionals
                .select(
                    "id",
                    "name",
                    "fullName",
                    "username",
                    "email",
                    "contactNumber",
                    "userType",
                    "companyName",
                    "designation",
                    "isEmailVerified",
                    "currentStatus",
                    "lastActiveAt",
                    "linkedinProfile",
                    "createdAt"
                );

            if (profFilter) {
                query = query.where((m) => m.userType.ilike(profFilter));
            }

            fetchPromises.push(
                query.all().then((rows) => rows.map((r) => ({ ...r, _table: "professionals" })))
            );
        }

        if (includeAdmins) {
            let query = db.orm.public.Admins
                .select(
                    "id",
                    "name",
                    "username",
                    "email",
                    "adminRole",
                    "isEmailVerified",
                    "createdAt",
                    "updatedAt"
                );

            if (adminFilter) {
                query = query.where((a) => a.adminRole.eq(adminFilter));
            }

            fetchPromises.push(
                query.all().then((rows) => rows.map((r) => ({ ...r, _table: "admins" })))
            );
        }

        const results = await Promise.all(fetchPromises);
        const combinedRows = results.flat();

        // Sort rows descending by createdAt
        sortRowsInMemory(combinedRows, "created_at", "DESC");

        const formattedRows = combinedRows.map((row) => formatUserForCsv(row, row._table));
        const csvOutput = generateCsv(CSV_EXPORT_COLUMNS, formattedRows);

        const safeRoleTag = (roleParam && roleParam !== "all")
            ? roleParam.replace(/[^a-z0-9_-]/gi, "")
            : "all";
        const dateStr = new Date().toISOString().split("T")[0];
        const filename = `users-${safeRoleTag}-${dateStr}.csv`;

        logAdminAction(req, "USERS_CSV_EXPORTED", {
            role: safeRoleTag,
            exported_count: formattedRows.length
        });

        res.setHeader("Content-Type", "text/csv; charset=utf-8");
        res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
        res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
        res.setHeader("Pragma", "no-cache");
        res.setHeader("Expires", "0");

        return res.status(200).send(csvOutput);

    } catch (error) {
        console.error("Error exporting users to CSV:", error);
        return res.status(500).json({
            message: "Server error"
        });
    }
};

module.exports = {
    listUsers,
    getUser,
    createUser,
    updateUser,
    deleteUser,
    toggleUser2FA,
    adminResetPassword,
    exportUsersCsv
};
