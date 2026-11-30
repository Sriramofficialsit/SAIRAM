
const { now, toIso } = require("../../utils/dbTime");
const pool = require("../../config/db");
const { findDisplayNames } = require("../../services/accountService");
const chatModeration = require("../../services/chatModerationService");
// Prisma 8 runtime is ESM, so load it dynamically from this CommonJS controller.
const prisma8Promise = Promise.all([
    import("../../prisma/db.mjs"),
    import("@prisma/orm-postgres/orm-client")
]).then(([{ db }, { or, and, not }]) => ({ db, or, and, not }));

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VALID_ORG_TYPES = Object.freeze(["college", "company"]);
const VALID_ORG_STATUSES = Object.freeze(["active", "inactive"]);

const MIN_ORG_NAME_LENGTH = 2;
const MAX_ORG_NAME_LENGTH = 200;

/**
 * Escapes characters for SQL LIKE / ILIKE patterns to avoid unintended wildcards.
 */
const escapeLike = (str) => String(str).replace(/[_%\\]/g, "\\$&");

/**
 * Structured Security Audit Logger.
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

    // Also into the shared admin audit log (admin portal → Squads safety → Audit log)
    const admin = (req && req.admin) || {};
    if (admin.adminId) {
        const name = details.name ? ` "${details.name}"` : "";
        const note = action === "ORGANIZATION_UPDATED"
            ? `fields: ${(details.updated_fields || []).filter((f) => f !== "updatedAt").join(", ") || "none"}`
              + (details.status_changed_to_inactive ? `; ${details.members_deactivated} member(s) set inactive` : "")
              + (details.status_changed_to_active ? `; ${details.members_reactivated} member(s) restored` : "")
            : `${details.type || ""}${name}`.trim();
        Promise.resolve()
            .then(() => chatModeration.logAction({
                adminId: admin.adminId,
                action: action.toLowerCase().replace("organization_", "organization."),
                ...(details.organization_id ? { targetKey: `organization:${details.organization_id}` } : {}),
                note
            }))
            .catch((error) => console.error("Failed to write shared audit log:", error.message));
    }
};

// Who belongs to an organization. A college's members are `organisation`
// accounts linked by organization_id, or (older accounts) whose college_name
// is the organization's name; a company's are `professionals` whose
// company_name is its name. Names compare case-insensitively and exactly.
// Used for the member count, the member list and the delete guard, so they agree.
// params(org) are the source's own query values; where(n) numbers them from $n
// (an unused parameter would make Postgres fail: it can't infer its type).
const MEMBER_SOURCES = {
    college: {
        table: "organisation",
        accountType: "organisation",
        params: (org) => [org.id, org.name.trim()],
        where: (n) => `(m.organization_id = $${n}::uuid OR lower(m.college_name) = lower($${n + 1}))`
    },
    company: {
        table: "professionals",
        accountType: "professionals",
        params: (org) => [org.name.trim()],
        where: (n) => `lower(m.company_name) = lower($${n})`
    }
};

/**
 * Calculates member count for an organization based on its type and unique name.
 */
const calculateMemberCount = async (db, org) => {
    if (!org || !org.name) return 0;
    const source = MEMBER_SOURCES[org.type];
    if (!source) return 0;
    const { rows } = await pool.query(
        `SELECT count(*)::int AS n FROM public.${source.table} m WHERE ${source.where(1)}`,
        source.params(org)
    );
    return rows[0].n;
};

// Private CTF events per organization: { [organizationId]: count }
const countEvents = async (ids) => {
    if (ids.length === 0) return {};
    const { rows } = await pool.query(
        "SELECT organization_id, count(*)::int AS n FROM public.ctf_events WHERE organization_id = ANY($1::uuid[]) GROUP BY organization_id",
        [ids]
    );
    return Object.fromEntries(rows.map((r) => [r.organization_id, r.n]));
};

const eventPhase = (startsAt, endsAt, status) => {
    if (status !== "published") return "draft";
    const t = Date.now();
    if (t < new Date(startsAt).getTime()) return "upcoming";
    if (t < new Date(endsAt).getTime()) return "live";
    return "ended";
};

