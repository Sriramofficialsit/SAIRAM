const moderation = require("../../services/chatModerationService");
const integrity = require("../../services/ctfIntegrityService");

// Squads safety for signed-in admins (adminProtect sets req.admin):
// reported chat messages, sanctions, the audit log and shared-flag alerts.
// Admins only ever see reported messages and their context, never whole chats.

const handle = (fn) => async (req, res) => {
    try {
        res.json(await fn(req));
    } catch (error) {
        if (error instanceof moderation.ModerationError || error instanceof integrity.IntegrityError) {
            return res.status(error.status).json({ message: error.message });
        }
        throw error;
    }
};

const ACCOUNT_TYPES = ["learner", "organisation", "professionals"];

module.exports = {
    // GET /api/admin/squads/reports?status=open|resolved
    listReports: handle(async (req) => ({
        items: await moderation.listReports({ status: String(req.query.status || "open") }),
        reasons: moderation.REASONS,
        sanctions: Object.keys(moderation.SANCTIONS)
    })),

    // POST /api/admin/squads/messages/:messageId/resolve { action, sanction, note }
    resolveMessage: handle((req) => moderation.resolveMessage(req.admin.adminId, req.params.messageId, req.body || {})),

    // GET /api/admin/squads/sanctions
    listSanctions: handle(async () => ({ items: await moderation.listSanctions() })),

    // POST /api/admin/squads/sanctions/:accountType/:id/lift { note }
    liftSanction: handle(async (req) => {
        if (!ACCOUNT_TYPES.includes(req.params.accountType) || !/^[0-9a-f-]{36}$/i.test(req.params.id)) {
            throw new moderation.ModerationError(400, "Invalid account");
        }
        return moderation.liftSanction(req.admin.adminId, req.params.accountType, req.params.id, req.body || {});
    }),

    // GET /api/admin/squads/log
    listLog: handle(async () => ({ items: await moderation.listLog() })),

    // GET /api/admin/squads/flag-alerts?status=open|reviewed|dismissed
    listFlagAlerts: handle(async (req) => ({ items: await integrity.listAlerts({ status: String(req.query.status || "open") }) })),

    // POST /api/admin/squads/flag-alerts/:id { status, note }
    reviewFlagAlert: handle((req) => integrity.reviewAlert(req.admin.adminId, req.params.id, req.body || {}))
};
