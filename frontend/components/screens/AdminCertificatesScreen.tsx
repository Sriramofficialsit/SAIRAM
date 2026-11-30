"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { s } from "@/lib/style";
import { AdminAuthError, adminApi, adminLoginHref } from "@/lib/admin";

// /admin/certificates: every issued certificate, certification tracks and
// CTF Arena events (backend certificateService.adminList, any admin). Each
// row opens /admin/certificates/view?serial= (details, PDF, revoke, reinstate).

export type AdminCertificate = {
  serial: string; holderName: string; trackCode: string; trackTitle: string; level: string;
  kind: "track" | "event"; score?: number; issuedAt: string; status: "valid" | "revoked"; revokedAt: string | null;
  accountType: string; accountId: string; nickname: string | null; eventId: string | null; revokedReason: string | null;
};
type ListResponse = {
  items: AdminCertificate[]; page: number; pageSize: number; total: number;
  stats: { total: number; valid: number; revoked: number; tracks: number; events: number };
  options: { tracks: { code: string; title: string }[]; events: { code: string; title: string; count: number }[] };
};

export const certificateHref = (serial: string) => `/admin/certificates/view?serial=${encodeURIComponent(serial)}`;
const muted = `font-size:11.5px;color:#9a8fb5`;
const when = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