/**
 * Checks for duplicate organization name case-insensitively.
 */
const checkDuplicateOrgName = async (db, name, excludeId = null) => {
    const clean = String(name).trim();
    const existing = await db.orm.public.Organizations
        .where((o) => o.name.ilike(escapeLike(clean)))
        .select("id", "name")
        .first();

    if (existing && (!excludeId || existing.id !== excludeId)) {
        return true;
    }
    return false;
};

/**
 * Formats an organization record for API responses.
 */
const formatOrgResponse = (org, memberCount = 0, eventCount = 0) => ({
    id: org.id,
    name: org.name,
    type: org.type,
    status: org.status,
    member_count: memberCount,
    members: memberCount,
    event_count: eventCount,
    created_at: toIso(org.createdAt),
    updated_at: toIso(org.updatedAt)
});

/**
 * 1. LIST ORGANIZATIONS
 * GET /api/admin/organizations
 */
const listOrganizations = async (req, res) => {
    try {
        const { db } = await prisma8Promise;

        let {
            page = 1,
            limit = 10,
            per_page,
            search = "",
            type = "",
            status = "",
            sort_by = "created_at",
            sort_order = "DESC"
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
        const sortDir = String(sort_order).toUpperCase() === "ASC" ? "ASC" : "DESC";
        const isAsc = sortDir === "ASC";

        const typeFilter = String(type || "").trim().toLowerCase();
        const statusFilter = String(status || "").trim().toLowerCase();
        const searchFilter = String(search || "").trim();

        let query = db.orm.public.Organizations;

        if (typeFilter && VALID_ORG_TYPES.includes(typeFilter)) {
            query = query.where((o) => o.type.eq(typeFilter));
        }

        if (statusFilter && VALID_ORG_STATUSES.includes(statusFilter)) {
            query = query.where((o) => o.status.eq(statusFilter));
        }

        if (searchFilter) {
            const pattern = `%${escapeLike(searchFilter)}%`;
            query = query.where((o) => o.name.ilike(pattern));
        }

        // Apply sorting
        query = query.orderBy((o) => {
            if (sortCol === "name") {
                return isAsc ? o.name.asc() : o.name.desc();
            } else if (sortCol === "type") {
                return isAsc ? o.type.asc() : o.type.desc();
            } else if (sortCol === "status") {
                return isAsc ? o.status.asc() : o.status.desc();
            } else if (sortCol === "updated_at") {
                return isAsc ? o.updatedAt.asc() : o.updatedAt.desc();
            }
            return isAsc ? o.createdAt.asc() : o.createdAt.desc();
        });

        // Compute total matching count and overall stats
        const [totalAgg, totalAll, activeAgg, inactiveAgg, collegeAgg, companyAgg] = await Promise.all([
            query.aggregate((a) => ({ count: a.count() })),
            db.orm.public.Organizations.aggregate((a) => ({ count: a.count() })),
            db.orm.public.Organizations.where((o) => o.status.eq("active")).aggregate((a) => ({ count: a.count() })),
            db.orm.public.Organizations.where((o) => o.status.eq("inactive")).aggregate((a) => ({ count: a.count() })),
            db.orm.public.Organizations.where((o) => o.type.eq("college")).aggregate((a) => ({ count: a.count() })),
            db.orm.public.Organizations.where((o) => o.type.eq("company")).aggregate((a) => ({ count: a.count() }))
        ]);

        const total = Number(totalAgg?.count || 0);
        const totalPages = Math.ceil(total / limit) || 1;

        const pagedRows = await query.offset(offset).limit(limit).all();

        // Member counts (in parallel) and private CTF events for the current page
        const events = await countEvents(pagedRows.map((row) => row.id));
        const formattedList = await Promise.all(
            pagedRows.map(async (row) => {
                const memberCount = await calculateMemberCount(db, row);
                return formatOrgResponse(row, memberCount, events[row.id] || 0);
            })
        );

        const stats = {
            total: Number(totalAll?.count || 0),
            active: Number(activeAgg?.count || 0),
            inactive: Number(inactiveAgg?.count || 0),
            colleges: Number(collegeAgg?.count || 0),
            companies: Number(companyAgg?.count || 0)
        };

        return res.status(200).json({
            success: true,
            message: "Organizations fetched successfully",
            data: formattedList,
            organizations: formattedList,
            pagination: {
                page,
                current_page: page,
                limit,
                per_page: limit,
                total,
                total_pages: totalPages
            },
            stats
        });

    } catch (error) {
        console.error("Error listing organizations:", error);
        return res.status(500).json({
            message: "Server error"
        });
    }
};

/**
 * 2. GET SINGLE ORGANIZATION
 * GET /api/admin/organizations/:id
 */
const getOrganization = async (req, res) => {
    try {
        const { db } = await prisma8Promise;
        const { id } = req.params;

        if (!id || !UUID_REGEX.test(id)) {
            return res.status(400).json({
                message: "Invalid organization ID format"
            });
        }

        const org = await db.orm.public.Organizations.where((o) => o.id.eq(id)).first();

        if (!org) {
            return res.status(404).json({
                message: "Organization not found"
            });
        }

        const memberCount = await calculateMemberCount(db, org);

        // Breakdown by role, member statuses, and the organization's private CTF events
        const source = MEMBER_SOURCES[org.type];
        const [byType, eventRows] = await Promise.all([
            source
                ? pool.query(
                    `SELECT lower(COALESCE(m.user_type, '')) AS user_type, m.current_status, count(*)::int AS n
                       FROM public.${source.table} m WHERE ${source.where(1)}
                      GROUP BY 1, 2`,
                    source.params(org)
                ).then((r) => r.rows)
                : [],
            pool.query(
                `SELECT id, title, starts_at, ends_at, status FROM public.ctf_events
                  WHERE organization_id = $1 ORDER BY starts_at DESC`,
                [org.id]
            ).then((r) => r.rows)
        ]);
        const formatted = formatOrgResponse(org, memberCount, eventRows.length);
        const sum = (fn) => byType.filter(fn).reduce((n, r) => n + r.n, 0);

        if (org.type === "college") {
            formatted.breakdown = { students: sum((r) => r.user_type === "student"), faculty: sum((r) => r.user_type === "faculty") };
        } else if (org.type === "company") {
            formatted.breakdown = { professionals: sum((r) => r.user_type === "professional"), recruiters: sum((r) => r.user_type === "recruiter") };
        }
        formatted.member_status = { active: sum((r) => r.current_status === "active"), inactive: sum((r) => r.current_status !== "active") };
        formatted.events = eventRows.map((e) => ({
            id: e.id,
            title: e.title,
            starts_at: new Date(e.starts_at).toISOString(),
            ends_at: new Date(e.ends_at).toISOString(),
            phase: eventPhase(e.starts_at, e.ends_at, e.status)
        }));

        return res.status(200).json({
            success: true,
            message: "Organization fetched successfully",
            data: formatted,
            organization: formatted
        });

    } catch (error) {
        console.error("Error getting organization:", error);
        return res.status(500).json({
            message: "Server error"
        });
    }
};

/**
 * 3. CREATE ORGANIZATION
 * POST /api/admin/organizations
 */
const createOrganization = async (req, res) => {
    try {
        const { db } = await prisma8Promise;
        const { name, organizationName, collegeName, type, status = "active" } = req.body || {};

        const rawName = name || organizationName || collegeName;
        if (!rawName || typeof rawName !== "string") {
            return res.status(400).json({
                message: "Organization name is required and must be a string"
            });
        }

        const cleanName = rawName.trim();
        if (cleanName.length < MIN_ORG_NAME_LENGTH || cleanName.length > MAX_ORG_NAME_LENGTH) {
            return res.status(400).json({
                message: `Organization name must be between ${MIN_ORG_NAME_LENGTH} and ${MAX_ORG_NAME_LENGTH} characters`
            });
        }

        if (!type || typeof type !== "string") {
            return res.status(400).json({
                message: `Organization type is required. Allowed types: ${VALID_ORG_TYPES.join(", ")}`
            });
        }

        const cleanType = type.trim().toLowerCase();
        if (!VALID_ORG_TYPES.includes(cleanType)) {
            return res.status(400).json({
                message: `Invalid organization type. Allowed types: ${VALID_ORG_TYPES.join(", ")}`
            });
        }

        const cleanStatus = String(status || "active").trim().toLowerCase();
        if (!VALID_ORG_STATUSES.includes(cleanStatus)) {
            return res.status(400).json({
                message: `Invalid organization status. Allowed statuses: ${VALID_ORG_STATUSES.join(", ")}`
            });
        }

        // Duplicate name check
        const isDuplicate = await checkDuplicateOrgName(db, cleanName);
        if (isDuplicate) {
            return res.status(409).json({
                message: "An organization with this name already exists"
            });
        }

        // Create organization
        const created = await db.orm.public.Organizations.create({
            name: cleanName,
            type: cleanType,
            status: cleanStatus,
            createdAt: now(),
            updatedAt: now()
        });

        // If it's a college, also synchronize to Colleges table if not already present
        if (cleanType === "college") {
            try {
                const existingCollege = await db.orm.public.Colleges.where((c) => c.collegeName.ilike(escapeLike(cleanName))).first();
                if (!existingCollege) {
                    await db.orm.public.Colleges.create({ collegeName: cleanName });
                }
            } catch (_) {
                // Ignore duplicate constraint if already present
            }
        }

        logAdminAction(req, "ORGANIZATION_CREATED", {
            organization_id: created.id,
            name: cleanName,
            type: cleanType,
            status: cleanStatus
        });

        const formatted = formatOrgResponse(created, 0);

        return res.status(201).json({
            success: true,
            message: "Organization created successfully",
            data: formatted,
            organization: formatted
        });

    } catch (error) {
        console.error("Error creating organization:", error);
        return res.status(500).json({
            message: "Server error"
        });
    }
};

/**
 * 4. UPDATE ORGANIZATION
 * PUT /api/admin/organizations/:id
 * PATCH /api/admin/organizations/:id
 *
 * If status changes to 'inactive', automatically disables all associated members
 * and immediately revokes their active sessions in a single database transaction.
 */
const updateOrganization = async (req, res) => {
    try {
        const { db } = await prisma8Promise;
        const { id } = req.params;

        if (!id || !UUID_REGEX.test(id)) {
            return res.status(400).json({
                message: "Invalid organization ID format"
            });
        }

        const existing = await db.orm.public.Organizations.where((o) => o.id.eq(id)).first();
        if (!existing) {
            return res.status(404).json({
                message: "Organization not found"
            });
        }

        const { name, organizationName, collegeName, type, status } = req.body || {};

        const data = {};
        const oldName = existing.name;
        let newName = oldName;

        // Name validation
        const rawName = name !== undefined ? name : (organizationName !== undefined ? organizationName : collegeName);
        if (rawName !== undefined) {
            if (typeof rawName !== "string") {
                return res.status(400).json({ message: "Organization name must be a string" });
            }
            const cleanName = rawName.trim();
            if (cleanName.length < MIN_ORG_NAME_LENGTH || cleanName.length > MAX_ORG_NAME_LENGTH) {
                return res.status(400).json({
                    message: `Organization name must be between ${MIN_ORG_NAME_LENGTH} and ${MAX_ORG_NAME_LENGTH} characters`
                });
            }
            if (cleanName.toLowerCase() !== existing.name.toLowerCase()) {
                const isDup = await checkDuplicateOrgName(db, cleanName, id);
                if (isDup) {
                    return res.status(409).json({ message: "An organization with this name already exists" });
                }
            }
            data.name = cleanName;
            newName = cleanName;
        }

        // Type validation
        if (type !== undefined) {
            const cleanType = String(type).trim().toLowerCase();
            if (!VALID_ORG_TYPES.includes(cleanType)) {
                return res.status(400).json({
                    message: `Invalid organization type. Allowed types: ${VALID_ORG_TYPES.join(", ")}`
                });
            }
            if (cleanType !== existing.type) {
                const currentMembers = await calculateMemberCount(db, existing);
                if (currentMembers > 0) {
                    return res.status(400).json({
                        message: "Cannot change organization type while members are attached to it"
                    });
                }
                data.type = cleanType;
            }
        }

        // Status validation
        let statusChangedToInactive = false;
        let statusChangedToActive = false;
        if (status !== undefined) {
            const cleanStatus = String(status).trim().toLowerCase();
            if (!VALID_ORG_STATUSES.includes(cleanStatus)) {
                return res.status(400).json({
                    message: `Invalid organization status. Allowed statuses: ${VALID_ORG_STATUSES.join(", ")}`
                });
            }
            data.status = cleanStatus;
            if (existing.status === "active" && cleanStatus === "inactive") {
                statusChangedToInactive = true;
            } else if (existing.status === "inactive" && cleanStatus === "active") {
                statusChangedToActive = true;
            }
        }

        data.updatedAt = now();

        let updatedOrg;
        let disabledMembersCount = 0;
        let reactivatedMembersCount = 0;

        // Perform updates within a transaction to maintain atomic consistency
        await db.transaction(async (tx) => {
            updatedOrg = await tx.orm.public.Organizations.where((o) => o.id.eq(id)).update(data);

            // If name changed, synchronize member affiliations
            if (data.name && data.name !== oldName) {
                const targetType = data.type || existing.type;
                if (targetType === "college") {
                    await tx.orm.public.Organisation
                        .where((u) => u.collegeName.ilike(oldName))
                        .update({
                            collegeName: data.name,
                            updatedAt: now()
                        });
                    // Also update in Colleges table if present
                    await tx.orm.public.Colleges
                        .where((c) => c.collegeName.ilike(oldName))
                        .update({ collegeName: data.name });
                } else if (targetType === "company") {
                    await tx.orm.public.Professionals
                        .where((p) => p.companyName.ilike(oldName))
                        .update({
                            companyName: data.name,
                            updatedAt: now()
                        });
                }
            }

            // Option B: If organization became inactive, set only active members to 'inactive' and record them for restoration
            if (statusChangedToInactive) {
                const targetType = data.type || existing.type;
                const lookupName = data.name || existing.name;

                // Pre-fetch already tracked user IDs for this org to prevent duplicate key errors that abort the transaction
                const existingTracked = await tx.orm.public.OrganizationSuspendedMembers
                    .where((s) => s.organizationId.eq(id))
                    .select("userId")
                    .all();
                const trackedSet = new Set(existingTracked.map((r) => r.userId));

                if (targetType === "college") {
                    // Only select currently active members so individually suspended/banned users are not tracked
                    const [fkUsers, nameUsers] = await Promise.all([
                        tx.orm.public.Organisation
                            .where((u) => u.organizationId.eq(id))
                            .where((u) => u.currentStatus.eq("active"))
                            .select("id", "tokenVersion")
                            .all(),
                        tx.orm.public.Organisation
                            .where((u) => u.collegeName.ilike(lookupName))
                            .where((u) => u.currentStatus.eq("active"))
                            .select("id", "tokenVersion")
                            .all()
                    ]);

                    const userMap = new Map();
                    for (const u of [...fkUsers, ...nameUsers]) {
                        userMap.set(u.id, u);
                    }
                    const affected = Array.from(userMap.values());

                    for (const user of affected) {
                        if (!trackedSet.has(user.id)) {
                            await tx.orm.public.OrganizationSuspendedMembers.create({
                                organizationId: id,
                                userId: user.id,
                                userTable: "organisation",
                                suspendedAt: now()
                            });
                            trackedSet.add(user.id);
                        }

                        await tx.orm.public.Organisation.where((u) => u.id.eq(user.id)).update({
                            currentStatus: "inactive",
                            tokenVersion: (user.tokenVersion ?? 0) + 1,
                            updatedAt: now()
                        });
                    }
                    disabledMembersCount = affected.length;
                } else if (targetType === "company") {
                    const affected = await tx.orm.public.Professionals
                        .where((p) => p.companyName.ilike(lookupName))
                        .where((p) => p.currentStatus.eq("active"))
                        .select("id", "tokenVersion")
                        .all();

                    for (const user of affected) {
                        if (!trackedSet.has(user.id)) {
                            await tx.orm.public.OrganizationSuspendedMembers.create({
                                organizationId: id,
                                userId: user.id,
                                userTable: "professionals",
                                suspendedAt: now()
                            });
                            trackedSet.add(user.id);
                        }

                        await tx.orm.public.Professionals.where((p) => p.id.eq(user.id)).update({
                            currentStatus: "inactive",
                            tokenVersion: (user.tokenVersion ?? 0) + 1,
                            updatedAt: now()
                        });
                    }
                    disabledMembersCount = affected.length;
                }
            }

            // Option B: If organization became active again, reactivate ONLY the members that were suspended by this organization
            if (statusChangedToActive) {
                const suspendedRecords = await tx.orm.public.OrganizationSuspendedMembers
                    .where((s) => s.organizationId.eq(id))
                    .all();

                for (const record of suspendedRecords) {
                    if (record.userTable === "organisation") {
                        const user = await tx.orm.public.Organisation
                            .where((u) => u.id.eq(record.userId))
                            .select("id", "currentStatus")
                            .first();

                        if (user && (user.currentStatus === "inactive" || user.currentStatus === "disabled")) {
                            await tx.orm.public.Organisation.where((u) => u.id.eq(record.userId)).update({
                                currentStatus: "active",
                                updatedAt: now()
                            });
                            reactivatedMembersCount++;
                        }
                    } else if (record.userTable === "professionals") {
                        const user = await tx.orm.public.Professionals
                            .where((p) => p.id.eq(record.userId))
                            .select("id", "currentStatus")
                            .first();

                        if (user && (user.currentStatus === "inactive" || user.currentStatus === "disabled")) {
                            await tx.orm.public.Professionals.where((p) => p.id.eq(record.userId)).update({
                                currentStatus: "active",
                                updatedAt: now()
                            });
                            reactivatedMembersCount++;
                        }
                    }
                }

                // Clean up the suspension tracking records for this organization
                await tx.orm.public.OrganizationSuspendedMembers
                    .where((s) => s.organizationId.eq(id))
                    .deleteAll();
            }
        });

        const memberCount = await calculateMemberCount(db, updatedOrg || existing);

        logAdminAction(req, "ORGANIZATION_UPDATED", {
            organization_id: id,
            updated_fields: Object.keys(data),
            status_changed_to_inactive: statusChangedToInactive,
            status_changed_to_active: statusChangedToActive,
            members_deactivated: disabledMembersCount,
            members_reactivated: reactivatedMembersCount
        });

        let responseMessage = "Organization updated successfully";
        if (statusChangedToInactive) {
            responseMessage = `Organization updated successfully. ${disabledMembersCount} associated member account(s) have been set to inactive.`;
        } else if (statusChangedToActive) {
            responseMessage = `Organization updated successfully. ${reactivatedMembersCount} associated member account(s) have been restored to active status.`;
        }

        const formatted = formatOrgResponse(updatedOrg || existing, memberCount);

        return res.status(200).json({
            success: true,
            message: responseMessage,
            data: formatted,
            organization: formatted
        });

    } catch (error) {
        console.error("Error updating organization:", error);
        return res.status(500).json({
            message: "Server error"
        });
    }
};

/**
 * 5. DELETE ORGANIZATION
 * DELETE /api/admin/organizations/:id
 *
 * Prevents hard deletion if organization has associated members.
 */
const deleteOrganization = async (req, res) => {
    try {
        const { db } = await prisma8Promise;
        const { id } = req.params;

        if (!id || !UUID_REGEX.test(id)) {
            return res.status(400).json({
                message: "Invalid organization ID format"
            });
        }

        const existing = await db.orm.public.Organizations.where((o) => o.id.eq(id)).first();
        if (!existing) {
            return res.status(404).json({
                message: "Organization not found"
            });
        }

        // Safety verification: Prevent deletion if members are associated
        const memberCount = await calculateMemberCount(db, existing);
        if (memberCount > 0) {
            return res.status(400).json({
                message: `Cannot delete organization with ${memberCount} associated member(s). Please reassign members or deactivate the organization instead.`
            });
        }

        // Its private CTF events would point at nothing (ctf_events.organization_id has no foreign key)
        const eventCount = (await countEvents([id]))[id] || 0;
        if (eventCount > 0) {
            return res.status(400).json({
                message: `Cannot delete organization with ${eventCount} private CTF event(s). Delete those events, or open them to everyone, on the CTF Events page first.`
            });
        }

        await db.orm.public.Organizations.where((o) => o.id.eq(id)).delete();

        logAdminAction(req, "ORGANIZATION_DELETED", {
            organization_id: id,
            name: existing.name,
            type: existing.type
        });

        return res.status(200).json({
            success: true,
            message: "Organization deleted successfully"
        });

    } catch (error) {
        console.error("Error deleting organization:", error);
        return res.status(500).json({
            message: "Server error"
        });
    }
};

/**
 * 6. LIST MEMBERS
 * GET /api/admin/organizations/:id/members?search=&role=&page=
 *
 * The accounts that belong to the organization (see MEMBER_SOURCES), newest
 * first, 20 per page. Superior admins only, like the Users page, so they see
 * the login username and email next to the public nickname.
 */
const MEMBERS_PER_PAGE = 20;

const listMembers = async (req, res) => {
    try {
        const { id } = req.params;
        if (!id || !UUID_REGEX.test(id)) {
            return res.status(400).json({ message: "Invalid organization ID format" });
        }
        const { rows: orgRows } = await pool.query("SELECT id, name, type FROM public.organizations WHERE id = $1", [id]);
        const org = orgRows[0];
        if (!org) return res.status(404).json({ message: "Organization not found" });

        const source = MEMBER_SOURCES[org.type];
        if (!source) return res.json({ members: [], pagination: { page: 1, total: 0, total_pages: 1 } });

        let page = parseInt(req.query.page, 10);
        if (isNaN(page) || page < 1) page = 1;
        if (page > 10000) page = 10000;
        const search = String(req.query.search || "").trim().slice(0, 100);
        const role = String(req.query.role || "").trim().toLowerCase();

        const params = source.params(org);
        const conditions = [source.where(1)];
        if (search) {
            params.push(`%${escapeLike(search)}%`);
            const p = `$${params.length}`;
            conditions.push(`(m.username ILIKE ${p} OR m.email ILIKE ${p} OR ap.nickname ILIKE ${p})`);
        }
        if (["student", "faculty", "professional", "recruiter"].includes(role)) {
            params.push(role);
            conditions.push(`lower(m.user_type) = $${params.length}`);
        }
        const from = `FROM public.${source.table} m
            LEFT JOIN public.account_profiles ap ON ap.account_id = m.id AND ap.account_type = '${source.accountType}'
            WHERE ${conditions.join(" AND ")}`;

        const [countRes, listRes] = await Promise.all([
            pool.query(`SELECT count(*)::int AS n ${from}`, params),
            pool.query(
                `SELECT m.id, m.username, m.email, m.user_type, m.current_status, m.is_email_verified, m.created_at
                 ${from} ORDER BY m.created_at DESC NULLS LAST LIMIT ${MEMBERS_PER_PAGE} OFFSET ${(page - 1) * MEMBERS_PER_PAGE}`,
                params
            )
        ]);

        const names = listRes.rows.length > 0
            ? await findDisplayNames(listRes.rows.map((r) => ({ accountType: source.accountType, id: r.id })))
            : new Map();

        const total = countRes.rows[0].n;
        return res.json({
            members: listRes.rows.map((r) => {
                const info = names.get(`${source.accountType}:${r.id}`) || {};
                return {
                    id: r.id,
                    table: source.table,
                    username: r.username,
                    email: r.email,
                    nickname: info.nickname || null,
                    avatar: info.avatar || null,
                    user_type: r.user_type ? String(r.user_type).toLowerCase() : null,
                    current_status: r.current_status,
                    is_email_verified: r.is_email_verified,
                    created_at: r.created_at ? new Date(r.created_at).toISOString() : null
                };
            }),
            pagination: { page, per_page: MEMBERS_PER_PAGE, total, total_pages: Math.ceil(total / MEMBERS_PER_PAGE) || 1 }
        });
    } catch (error) {
        console.error("Error listing organization members:", error);
        return res.status(500).json({ message: "Server error" });
    }
};

module.exports = {
    listMembers,
    listOrganizations,
    getOrganization,
    createOrganization,
    updateOrganization,
    deleteOrganization
};
