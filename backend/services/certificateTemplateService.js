// Certificate templates for CTF Arena events: an admin uploads the design
// (a landscape A4 image) and places the printed fields on it. Certificates of
// that event are then printed on the design instead of the standard one.
//
// ctf_certificate_templates (MongoDB): {
//   _id, eventId, active: bool, image: Binary (JPEG), width, height, components,
//   bytes, layout: { name, title, score, date, serial }, createdAt, createdBy
// }
// Every save is a new version; only the newest is `active` for its event. A
// certificate records the version it was issued with (certificates.templateId),
// so changing or removing the design later never changes certificates already
// issued, like the name and title, which are also fixed at issue time.
//
// The browser converts the uploaded design to a JPEG of the right shape
// (lib/certificateTemplate.ts); the server checks it again.

const { ObjectId } = require("mongodb");
const { getMongo } = require("../config/mongodb");
const { renderCertificatePdf, renderTemplatePdf, TEMPLATE_FIELDS } = require("../utils/certificatePdf");

const TEMPLATES = "ctf_certificate_templates";
const MAX_BYTES = 2.5 * 1024 * 1024;
const MIN_WIDTH = 1000;
const MAX_SIDE = 4000;
// Landscape A4 is 1.414:1; allow a little either way
const MIN_RATIO = 1.36;
const MAX_RATIO = 1.47;

class TemplateError extends Error {
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}

const ensureTemplateIndexes = async () => {
    await getMongo().collection(TEMPLATES).createIndexes([
        { key: { eventId: 1, active: 1, createdAt: -1 }, name: "event_active" }
    ]);
};

// ---------- layout ----------

// Where fields go when an admin hasn't placed them yet: a centred block,
// date and serial along the bottom
const DEFAULT_LAYOUT = {
    name: { x: 0.5, y: 0.48, size: 34, color: "#1c1030", align: "center", bold: true, show: true },
    title: { x: 0.5, y: 0.58, size: 18, color: "#5b21b6", align: "center", bold: true, show: true },
    score: { x: 0.5, y: 0.645, size: 12, color: "#4a4060", align: "center", bold: false, show: true },
    date: { x: 0.5, y: 0.8, size: 11, color: "#1c1030", align: "center", bold: false, show: true },
    serial: { x: 0.5, y: 0.9, size: 9, color: "#4a4060", align: "center", bold: false, show: true }
};
const ALWAYS_SHOWN = ["name", "serial"];

const clamp = (n, min, max) => Math.min(max, Math.max(min, n));

// Checks and normalises a layout (sent as a JSON string: every API field is text)
const parseLayout = (value) => {
    let input;
    try {
        input = typeof value === "string" ? JSON.parse(value) : value;
    } catch {
        throw new TemplateError(400, "layout must be JSON");
    }
    if (!input || typeof input !== "object") throw new TemplateError(400, "layout must be an object");

    const layout = {};
    for (const field of TEMPLATE_FIELDS) {
        const f = input[field] || {};
        const d = DEFAULT_LAYOUT[field];
        const num = (v, fallback) => (Number.isFinite(Number(v)) ? Number(v) : fallback);
        const color = /^#[0-9a-f]{6}$/i.test(String(f.color || "")) ? String(f.color).toLowerCase() : d.color;
        layout[field] = {
            x: clamp(num(f.x, d.x), 0, 1),
            y: clamp(num(f.y, d.y), 0.02, 1),
            size: Math.round(clamp(num(f.size, d.size), 6, 96) * 2) / 2,
            color,
            align: ["left", "center", "right"].includes(f.align) ? f.align : d.align,
            bold: typeof f.bold === "boolean" ? f.bold : d.bold,
            show: ALWAYS_SHOWN.includes(field) ? true : typeof f.show === "boolean" ? f.show : d.show
        };
    }
    return layout;
};

// ---------- image ----------

// JPEG size and colour components, from its first frame header
const jpegInfo = (b) => {
    if (b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8) return null;
    let i = 2;
    while (i + 9 < b.length) {
        if (b[i] !== 0xff) return null;
        const marker = b[i + 1];
        if (marker === 0xd8 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0x01 || marker === 0xff) { i += marker === 0xff ? 1 : 2; continue; }
        const length = b.readUInt16BE(i + 2);
        if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
            return { height: b.readUInt16BE(i + 5), width: b.readUInt16BE(i + 7), components: b[i + 9] };
        }
        i += 2 + length;
    }
    return null;
};

