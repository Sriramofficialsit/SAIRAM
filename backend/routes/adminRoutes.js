const express = require("express");
const router = express.Router();

const { adminLogin } = require("../controllers/admin/adminLoginController");
const { adminLogout } = require("../controllers/admin/adminLogoutController");
const { verifyAdminLoginOtp } = require("../controllers/admin/verifyAdminLoginOtpController");
const {
    createAdminAccount,
    setAdminPassword
} = require("../controllers/admin/adminManagementController");

const {
    adminProtect,
    requireSuperiorAdmin
} = require("../Middleware/adminAuthMiddleware");

const {
    listUsers,
    getUser,
    createUser,
    updateUser,
    deleteUser,
    toggleUser2FA,
    adminResetPassword,
    exportUsersCsv
} = require("../controllers/admin/adminUsersController");

const {
    listOrganizations,
    getOrganization,
    createOrganization,
    updateOrganization,
    deleteOrganization,
    listMembers: listOrganizationMembers
} = require("../controllers/admin/adminOrganizationsController");

const moderation = require("../controllers/admin/adminModerationController");
const ctfAdmin = require("../controllers/admin/adminCtfController");

const {
    authLimiter,
    loginIpLimiter,
    loginAccountLimiter,
    otpLimiter,
    linkLimiter
} = require("../Middleware/rateLimiters");

router.use(authLimiter);

// Sign in: password, then emailed OTP
router.post("/login", loginIpLimiter, loginAccountLimiter, adminLogin);
router.post("/verify-login-otp", otpLimiter, verifyAdminLoginOtp);
router.post("/logout", adminProtect, adminLogout);

// Admin accounts: a superior_admin creates one; the new admin sets a
// password from the emailed setup link (valid 48 hours)
router.post("/create", adminProtect, requireSuperiorAdmin, createAdminAccount);
router.post("/set-password", linkLimiter, setAdminPassword);

// Platform overview: the admin portal's front page (any admin; counts and
// nicknames only). ?tz=<getTimezoneOffset()> sets the chart's day boundaries.
router.get("/overview", adminProtect, async (req, res) => {
    const { getOverview } = require("../services/adminOverviewService");
    const { parseTzOffset } = require("../services/learnProgressService");
    res.set("Cache-Control", "no-store");
    res.json(await getOverview(parseTzOffset(req.query.tz)));
});

// User management (superior_admin only)
router.get("/users", adminProtect, requireSuperiorAdmin, listUsers);
router.get("/users/export", adminProtect, requireSuperiorAdmin, exportUsersCsv);
router.get("/users/:id", adminProtect, requireSuperiorAdmin, getUser);
router.post("/users", adminProtect, requireSuperiorAdmin, createUser);
router.put("/users/:id", adminProtect, requireSuperiorAdmin, updateUser);
router.patch("/users/:id", adminProtect, requireSuperiorAdmin, updateUser);
router.delete("/users/:id", adminProtect, requireSuperiorAdmin, deleteUser);
router.patch("/users/:id/2fa", adminProtect, requireSuperiorAdmin, toggleUser2FA);
router.post("/users/:id/reset-password", adminProtect, requireSuperiorAdmin, adminResetPassword);

// Organization management (superior_admin only)
router.get("/organizations", adminProtect, requireSuperiorAdmin, listOrganizations);
router.post("/organizations", adminProtect, requireSuperiorAdmin, createOrganization);
router.get("/organizations/:id", adminProtect, requireSuperiorAdmin, getOrganization);
router.get("/organizations/:id/members", adminProtect, requireSuperiorAdmin, listOrganizationMembers);
router.put("/organizations/:id", adminProtect, requireSuperiorAdmin, updateOrganization);
router.patch("/organizations/:id", adminProtect, requireSuperiorAdmin, updateOrganization);
router.delete("/organizations/:id", adminProtect, requireSuperiorAdmin, deleteOrganization);

// Community moderation (any admin)
router.get("/community/queue", adminProtect, moderation.getModerationQueue);
router.get("/community/posts", adminProtect, moderation.listPosts);
router.get("/community/stats", adminProtect, moderation.getStats);
router.post("/community/posts/:id/moderate", adminProtect, moderation.moderatePost);
router.post("/community/comments/:id/moderate", adminProtect, moderation.moderateComment);

