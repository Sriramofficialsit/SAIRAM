"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { s } from "@/lib/style";
import { AdminAuthError, adminApi, adminDownload, adminJson, adminLoginHref, getStoredAdmin } from "@/lib/admin";
import { certificateHref } from "@/components/screens/AdminCertificatesScreen";

// /admin/certificates/view?serial=<serial>: one certificate (any admin).
// Download its PDF exactly as the holder gets it, revoke it with a reason
// (the public verify page says "revoked" at once), or reinstate it. Both
// are recorded in the shared audit log.

type Detail = {
  serial: string; holderName: string; trackCode: string; trackTitle: string; level: string; kind: "track" | "event";
  score?: number; issuedAt: string; status: "valid" | "revoked"; revokedAt: string | null;
  accountType: string; accountId: string; nickname: string | null; username: string | null; accountDeleted: boolean;
  eventId: string | null; trackSummary: string | null; printedOnTemplate: boolean; revokedReason: string | null; revokedBy: string | null;
};

const ACCOUNT_TABLE: Record<string, string> = { learner: "users", organisation: "organisation", professionals: "professionals" };
const ACCOUNT_LABEL: Record<string, string> = { learner: "Learner", organisation: "College account", professionals: "Professional account" };
const muted = `font-size:11.5px;color:#9a8fb5`;
const whenTime = (iso: string) => new Date(iso).toLocaleString(undefined, { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" });

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div style={s(`display:flex;justify-content:space-between;gap:12px;padding:8px 0;border-bottom:1px solid rgba(124,58,237,.08);font-size:13px`)}>
      <span style={s(`color:#6a6480`)}>{label}</span>
      <span style={s(`font-weight:600;text-align:right;overflow-wrap:anywhere`)}>{value || "—"}</span>
    </div>
  );
}