// "data:image/jpeg;base64,..." -> { data, width, height, components }
const parseImage = (value) => {
    const m = /^data:image\/jpeg;base64,([A-Za-z0-9+/]+={0,2})$/.exec(String(value || ""));
    if (!m) throw new TemplateError(400, "The design must be sent as a JPEG data URL");
    const data = Buffer.from(m[1], "base64");
    if (data.length > MAX_BYTES) throw new TemplateError(400, "The design is too large (2.5 MB at most)");
    const info = jpegInfo(data);
    if (!info) throw new TemplateError(400, "That file isn't a valid JPEG image");
    if (![1, 3].includes(info.components)) throw new TemplateError(400, "The design must be an RGB or greyscale image");
    const ratio = info.width / info.height;
    if (info.width < MIN_WIDTH || info.width > MAX_SIDE || info.height > MAX_SIDE) {
        throw new TemplateError(400, `The design must be ${MIN_WIDTH}–${MAX_SIDE} pixels wide`);
    }
    if (ratio < MIN_RATIO || ratio > MAX_RATIO) {
        throw new TemplateError(400, "The design must be landscape A4 shaped (about 1.41 : 1)");
    }
    return { data, ...info };
};

const imageOf = (doc) => ({
    data: doc.image.buffer ? Buffer.from(doc.image.buffer) : doc.image,
    width: doc.width,
    height: doc.height,
    components: doc.components || 3
});

// ---------- versions ----------

const collection = () => getMongo().collection(TEMPLATES);

const findActive = (eventId) => collection().findOne({ eventId: String(eventId), active: true }, { sort: { createdAt: -1 } });

const findById = async (id) => {
    try {
        return await collection().findOne({ _id: new ObjectId(String(id)) });
    } catch {
        return null;
    }
};

// What the admin page shows (no image bytes: those come from imagePath)
const summary = (doc, eventId) => doc && {
    id: String(doc._id),
    eventId,
    width: doc.width,
    height: doc.height,
    bytes: doc.bytes,
    layout: doc.layout,
    createdAt: doc.createdAt,
    imagePath: `/api/admin/ctf/events/${eventId}/certificate-template/image?v=${doc._id}`
};

// GET: { template: summary | null, defaultLayout }
const getForEvent = async (eventId) => {
    const doc = await findActive(eventId);
    return { template: summary(doc, String(eventId)), defaultLayout: DEFAULT_LAYOUT };
};

// PUT { image?: JPEG data URL, layout: JSON string }. Without an image, the
// current design is kept and only the layout changes (still a new version).
const saveForEvent = async (eventId, adminId, input) => {
    const id = String(eventId);
    const layout = parseLayout(input.layout);
    const current = await findActive(id);
    let image;
    if (input.image) {
        image = parseImage(input.image);
    } else if (current) {
        image = imageOf(current);
    } else {
        throw new TemplateError(400, "Upload the certificate design first");
    }

    const doc = {
        _id: new ObjectId(),
        eventId: id,
        active: true,
        image: image.data,
        width: image.width,
        height: image.height,
        components: image.components,
        bytes: image.data.length,
        layout,
        createdAt: new Date(),
        createdBy: adminId
    };
    await collection().insertOne(doc);
    // Older versions stay (issued certificates may use them) but stop being the event's design
    await collection().updateMany({ eventId: id, active: true, _id: { $ne: doc._id } }, { $set: { active: false } });
    return summary(doc, id);
};

// DELETE: the event goes back to the standard design (issued certificates keep theirs)
const removeForEvent = async (eventId) => {
    const result = await collection().updateMany({ eventId: String(eventId), active: true }, { $set: { active: false } });
    return result.modifiedCount > 0;
};

const activeImage = async (eventId) => {
    const doc = await findActive(eventId);
    return doc ? { data: imageOf(doc).data, id: String(doc._id) } : null;
};

// The template version a new certificate of this event is issued with
const activeTemplateId = async (eventId) => {
    const doc = await collection().findOne({ eventId: String(eventId), active: true }, { sort: { createdAt: -1 }, projection: { _id: 1 } });
    return doc ? String(doc._id) : null;
};

// ---------- rendering ----------

// A certificate's PDF: on the design it was issued with, else the standard one
const renderPdfFor = async (cert, verifyUrl) => {
    if (cert.templateId) {
        const doc = await findById(cert.templateId);
        if (doc) return renderTemplatePdf(cert, verifyUrl, { image: imageOf(doc), layout: doc.layout });
    }
    return renderCertificatePdf(cert, verifyUrl);
};

// POST .../certificate-template/preview { image?, layout }: a sample
// certificate on the design being edited (unsaved), with the event's title
const previewPdf = async (event, input, verifyUrl) => {
    const layout = parseLayout(input.layout);
    let image;
    if (input.image) {
        image = parseImage(input.image);
    } else {
        const current = await findActive(event.id);
        if (!current) throw new TemplateError(400, "Upload the certificate design first");
        image = imageOf(current);
    }
    const sample = {
        serial: "CTF-SAMP-LE00-0000",
        holderName: "Asha Raman",
        trackCode: "CTF-SAMPLE",
        trackTitle: event.title,
        kind: "event",
        score: event.minScore || 300,
        issuedAt: new Date()
    };
    return renderTemplatePdf(sample, verifyUrl, { image, layout });
};

module.exports = {
    TemplateError,
    DEFAULT_LAYOUT,
    ensureTemplateIndexes,
    getForEvent,
    saveForEvent,
    removeForEvent,
    activeImage,
    activeTemplateId,
    renderPdfFor,
    previewPdf,
    parseLayout
};
