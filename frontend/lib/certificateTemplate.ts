// CTF event certificate designs (admin): types, the field texts, and the
// browser-side conversion of an uploaded image into what the backend accepts
// (services/certificateTemplateService.js): a landscape A4 JPEG.

export const TEMPLATE_FIELDS = ["name", "title", "score", "date", "serial"] as const;
export type TemplateField = (typeof TEMPLATE_FIELDS)[number];

export type FieldLayout = {
  /** 0..1 of the page width / height; y is the text's baseline, from the top */
  x: number; y: number;
  /** points on the 842 × 595 pt page */
  size: number;
  color: string; align: "left" | "center" | "right"; bold: boolean; show: boolean;
};
export type TemplateLayout = Record<TemplateField, FieldLayout>;

export type TemplateSummary = {
  id: string; eventId: string; width: number; height: number; bytes: number;
  layout: TemplateLayout; createdAt: string; imagePath: string;
};

export const FIELD_LABEL: Record<TemplateField, string> = {
  name: "Holder name", title: "Event title", score: "Score", date: "Issue date", serial: "Serial & verify address",
};
/** Always printed: the serial is what makes a certificate verifiable */
export const ALWAYS_SHOWN: TemplateField[] = ["name", "serial"];

export const PAGE_W = 842;
export const PAGE_H = 595;

/** What each field prints (same wording as backend utils/certificatePdf.js) */
export function sampleText(field: TemplateField, eventTitle: string, score: number, verifyHost: string): string {
  switch (field) {
    case "name": return "Asha Raman";
    case "title": return eventTitle;
    case "score": return `Score: ${score} points`;
    case "date": return `Issued ${new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "long", year: "numeric" })}`;
    case "serial": return `Certificate CTF-SAMP-LE00-0000  ·  verify at ${verifyHost}/verify`;
  }
}

// 2339 × 1654 px = landscape A4 at 200 dpi: sharp when printed, ~0.3–1.5 MB as JPEG
const OUT_W = 2339;
const OUT_H = 1654;
const MAX_BYTES = 2.4 * 1024 * 1024;

/**
 * Reads an image file and returns a landscape A4 JPEG data URL. An image of
 * another shape is centred and cropped to fill the page (`cropped` says how
 * much was cut, as a fraction of the original).
 */
export async function prepareDesign(file: File): Promise<{ dataUrl: string; cropped: number; sourceWidth: number; sourceHeight: number }> {
  if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type)) throw new Error("Choose a PNG, JPEG or WebP image.");
  if (file.size > 25 * 1024 * 1024) throw new Error("That image is over 25 MB. Export a smaller one.");

  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error("That file couldn't be opened as an image."));
      i.src = url;
    });
    const w = img.naturalWidth, h = img.naturalHeight;
    if (w < 1000) throw new Error(`The design is ${w} px wide; use at least 1000 px (ideally ${OUT_W}).`);

    // Cover: scale to fill, crop the overflow evenly
    const scale = Math.max(OUT_W / w, OUT_H / h);
    const sw = OUT_W / scale, sh = OUT_H / scale;
    const sx = (w - sw) / 2, sy = (h - sh) / 2;
    const canvas = document.createElement("canvas");
    canvas.width = OUT_W;
    canvas.height = OUT_H;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Your browser can't process images here.");
    ctx.fillStyle = "#ffffff"; // transparent PNG areas print white
    ctx.fillRect(0, 0, OUT_W, OUT_H);
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, OUT_W, OUT_H);

    for (const q of [0.92, 0.85, 0.75, 0.65]) {
      const dataUrl = canvas.toDataURL("image/jpeg", q);
      if ((dataUrl.length - 23) * 0.75 <= MAX_BYTES) {
        return { dataUrl, cropped: 1 - (sw * sh) / (w * h), sourceWidth: w, sourceHeight: h };
      }
    }
    throw new Error("The design is too detailed to fit 2.4 MB. Try a simpler or smaller image.");
  } finally {
    URL.revokeObjectURL(url);
  }
}