export default function AdminCertificatesScreen() {
  const router = useRouter();
  const [data, setData] = useState<ListResponse | null>(null);
  const [status, setStatus] = useState("");
  const [kind, setKind] = useState("");
  const [track, setTrack] = useState("");
  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [needsLogin, setNeedsLogin] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      setData(await adminApi<ListResponse>(`/certificates?${new URLSearchParams({ status, kind, track, q: search, page: String(page) })}`));
    } catch (e) {
      if (e instanceof AdminAuthError) setNeedsLogin(true);
      else setError((e as Error).message);
    }
  }, [status, kind, track, search, page]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { setPage(1); }, [status, kind, track, search]);
  useEffect(() => { setTrack(""); }, [kind]);

  if (needsLogin) {
    return (
      <div className="card" style={s(`padding:24px`)}>
        <b>Admin sign-in required</b>
        <div><Link href={adminLoginHref("/admin/certificates")} className="btn btn-v btn-s" style={s(`margin-top:14px;display:inline-block`)}>Sign in as admin</Link></div>
      </div>
    );
  }

  const st = data?.stats;
  const cards: [string, number, string, () => void, boolean][] = st ? [
    ["Valid", st.valid, "#1f8a55", () => setStatus(status === "valid" ? "" : "valid"), status === "valid"],
    ["Revoked", st.revoked, "#b4323a", () => setStatus(status === "revoked" ? "" : "revoked"), status === "revoked"],
    ["Certifications", st.tracks, "#5b21b6", () => setKind(kind === "track" ? "" : "track"), kind === "track"],
    ["CTF events", st.events, "#2f6fb0", () => setKind(kind === "event" ? "" : "event"), kind === "event"],
  ] : [];
  const trackOptions = data
    ? kind === "event" ? data.options.events.map((e) => ({ code: e.code, label: `${e.title} (${e.count})` }))
      : kind === "track" ? data.options.tracks.map((t) => ({ code: t.code, label: `${t.code} · ${t.title}` }))
        : [...data.options.tracks.map((t) => ({ code: t.code, label: `${t.code} · ${t.title}` })), ...data.options.events.map((e) => ({ code: e.code, label: `Event: ${e.title}` }))]
    : [];
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <div data-screen>
      <div style={s(`display:flex;align-items:flex-start;justify-content:space-between;gap:16px;flex-wrap:wrap;margin-bottom:16px`)}>
        <div>
          <h1 className="disp" style={s(`font-size:24px;font-weight:600`)}>Certificates</h1>
          <p style={s(`font-size:12.5px;color:#7a7489;margin-top:3px`)}>
            {st ? `${st.total.toLocaleString()} issued · certification tracks and CTF Arena events · revoking takes effect on the public verify page at once` : "Loading…"}
          </p>
        </div>
        <Link href="/admin/ctf" className="btn btn-g btn-s">CTF event designs</Link>
      </div>

      {st && (
        <div style={s(`display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:12px;margin-bottom:16px`)}>
          {cards.map(([label, n, color, onClick, on]) => (
            <button key={label} type="button" className="card" onClick={onClick} aria-pressed={on}
              style={s(`padding:14px 16px;text-align:left;cursor:pointer;border:${on ? "2px solid #7c3aed" : "1px solid rgba(255,255,255,.82)"}`)}>
              <div className="eyebrow">{label}</div>
              <div className="disp" style={s(`font-size:24px;font-weight:700;color:${color};margin-top:4px`)}>{n}</div>
            </button>
          ))}
        </div>
      )}

      <form onSubmit={(e) => { e.preventDefault(); setSearch(q.trim()); }} style={s(`display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px`)}>
        <input className="in" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Serial, printed name or nickname…" aria-label="Search certificates" style={s(`flex:1;min-width:200px`)} />
        <select className="in" value={kind} onChange={(e) => setKind(e.target.value)} aria-label="Type" style={s(`width:auto`)}>
          <option value="">All types</option><option value="track">Certifications</option><option value="event">CTF events</option>
        </select>
        <select className="in" value={track} onChange={(e) => setTrack(e.target.value)} aria-label="Certification or event" style={s(`width:auto;max-width:260px`)}>
          <option value="">{kind === "event" ? "Every event" : kind === "track" ? "Every certification" : "Every certificate"}</option>
          {trackOptions.map((o) => <option key={o.code} value={o.code}>{o.label}</option>)}
        </select>
        <select className="in" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status" style={s(`width:auto`)}>
          <option value="">Any status</option><option value="valid">Valid</option><option value="revoked">Revoked</option>
        </select>
        <button type="submit" className="btn btn-v btn-s">Search</button>
      </form>

      {error && <div className="card" style={s(`padding:12px 16px;color:#b4323a;margin-bottom:12px`)}>{error}</div>}

      <div className="card" style={s(`padding:4px 0;overflow-x:auto`)}>
        <table style={s(`width:100%;border-collapse:collapse;font-size:13px;min-width:760px`)}>
          <thead>
            <tr style={s(`text-align:left;color:#9a8fb5;font-size:11px;text-transform:uppercase;letter-spacing:.4px`)}>
              <th style={s(`padding:10px 16px`)}>Serial</th><th style={s(`padding:10px`)}>Holder</th><th style={s(`padding:10px`)}>Certificate</th>
              <th style={s(`padding:10px`)}>Result</th><th style={s(`padding:10px`)}>Issued</th><th style={s(`padding:10px`)}>Status</th>
            </tr>
          </thead>
          <tbody>
            {data === null ? (
              <tr><td colSpan={6} style={s(`padding:18px 16px;color:#9a8fb5`)}>Loading…</td></tr>
            ) : data.items.length === 0 ? (
              <tr><td colSpan={6} style={s(`padding:18px 16px;color:#9a8fb5`)}>{search || status || kind || track ? "No certificates match." : "No certificates issued yet."}</td></tr>
            ) : data.items.map((c) => (
              <tr key={c.serial} onClick={() => router.push(certificateHref(c.serial))} className="adm-cert-row" style={s(`border-top:1px solid rgba(124,58,237,.08);cursor:pointer`)}>
                <td style={s(`padding:10px 16px`)}>
                  <Link href={certificateHref(c.serial)} onClick={(e) => e.stopPropagation()} className="mono" style={s(`font-weight:700;color:#5b21b6;text-decoration:none;font-size:12.5px`)}>{c.serial}</Link>
                </td>
                <td style={s(`padding:10px`)}>
                  <div style={s(`font-weight:600`)}>{c.holderName}</div>
                  <div style={s(muted)}>{c.nickname ? `@${c.nickname}` : "account deleted"}</div>
                </td>
                <td style={s(`padding:10px`)}>
                  <div style={s(`font-weight:600`)}>{c.trackTitle}</div>
                  <div style={s(muted)}><span className={`st ${c.kind === "event" ? "st-info" : "st-v"}`} style={s(`font-size:9.5px`)}>{c.kind === "event" ? "CTF event" : c.trackCode}</span></div>
                </td>
                <td style={s(`padding:10px;color:#6a6480`)}>{c.kind === "event" ? `${c.score ?? 0} pts` : c.level}</td>
                <td style={s(`padding:10px;color:#6a6480`)}>{when(c.issuedAt)}</td>
                <td style={s(`padding:10px`)}><span className={`st ${c.status === "valid" ? "st-ok" : "st-no"}`}>{c.status}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {data && pages > 1 && (
        <div style={s(`display:flex;gap:8px;align-items:center;justify-content:center;margin-top:12px`)}>
          <button type="button" className="btn btn-g btn-s" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
          <span style={s(muted)}>Page {data.page} of {pages} · {data.total} certificates</span>
          <button type="button" className="btn btn-g btn-s" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</button>
        </div>
      )}

      <style>{`.adm-cert-row:hover, .adm-cert-row:focus-within { background: rgba(124,58,237,.05); }`}</style>
    </div>
  );
}