export default function AdminCertificateScreen() {
  const serial = useSearchParams().get("serial") || "";
  const [cert, setCert] = useState<Detail | null>(null);
  const [loadError, setLoadError] = useState("");
  const [needsLogin, setNeedsLogin] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [superior, setSuperior] = useState(false);

  const load = useCallback(async () => {
    if (!serial) { setLoadError("No certificate selected."); return; }
    try {
      setCert((await adminApi<{ certificate: Detail }>(`/certificates/${encodeURIComponent(serial)}`)).certificate);
    } catch (e) {
      if (e instanceof AdminAuthError) setNeedsLogin(true);
      else setLoadError((e as Error).message);
    }
  }, [serial]);
  useEffect(() => { setSuperior(getStoredAdmin()?.adminRole === "superior_admin"); load(); }, [load]);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(""), 4000); return () => clearTimeout(t); }, [toast]);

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

  if (needsLogin) {
    return (
      <div className="card" style={s(`padding:24px`)}>
        <b>Admin sign-in required</b>
        <div><Link href={adminLoginHref(certificateHref(serial))} className="btn btn-v btn-s" style={s(`margin-top:14px;display:inline-block`)}>Sign in as admin</Link></div>
      </div>
    );
  }
  if (!cert) {
    return (
      <div data-screen>
        <Link href="/admin/certificates" style={s(`font-size:12.5px;color:#5b21b6;font-weight:600`)}>← All certificates</Link>
        <div className="card" style={s(`padding:24px;margin-top:14px;color:${loadError ? "#b4323a" : "#9a8fb5"}`)}>{loadError || "Loading…"}</div>
      </div>
    );
  }

  const event = cert.kind === "event";
  const revoke = () => run(async () => {
    if (reason.trim().length < 5) throw new Error("Give a reason of at least 5 characters (it's recorded and shown to other admins).");
    if (!window.confirm(`Revoke ${cert.serial}?\n\nThe public verify page will show it as revoked and ${cert.holderName} can no longer download it.`)) return;
    await adminApi(`/certificates/${encodeURIComponent(cert.serial)}/revoke`, adminJson("POST", { reason: reason.trim() }));
    setReason("");
    await load();
    return "Certificate revoked";
  });
  const reinstate = () => run(async () => {
    if (!window.confirm(`Reinstate ${cert.serial}? It becomes valid again.`)) return;
    await adminApi(`/certificates/${encodeURIComponent(cert.serial)}/reinstate`, adminJson("POST"));
    await load();
    return "Certificate reinstated";
  });
  const download = () => run(async () => {
    await adminDownload(`/certificates/${encodeURIComponent(cert.serial)}/pdf`, `CyberThulir-${cert.serial}.pdf`);
  });

  return (
    <div data-screen>
      <Link href="/admin/certificates" style={s(`font-size:12.5px;color:#5b21b6;font-weight:600`)}>← All certificates</Link>

      <div style={s(`display:flex;align-items:center;gap:16px;flex-wrap:wrap;margin:14px 0 18px`)}>
        <span style={s(`width:56px;height:56px;border-radius:16px;background:${event ? "rgba(47,159,224,.12)" : "rgba(124,58,237,.1)"};display:flex;align-items:center;justify-content:center;flex:none`)}>
          <svg className="ic" viewBox="0 0 24 24" style={s(`width:28px;height:28px;stroke:${event ? "#2f6fb0" : "#5b21b6"}`)}><use href={event ? "#a-flag" : "#a-cert"} /></svg>
        </span>
        <div style={s(`flex:1;min-width:220px`)}>
          <h1 className="disp mono" style={s(`font-size:22px;font-weight:600`)}>{cert.serial}</h1>
          <div style={s(`display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-top:6px`)}>
            <span className={`st ${cert.status === "valid" ? "st-ok" : "st-no"}`}>{cert.status}</span>
            <span className={`st ${event ? "st-info" : "st-v"}`}>{event ? "CTF event" : "certification"}</span>
            <span style={s(muted)}>issued {whenTime(cert.issuedAt)}</span>
          </div>
        </div>
        <div style={s(`display:flex;gap:8px;flex-wrap:wrap`)}>
          <Link href={`/verify?serial=${encodeURIComponent(cert.serial)}`} target="_blank" className="btn btn-g btn-s">Public verify page</Link>
          <button type="button" className="btn btn-v btn-s" onClick={download} disabled={busy || cert.status !== "valid"} title={cert.status !== "valid" ? "Reinstate it to download" : undefined}>Download PDF</button>
        </div>
      </div>

      {cert.status === "revoked" && (
        <div className="card" style={s(`padding:14px 16px;margin-bottom:16px;background:rgba(229,72,77,.07);font-size:13px;color:#7a2a30;line-height:1.55`)}>
          <b>Revoked</b>{cert.revokedAt ? ` on ${whenTime(cert.revokedAt)}` : ""}{cert.revokedBy ? ` by ${cert.revokedBy}` : ""}.
          {cert.revokedReason && <> Reason: <i>{cert.revokedReason}</i></>}
        </div>
      )}
      {error && <div className="card" role="alert" style={s(`padding:12px 16px;margin-bottom:16px;color:#b4323a;font-size:13px`)}>{error}</div>}

      <div style={s(`display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:16px;align-items:start`)}>
        <div className="card" style={s(`padding:20px`)}>
          <div className="disp" style={s(`font-size:14px;font-weight:600;margin-bottom:8px`)}>Certificate</div>
          <Row label={event ? "Event" : "Certification"} value={cert.trackTitle} />
          <Row label="Code" value={<span className="mono">{cert.trackCode}</span>} />
          {event ? <Row label="Event score" value={`${cert.score ?? 0} points`} /> : <Row label="Level" value={cert.level} />}
          <Row label="Issued" value={whenTime(cert.issuedAt)} />
          {event && <Row label="Design" value={cert.printedOnTemplate ? "The event's uploaded design" : "Standard CyberThulir design"} />}
          {cert.trackSummary && <p style={s(muted + ";margin-top:10px;line-height:1.5")}>{cert.trackSummary}</p>}
          {event && <div style={s(`margin-top:12px`)}><Link href="/admin/ctf" style={s(`font-size:12.5px;color:#5b21b6;font-weight:600`)}>Open CTF Events →</Link></div>}
        </div>

        <div className="card" style={s(`padding:20px`)}>
          <div className="disp" style={s(`font-size:14px;font-weight:600;margin-bottom:8px`)}>Holder</div>
          <Row label="Name printed" value={cert.holderName} />
          {cert.accountDeleted ? (
            <p style={s(muted + ";margin-top:10px")}>The account was deleted, so the certificate was revoked and the name removed. It can&apos;t be reinstated.</p>
          ) : (
            <>
              <Row label="Nickname (public)" value={cert.nickname ? `@${cert.nickname}` : null} />
              <Row label="Login username (private)" value={cert.username ? `@${cert.username}` : null} />
              <Row label="Account" value={ACCOUNT_LABEL[cert.accountType] || cert.accountType} />
              {superior && ACCOUNT_TABLE[cert.accountType] && (
                <div style={s(`margin-top:12px`)}>
                  <Link href={`/admin/users?open=${cert.accountId}&table=${ACCOUNT_TABLE[cert.accountType]}`} style={s(`font-size:12.5px;color:#5b21b6;font-weight:600`)}>Open account in Users →</Link>
                </div>
              )}
            </>
          )}
        </div>

        <div className="card" style={s(`padding:20px;border:1px solid ${cert.status === "valid" ? "rgba(229,72,77,.25)" : "rgba(124,58,237,.18)"}`)}>
          {cert.status === "valid" ? (
            <>
              <div className="disp" style={s(`font-size:14px;font-weight:600;margin-bottom:8px;color:#b4323a`)}>Revoke</div>
              <p style={s(`font-size:12.5px;color:#6a6480;line-height:1.55;margin-bottom:10px`)}>
                For a certificate issued by mistake or obtained by cheating. Anyone checking the serial sees it&apos;s revoked, and the holder can no longer download it. You can reinstate it later.
              </p>
              <textarea className="in" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} rows={3} placeholder="Reason (recorded in the audit log)" aria-label="Reason for revoking" style={s(`resize:vertical`)} />
              <div style={s(`display:flex;justify-content:flex-end;margin-top:10px`)}>
                <button type="button" className="btn btn-g btn-s" style={s(`color:#b4323a`)} disabled={busy || reason.trim().length < 5} onClick={revoke}>Revoke certificate</button>
              </div>
            </>
          ) : (
            <>
              <div className="disp" style={s(`font-size:14px;font-weight:600;margin-bottom:8px`)}>Reinstate</div>
              <p style={s(`font-size:12.5px;color:#6a6480;line-height:1.55;margin-bottom:10px`)}>
                {cert.accountDeleted ? "Not possible: the holder's account was deleted." : "Makes the certificate valid again: it verifies and can be downloaded."}
              </p>
              <button type="button" className="btn btn-v btn-s" disabled={busy || cert.accountDeleted} onClick={reinstate}>Reinstate certificate</button>
            </>
          )}
        </div>
      </div>

      {toast && <div className="set-toast" role="status">{toast}</div>}
    </div>
  );
}
