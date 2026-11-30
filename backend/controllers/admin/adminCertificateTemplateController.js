// A CTF Arena event's certificate design (services/certificateTemplateService.js).
// Any admin, like the rest of /api/admin/ctf; ctfAdmin.loadEvent sets req.ctfEvent.
//
//   GET    /api/admin/ctf/events/:id/certificate-template           { template | null, defaultLayout }
//   PUT    /api/admin/ctf/events/:id/certificate-template           { image?: JPEG data URL, layout: JSON }
//   DELETE /api/admin/ctf/events/:id/certificate-template           back to the standard design
//   GET    /api/admin/ctf/events/:id/certificate-template/image     the current design (JPEG)
//   POST   /api/admin/ctf/events/:id/certificate-template/preview   { image?, layout } -> sample PDF

const { FRONTEND_URL } = require("../../config/env");
const templates = require("../../services/certificateTemplateService");
const chatModeration = require("../../services/chatModerationService");

const verifyUrl = () => `${FRONTEND_URL.replace(/^https?:\/\//, "")}/verify`;

const handle = (fn) => async (req, res) => {
    try {
        await fn(req, res);
    } catch (error) {
        if (error instanceof templates.TemplateError) {
            return res.status(error.status).json({ message: error.message });
        }
        throw error;
    }
};

const audit = (req, action) =>
    Promise.resolve()
        .then(() => chatModeration.logAction({ adminId: req.admin.adminId, action, note: req.ctfEvent.title }))
        .catch((error) => console.error("Audit log failed:", error.message));

const getTemplate = handle(async (req, res) => {
    res.set("Cache-Control", "no-store");
    res.json(await templates.getForEvent(req.ctfEvent.id));
});

const saveTemplate = handle(async (req, res) => {
    const body = req.body || {};
    const template = await templates.saveForEvent(req.ctfEvent.id, req.admin.adminId, { image: body.image, layout: body.layout });
    audit(req, body.image ? "certificate-template.upload" : "certificate-template.layout");
    res.json({ template });
});

const removeTemplate = handle(async (req, res) => {
    const removed = await templates.removeForEvent(req.ctfEvent.id);
    if (removed) audit(req, "certificate-template.remove");
    res.json({ ok: true, removed });
});

const getImage = handle(async (req, res) => {
    const image = await templates.activeImage(req.ctfEvent.id);
    if (!image) return res.status(404).json({ message: "This event has no certificate design" });
    res.set({
        "Content-Type": "image/jpeg",
        "Content-Length": String(image.data.length),
        "Cache-Control": "private, max-age=300",
        "X-Content-Type-Options": "nosniff",
        // Shown in an <img> on the admin frontend, another origin
        "Cross-Origin-Resource-Policy": "cross-origin"
    });
    res.end(image.data);
});

const previewTemplate = handle(async (req, res) => {
    const body = req.body || {};
    const pdf = await templates.previewPdf(req.ctfEvent, { image: body.image, layout: body.layout }, verifyUrl());
    res.set({
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="certificate-preview.pdf"`,
        "Content-Length": pdf.length,
        "Cache-Control": "no-store"
    });
    res.send(pdf);
});

module.exports = { getTemplate, saveTemplate, removeTemplate, getImage, previewTemplate };
