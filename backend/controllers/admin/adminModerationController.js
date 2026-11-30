const community = require("../../services/communityService");
const certificates = require("../../services/certificateService");
const chatModeration = require("../../services/chatModerationService");

// Every moderation action goes in the shared audit log (admin Squads safety → Audit log)
const audit = (adminId, action, result) =>
    chatModeration.logAction({
        adminId,
        action,
        targetKey: result.authorKey && !result.authorKey.startsWith("admin:") ? result.authorKey : undefined,
        note: result.title || ""
    }).catch((error) => console.error("Audit log failed:", error.message));

// Community moderation and certificate revocation for signed-in admins
// (adminProtect sets req.admin)

const sendError = (res, error) => {
    if (error instanceof community.CommunityError || error instanceof certificates.CertificateError) {
        return res.status(error.status).json({ message: error.message });
    }
    throw error;
};

const action = (req) => String((req.body && req.body.action) || "").toLowerCase();

// GET /api/admin/community/queue - reported posts and comments
const getModerationQueue = async (req, res) => {
    res.json({ items: await community.moderationQueue() });
};

// GET /api/admin/community/posts?status=&kind=&q=&page=
const listPosts = async (req, res) => {
    res.json(await community.adminListPosts(req.query));
};

// GET /api/admin/community/stats
const getStats = async (req, res) => {
    res.json(await community.adminStats());
};

// POST /api/admin/community/posts/:id/moderate { action: remove|restore|dismiss|pin|unpin }
const moderatePost = async (req, res) => {
    try {
        const result = await community.moderatePost(req.admin.adminId, req.params.id, action(req));
        audit(req.admin.adminId, `community.post.${result.action}`, result);
        res.json({ id: result.id, action: result.action });
    } catch (error) {
        sendError(res, error);
    }
};

// POST /api/admin/community/comments/:id/moderate { action: remove|restore|dismiss }
const moderateComment = async (req, res) => {
    try {
        const result = await community.moderateComment(req.admin.adminId, req.params.id, action(req));
        audit(req.admin.adminId, `community.comment.${result.action}`, result);
        res.json({ id: result.id, action: result.action });
    } catch (error) {
        sendError(res, error);
    }
};

// POST /api/admin/community/announcements { title, body, tags, pinned: "true"? }
// Posted as "CyberThulir Team"
const createAnnouncement = async (req, res) => {
    try {
        const post = await community.createPost(
            { isAdmin: true, adminId: req.admin.adminId },
            { ...(req.body || {}), kind: "announcement" }
        );
        res.status(201).json({ post });
    } catch (error) {
        sendError(res, error);
    }
};

// GET /api/admin/certificates?status=&track=&q=&page=
const listCertificates = async (req, res) => {
    res.json(await certificates.adminList(req.query));
};

// POST /api/admin/certificates/:serial/revoke { reason }
const revokeCertificate = async (req, res) => {
    const reason = String((req.body && req.body.reason) || "").trim();

    if (reason.length < 5 || reason.length > 300) {
        return res.status(400).json({ message: "Give a reason for revoking (5–300 characters)" });
    }

    const certificate = await certificates.setStatus(req.params.serial, "revoked", { adminId: req.admin.adminId, reason });

    if (!certificate) {
        return res.status(404).json({ message: "Certificate not found" });
    }

    certificateAudit(req, "certificate.revoke", certificate.serial, reason);
    res.json({ certificate });
};

// Revoke / reinstate go in the shared audit log, keyed to the holder
const certificateAudit = (req, action, serial, note = "") => {
    certificates.findBySerial(serial)
        .then((cert) => chatModeration.logAction({
            adminId: req.admin.adminId,
            action,
            ...(cert && cert.profileId ? { targetKey: cert.profileId } : {}),
            note: `${serial}${cert ? ` (${cert.trackTitle})` : ""}${note ? `: ${note}` : ""}`.slice(0, 500)
        }))
        .catch((error) => console.error("Audit log failed:", error.message));
};

// GET /api/admin/certificates/:serial
const getCertificate = async (req, res) => {
    const certificate = await certificates.adminGet(req.params.serial);
    if (!certificate) return res.status(404).json({ message: "Certificate not found" });
    res.json({ certificate });
};

// GET /api/admin/certificates/:serial/pdf - any certificate, exactly as its
// holder downloads it (valid ones only: a revoked PDF would look genuine)
const downloadCertificatePdf = async (req, res) => {
    const cert = await certificates.findBySerial(req.params.serial);
    if (!cert) return res.status(404).json({ message: "Certificate not found" });
    if (cert.status !== "valid") return res.status(410).json({ message: "This certificate is revoked; reinstate it to download the PDF" });

    const { FRONTEND_URL } = require("../../config/env");
    const pdf = await require("../../services/certificateTemplateService").renderPdfFor(cert, `${FRONTEND_URL.replace(/^https?:\/\//, "")}/verify`);
    res.set({
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="CyberThulir-${cert.serial}.pdf"`,
        "Content-Length": pdf.length,
        "Cache-Control": "private, no-store"
    });
    res.send(pdf);
};

// POST /api/admin/certificates/:serial/reinstate
const reinstateCertificate = async (req, res) => {
    let certificate;
    try {
        certificate = await certificates.setStatus(req.params.serial, "valid", { adminId: req.admin.adminId });
    } catch (error) {
        return sendError(res, error);
    }

    if (!certificate) {
        return res.status(404).json({ message: "Certificate not found" });
    }

    certificateAudit(req, "certificate.reinstate", certificate.serial);
    res.json({ certificate });
};

module.exports = {
    getCertificate,
    downloadCertificatePdf,
    getModerationQueue,
    listPosts,
    getStats,
    moderatePost,
    moderateComment,
    createAnnouncement,
    listCertificates,
    revokeCertificate,
    reinstateCertificate
};
