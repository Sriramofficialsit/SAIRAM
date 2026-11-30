"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { s } from "@/lib/style";
import { apiFetch } from "@/lib/auth";
import { AdminAuthError, adminApi, adminDownload, adminJson, adminLoginHref } from "@/lib/admin";
import {
  ALWAYS_SHOWN, FIELD_LABEL, PAGE_W, TEMPLATE_FIELDS, prepareDesign, sampleText,
  type FieldLayout, type TemplateField, type TemplateLayout, type TemplateSummary,
} from "@/lib/certificateTemplate";

// /admin/ctf/certificate?id=<event id>: the event's certificate design.
// Upload a landscape A4 image, drag each printed field into place on the
// preview (or nudge it with the arrow keys), set size, colour, alignment and
// weight, download a sample PDF, save. Certificates claimed from then on are
// printed on it; ones already issued keep the design they were issued with.

type EventInfo = { id: string; title: string; minScore: number; status: string; phase: string };

const muted = `font-size:11.5px;color:#9a8fb5`;
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

export default function AdminCertificateTemplateScreen() {
  const eventId = useSearchParams().get("id") || "";
  const [event, setEvent] = useState<EventInfo | null>(null);
  const [saved, setSaved] = useState<TemplateSummary | null>(null);
  const [defaults, setDefaults] = useState<TemplateLayout | null>(null);
  const [layout, setLayout] = useState<TemplateLayout | null>(null);
  const [imageUrl, setImageUrl] = useState<string | null>(null); // what the preview shows
  const [newImage, setNewImage] = useState<string | null>(null); // uploaded, not saved yet
  const [note, setNote] = useState("");
  const [selected, setSelected] = useState<TemplateField>("name");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [loadError, setLoadError] = useState("");
  const [needsLogin, setNeedsLogin] = useState(false);
  const [toast, setToast] = useState("");
  const [pw, setPw] = useState(800);
  const pageRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const drag = useRef<{ field: TemplateField; startX: number; startY: number; x: number; y: number } | null>(null);

  const loadSavedImage = useCallback(async () => {
    const res = await apiFetch(`/api/admin/ctf/events/${encodeURIComponent(eventId)}/certificate-template/image`);
    if (!res.ok) return null;
    return URL.createObjectURL(await res.blob());
  }, [eventId]);

  const load = useCallback(async () => {
    if (!eventId) { setLoadError("No event selected."); return; }
    try {
      const [ev, t] = await Promise.all([
        adminApi<{ event: EventInfo }>(`/ctf/events/${encodeURIComponent(eventId)}`),
        adminApi<{ template: TemplateSummary | null; defaultLayout: TemplateLayout }>(`/ctf/events/${encodeURIComponent(eventId)}/certificate-template`),
      ]);
      setEvent(ev.event);
      setDefaults(t.defaultLayout);
      setSaved(t.template);
      setLayout(t.template ? t.template.layout : t.defaultLayout);
      setNewImage(null);
      setImageUrl(t.template ? await loadSavedImage() : null);
    } catch (e) {
      if (e instanceof AdminAuthError) setNeedsLogin(true);
      else setLoadError((e as Error).message);
    }
  }, [eventId, loadSavedImage]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(""), 4000); return () => clearTimeout(t); }, [toast]);

  // Preview width, so text scales like the 842 pt page
  useEffect(() => {
    const el = pageRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setPw(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, [imageUrl]);

  const setField = (field: TemplateField, patch: Partial<FieldLayout>) =>
    setLayout((l) => (l ? { ...l, [field]: { ...l[field], ...patch } } : l));

  const run = async (fn: () => Promise<string | void>) => {
    setBusy(true);
    setError("");
    try {
      const m = await fn();
      if (m) setToast(m);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const pick = (file: File | undefined) => {
    if (!file) return;
    run(async () => {
      const d = await prepareDesign(file);
      setNewImage(d.dataUrl);
      setImageUrl(d.dataUrl);
      setNote(d.cropped > 0.03
        ? `Your image (${d.sourceWidth} × ${d.sourceHeight}) isn't landscape A4, so ${Math.round(d.cropped * 100)}% was cropped from the edges. Check the preview.`
        : "");
    });
    if (fileRef.current) fileRef.current.value = "";
  };

  // ---- dragging (pointer) and nudging (keyboard) ----
  const onPointerDown = (field: TemplateField) => (e: React.PointerEvent) => {
    if (!layout) return;
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setSelected(field);
    drag.current = { field, startX: e.clientX, startY: e.clientY, x: layout[field].x, y: layout[field].y };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    const el = pageRef.current;
    if (!d || !el) return;
    const r = el.getBoundingClientRect();
    setField(d.field, {
      x: clamp(d.x + (e.clientX - d.startX) / r.width, 0, 1),
      y: clamp(d.y + (e.clientY - d.startY) / r.height, 0.02, 1),
    });
  };
  const onPointerUp = () => { drag.current = null; };
  const onKeyDown = (field: TemplateField) => (e: React.KeyboardEvent) => {
    if (!layout) return;
    const step = e.shiftKey ? 0.01 : 0.002;
    const moves: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    const m = moves[e.key];
    if (!m) return;
    e.preventDefault();
    setField(field, { x: clamp(layout[field].x + m[0], 0, 1), y: clamp(layout[field].y + m[1], 0.02, 1) });
  };

  if (needsLogin) {
    return (
      <div className="card" style={s(`padding:24px`)}>
        <b>Admin sign-in required</b>
        <div><Link href={adminLoginHref(`/admin/ctf/certificate?id=${encodeURIComponent(eventId)}`)} className="btn btn-v btn-s" style={s(`margin-top:14px;display:inline-block`)}>Sign in as admin</Link></div>
      </div>
    );
  }
  if (!event || !layout || !defaults) {
    return (
      <div data-screen>
        <Link href="/admin/ctf" style={s(`font-size:12.5px;color:#5b21b6;font-weight:600`)}>← CTF Events</Link>
        <div className="card" style={s(`padding:24px;margin-top:14px;color:${loadError ? "#b4323a" : "#9a8fb5"}`)}>{loadError || "Loading…"}</div>
      </div>
    );
  }

  const host = typeof window !== "undefined" ? window.location.host : "cyberthulir.com";
  const score = event.minScore || 300;
  const dirty = Boolean(newImage) || (saved ? JSON.stringify(layout) !== JSON.stringify(saved.layout) : false);
  const hasDesign = Boolean(imageUrl);
  const f = layout[selected];

  const save = () => run(async () => {
    const r = await adminApi<{ template: TemplateSummary }>(
      `/ctf/events/${encodeURIComponent(eventId)}/certificate-template`,
      adminJson("PUT", { ...(newImage ? { image: newImage } : {}), layout: JSON.stringify(layout) }),
    );
    setSaved(r.template);
    setLayout(r.template.layout);
    setNewImage(null);
    setNote("");
    return "Design saved. New certificates for this event use it.";
  });
  const preview = () => run(async () => {
    await adminDownload(
      `/ctf/events/${encodeURIComponent(eventId)}/certificate-template/preview`,
      "certificate-preview.pdf",
      { method: "POST", body: JSON.stringify({ ...(newImage ? { image: newImage } : {}), layout: JSON.stringify(layout) }) },
      true,
    );
  });
  const remove = () => {
    if (!window.confirm("Remove this design? New certificates for this event will use the standard CyberThulir design. Certificates already issued keep theirs.")) return;
    run(async () => {
      await adminApi(`/ctf/events/${encodeURIComponent(eventId)}/certificate-template`, adminJson("DELETE"));
      await load();
      return "Design removed";
    });
  };

  return (
    <div data-screen>
      <Link href="/admin/ctf" style={s(`font-size:12.5px;color:#5b21b6;font-weight:600`)}>← CTF Events</Link>
      <div style={s(`display:flex;align-items:flex-start;justify-content:space-between;gap:16px;flex-wrap:wrap;margin:12px 0 16px`)}>
        <div>
          <h1 className="disp" style={s(`font-size:24px;font-weight:600`)}>Certificate design</h1>
          <p style={s(`font-size:12.5px;color:#7a7489;margin-top:3px`)}>
            <b>{event.title}</b> · certificate at {event.minScore} pts · {saved ? `custom design saved ${new Date(saved.createdAt).toLocaleString()}` : "uses the standard CyberThulir design"}
          </p>
        </div>
        <div style={s(`display:flex;gap:8px;flex-wrap:wrap`)}>
          <button type="button" className="btn btn-g btn-s" onClick={() => fileRef.current?.click()} disabled={busy}>{hasDesign ? "Replace image" : "Upload design"}</button>
          <button type="button" className="btn btn-g btn-s" onClick={preview} disabled={busy || !hasDesign}>Sample PDF</button>
          <button type="button" className="btn btn-v btn-s" onClick={save} disabled={busy || !hasDesign || (!dirty && Boolean(saved))}>{busy ? "Working…" : "Save design"}</button>
        </div>
        <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" hidden aria-label="Choose a certificate design image" onChange={(e) => pick(e.target.files?.[0])} />
      </div>

      {error && <div className="card" role="alert" style={s(`padding:12px 16px;margin-bottom:12px;color:#b4323a;font-size:13px`)}>{error}</div>}
      {note && <div className="card" style={s(`padding:12px 16px;margin-bottom:12px;background:rgba(245,165,36,.1);color:#7a5200;font-size:12.5px`)}>{note}</div>}
      {dirty && saved && <div style={s(muted + ";margin-bottom:10px")}>Unsaved changes. Certificates are printed with the saved version.</div>}

      {!hasDesign ? (
        <div className="card" style={s(`padding:28px;text-align:center`)}>
          <div className="disp" style={s(`font-size:16px;font-weight:600`)}>Upload the certificate design</div>
          <p style={s(`font-size:12.5px;color:#6a6480;margin:8px auto 16px;max-width:520px;line-height:1.6`)}>
            A landscape A4 image (PNG or JPEG, ideally 2339 × 1654 px or larger) with your artwork, logos and signatures, and empty space where the
            player&apos;s name, the event, score, date and serial should go. You place those fields next. Other shapes are cropped to fit.
          </p>
          <button type="button" className="btn btn-v btn-s" onClick={() => fileRef.current?.click()} disabled={busy}>{busy ? "Processing…" : "Choose image"}</button>
        </div>
      ) : (
        <div style={s(`display:grid;grid-template-columns:minmax(0,1fr) 300px;gap:16px;align-items:start`)} className="ct-grid">
          <div className="card" style={s(`padding:12px`)}>
            <div ref={pageRef} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}
              style={s(`position:relative;width:100%;aspect-ratio:842/595;background:#eee center/100% 100% no-repeat;overflow:hidden;border-radius:6px;touch-action:none;user-select:none`)}>
              <img src={imageUrl!} alt="Certificate design" draggable={false} style={s(`position:absolute;inset:0;width:100%;height:100%;pointer-events:none`)} />
              {TEMPLATE_FIELDS.map((field) => {
                const fl = layout[field];
                if (!fl.show && !ALWAYS_SHOWN.includes(field)) return null;
                const tx = fl.align === "center" ? "-50%" : fl.align === "right" ? "-100%" : "0";
                const on = selected === field;
                return (
                  <div key={field} role="button" tabIndex={0} aria-label={`${FIELD_LABEL[field]}: drag or use the arrow keys to move`}
                    onPointerDown={onPointerDown(field)} onKeyDown={onKeyDown(field)} onFocus={() => setSelected(field)}
                    style={{
                      position: "absolute", left: `${fl.x * 100}%`, top: `${fl.y * 100}%`,
                      transform: `translate(${tx}, -0.78em)`, whiteSpace: "nowrap", cursor: "move",
                      fontFamily: "Helvetica, Arial, sans-serif", fontWeight: fl.bold ? 700 : 400,
                      fontSize: `${(fl.size * pw) / PAGE_W}px`, lineHeight: 1, color: fl.color,
                      outline: on ? "2px dashed #7c3aed" : "1px dashed rgba(124,58,237,.35)", outlineOffset: 3,
                      background: on ? "rgba(124,58,237,.08)" : "transparent", padding: "1px 2px",
                    }}>
                    {sampleText(field, event.title, score, host)}
                  </div>
                );
              })}
            </div>
            <p style={s(muted + ";margin-top:8px")}>Drag a field to move it (arrow keys nudge the selected one; hold Shift for bigger steps). The sample name and serial show how real ones will look; long names shrink to fit.</p>
          </div>

          <div style={s(`display:flex;flex-direction:column;gap:12px`)}>
            <div className="card" style={s(`padding:16px`)}>
              <div className="eyebrow" style={s(`margin-bottom:8px`)}>Fields</div>
              {TEMPLATE_FIELDS.map((field) => {
                const fixed = ALWAYS_SHOWN.includes(field);
                return (
                  <div key={field} style={s(`display:flex;align-items:center;gap:8px;padding:6px 6px;border-radius:8px;background:${selected === field ? "rgba(124,58,237,.08)" : "transparent"}`)}>
                    <input type="checkbox" checked={fixed || layout[field].show} disabled={fixed} aria-label={`Print ${FIELD_LABEL[field]}`}
                      onChange={(e) => setField(field, { show: e.target.checked })} />
                    <button type="button" onClick={() => setSelected(field)} style={s(`flex:1;text-align:left;background:none;border:0;padding:0;font:inherit;font-size:13px;font-weight:${selected === field ? 700 : 500};cursor:pointer;color:#1f1633`)}>
                      {FIELD_LABEL[field]}
                    </button>
                    {fixed && <span style={s(`font-size:10px;color:#9a8fb5`)}>always</span>}
                  </div>
                );
              })}
            </div>

            <div className="card" style={s(`padding:16px`)}>
              <div className="eyebrow" style={s(`margin-bottom:10px`)}>{FIELD_LABEL[selected]}</div>
              <label style={s(`display:block;font-size:12px;color:#6a6480;margin-bottom:10px`)}>
                Size: {f.size} pt
                <input type="range" min={6} max={96} step={0.5} value={f.size} onChange={(e) => setField(selected, { size: Number(e.target.value) })} style={s(`width:100%;margin-top:4px`)} />
              </label>
              <div style={s(`display:flex;gap:10px;align-items:center;margin-bottom:10px`)}>
                <label style={s(`font-size:12px;color:#6a6480;display:flex;align-items:center;gap:8px`)}>
                  Colour
                  <input type="color" value={f.color} onChange={(e) => setField(selected, { color: e.target.value })} style={s(`width:40px;height:28px;border:0;background:none;padding:0;cursor:pointer`)} />
                </label>
                <label style={s(`font-size:12px;color:#6a6480;display:flex;align-items:center;gap:6px`)}>
                  <input type="checkbox" checked={f.bold} onChange={(e) => setField(selected, { bold: e.target.checked })} /> Bold
                </label>
              </div>
              <div className="set-seg" role="radiogroup" aria-label="Alignment" style={s(`margin-bottom:10px`)}>
                {(["left", "center", "right"] as const).map((a) => (
                  <button key={a} type="button" role="radio" aria-checked={f.align === a} className={f.align === a ? "on" : ""} onClick={() => setField(selected, { align: a })}>
                    {a === "left" ? "Left" : a === "center" ? "Centre" : "Right"}
                  </button>
                ))}
              </div>
              <div style={s(`display:flex;gap:8px`)}>
                <label style={s(`flex:1;font-size:12px;color:#6a6480`)}>
                  Across %
                  <input className="in" type="number" min={0} max={100} step={0.5} value={Math.round(f.x * 1000) / 10}
                    onChange={(e) => setField(selected, { x: clamp(Number(e.target.value) / 100, 0, 1) })} style={s(`margin-top:4px;padding:6px 8px`)} />
                </label>
                <label style={s(`flex:1;font-size:12px;color:#6a6480`)}>
                  Down %
                  <input className="in" type="number" min={2} max={100} step={0.5} value={Math.round(f.y * 1000) / 10}
                    onChange={(e) => setField(selected, { y: clamp(Number(e.target.value) / 100, 0.02, 1) })} style={s(`margin-top:4px;padding:6px 8px`)} />
                </label>
              </div>
            </div>

            <div className="card" style={s(`padding:16px`)}>
              <p style={s(`font-size:12px;color:#6a6480;line-height:1.55;margin:0 0 10px`)}>
                New certificates for this event are printed on the saved design. Certificates already issued keep the design they were issued with.
              </p>
              <div style={s(`display:flex;gap:8px;flex-wrap:wrap`)}>
                <button type="button" className="btn btn-g btn-s" onClick={() => setLayout(defaults)} disabled={busy}>Reset positions</button>
                {saved && <button type="button" className="btn btn-g btn-s" style={s(`color:#b4323a`)} onClick={remove} disabled={busy}>Remove design</button>}
              </div>
            </div>
          </div>
        </div>
      )}

      <style>{`@media (max-width: 1000px) { .ct-grid { grid-template-columns: minmax(0,1fr) !important; } }`}</style>
      {toast && <div className="set-toast" role="status">{toast}</div>}
    </div>
  );
}