// Squads safety (any admin): reported chat messages, sanctions, audit log,
// shared-flag alerts (services/chatModerationService.js, ctfIntegrityService.js)
const squadsSafety = require("../controllers/admin/adminSquadsController");
router.get("/squads/reports", adminProtect, squadsSafety.listReports);
router.post("/squads/messages/:messageId/resolve", adminProtect, squadsSafety.resolveMessage);
router.get("/squads/sanctions", adminProtect, squadsSafety.listSanctions);
router.post("/squads/sanctions/:accountType/:id/lift", adminProtect, squadsSafety.liftSanction);
router.get("/squads/log", adminProtect, squadsSafety.listLog);
router.get("/squads/flag-alerts", adminProtect, squadsSafety.listFlagAlerts);
router.post("/squads/flag-alerts/:id", adminProtect, squadsSafety.reviewFlagAlert);

// Remove an inappropriate profile picture (any admin, like community moderation).
// DELETE /api/admin/users/:id/avatar?accountType=learner|organisation|professionals
router.delete("/users/:id/avatar", adminProtect, async (req, res) => {
    const accountType = String(req.query.accountType || "");
    if (!["learner", "organisation", "professionals"].includes(accountType)) {
        return res.status(400).json({ message: "accountType must be learner, organisation or professionals" });
    }
    if (!/^[0-9a-f-]{36}$/i.test(req.params.id)) {
        return res.status(400).json({ message: "Invalid account id" });
    }
    await require("../services/profileService").removeAvatar({ accountType, userId: req.params.id });
    await require("../services/chatModerationService").logAction({
        adminId: req.admin.adminId, action: "avatar.remove", targetKey: `${accountType}:${req.params.id}`, note: String((req.body && req.body.note) || "").slice(0, 300)
    });
    res.json({ ok: true });
});
router.post("/community/announcements", adminProtect, moderation.createAnnouncement);

// Issued certificates (any admin)
router.get("/certificates", adminProtect, moderation.listCertificates);
router.get("/certificates/:serial", adminProtect, moderation.getCertificate);
router.get("/certificates/:serial/pdf", adminProtect, moderation.downloadCertificatePdf);
router.post("/certificates/:serial/revoke", adminProtect, moderation.revokeCertificate);
router.post("/certificates/:serial/reinstate", adminProtect, moderation.reinstateCertificate);

// CTF Arena events (any admin; backend/ctf/notes.md section 14). Body fields
// are text: challenges = "slug-a,slug-b", minScore = "300", dates ISO 8601.
router.get("/ctf/challenges", adminProtect, ctfAdmin.listChallenges);
router.get("/ctf/organizations", adminProtect, ctfAdmin.listOrganizations);
router.get("/ctf/events", adminProtect, ctfAdmin.listEvents);
router.post("/ctf/events", adminProtect, ctfAdmin.createEvent);
router.get("/ctf/events/:id", adminProtect, ctfAdmin.loadEvent, ctfAdmin.getEvent);
router.patch("/ctf/events/:id", adminProtect, ctfAdmin.loadEvent, ctfAdmin.updateEvent);
router.delete("/ctf/events/:id", adminProtect, ctfAdmin.loadEvent, ctfAdmin.deleteEvent);
router.post("/ctf/events/:id/publish", adminProtect, ctfAdmin.loadEvent, ctfAdmin.publishEvent);
router.post("/ctf/events/:id/unpublish", adminProtect, ctfAdmin.loadEvent, ctfAdmin.unpublishEvent);
router.get("/ctf/events/:id/results", adminProtect, ctfAdmin.loadEvent, ctfAdmin.getResults);

// The event's certificate design (uploaded image + field positions). Uploads
// get a larger body limit in server.js (TEMPLATE_UPLOAD_PATH).
const certTemplate = require("../controllers/admin/adminCertificateTemplateController");
router.get("/ctf/events/:id/certificate-template", adminProtect, ctfAdmin.loadEvent, certTemplate.getTemplate);
router.put("/ctf/events/:id/certificate-template", adminProtect, ctfAdmin.loadEvent, certTemplate.saveTemplate);
router.delete("/ctf/events/:id/certificate-template", adminProtect, ctfAdmin.loadEvent, certTemplate.removeTemplate);
router.get("/ctf/events/:id/certificate-template/image", adminProtect, ctfAdmin.loadEvent, certTemplate.getImage);
router.post("/ctf/events/:id/certificate-template/preview", adminProtect, ctfAdmin.loadEvent, certTemplate.previewTemplate);

module.exports = router;
