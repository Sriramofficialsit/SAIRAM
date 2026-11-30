"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { s } from "@/lib/style";
import { AdminAuthError, adminApi, adminJson, adminLoginHref } from "@/lib/admin";
import { OrgIcon, STATUS_BADGE, errText, muted, orgHref, plural, when, type OrgStatus, type OrgType } from "@/components/admin/orgShared";

// /admin/organizations: colleges and companies (backend
// adminOrganizationsController, superior admins only). A college's members are
// its students and faculty, a company's its professionals and recruiters.
// Each row opens the organization's own page (/admin/organizations/view?id=).

type Org = {
  id: string; name: string; type: OrgType; status: OrgStatus;
  members: number; event_count: number; created_at: string | null; updated_at: string | null;
};
type Stats = { total: number; active: number; inactive: number; colleges: number; companies: number };
type ListResponse = { organizations: Org[]; pagination: { page: number; total: number; total_pages: number }; stats: Stats };

const SORTS: [string, string][] = [
  ["created_at:DESC", "Newest first"], ["created_at:ASC", "Oldest first"], ["name:ASC", "Name A–Z"], ["name:DESC", "Name Z–A"], ["updated_at:DESC", "Recently changed"],
];

// ---------- new organization ----------

function CreateDialog({ onClose, onCreated }: { onClose: () => void; onCreated: (o: Org) => void }) {
  const [name, setName] = useState("");
  const [type, setType] = useState<OrgType>("college");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) { setError("Enter a name of at least 2 characters."); return; }
    setBusy(true);
    setError("");
    try {
      const r = await adminApi<{ organization: Org }>("/organizations", adminJson("POST", { name: name.trim(), type, status: "active" }));
      onCreated(r.organization);
    } catch (err) {
      setError(errText(err));
      setBusy(false);
    }
  };

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="org-new-title" onClick={() => !busy && onClose()}
      style={s(`position:fixed;inset:0;z-index:60;background:rgba(21,15,35,.35);display:flex;align-items:center;justify-content:center;padding:16px`)}>
      <form onSubmit={submit} onClick={(e) => e.stopPropagation()} className="card" style={s(`width:100%;max-width:440px;background:#fff;padding:22px`)}>
        <h2 id="org-new-title" className="disp" style={s(`font-size:18px;font-weight:700;margin:0 0 14px`)}>New organization</h2>
        <label style={s(`display:block;margin-bottom:12px`)}>
          <span className="eyebrow">Name</span>
          <input className="in" value={name} onChange={(e) => setName(e.target.value)} maxLength={200} autoFocus placeholder="e.g. Anna University" style={s(`margin-top:6px`)} />
        </label>
        <div className="eyebrow" style={s(`margin-bottom:6px`)}>Type</div>
        <div className="set-seg" role="radiogroup" aria-label="Organization type" style={s(`margin-bottom:8px`)}>
          {(["college", "company"] as const).map((t) => (
            <button key={t} type="button" role="radio" aria-checked={type === t} className={type === t ? "on" : ""} onClick={() => setType(t)}>
              {t === "college" ? "College" : "Company"}
            </button>
          ))}
        </div>
        <p style={s(muted + ";line-height:1.5")}>
          {type === "college"
            ? "Students and faculty choose it at signup: a new college is also added to the signup college list."
            : "Professionals and recruiters belong to it when their company name matches exactly (any capitalisation)."}
        </p>
        {error && <p role="alert" style={s(`color:#b4323a;font-size:12.5px;margin-top:10px`)}>{error}</p>}
        <div style={s(`display:flex;gap:8px;justify-content:flex-end;margin-top:16px`)}>
          <button type="button" className="btn btn-g btn-s" onClick={onClose} disabled={busy}>Cancel</button>
          <button type="submit" className="btn btn-v btn-s" disabled={busy}>{busy ? "Creating…" : "Create"}</button>
        </div>
      </form>
    </div>
  );
}

// ---------- page ----------

export default function AdminOrganizationsScreen() {
  const router = useRouter();
  const [data, setData] = useState<ListResponse | null>(null);
  const [type, setType] = useState("");
  const [status, setStatus] = useState("");
  const [sort, setSort] = useState("created_at:DESC");
  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);
  const [needsLogin, setNeedsLogin] = useState(false);
  const [forbidden, setForbidden] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setError("");
    const [sort_by, sort_order] = sort.split(":");
    try {
      setData(await adminApi<ListResponse>(`/organizations?${new URLSearchParams({ page: String(page), limit: "20", search, type, status, sort_by, sort_order })}`));
    } catch (e) {
      if (e instanceof AdminAuthError) setNeedsLogin(true);
      else if (/superior|forbidden/i.test(errText(e))) setForbidden(true);
      else setError(errText(e));
    }
  }, [page, search, type, status, sort]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { setPage(1); }, [type, status, sort, search]);

  if (needsLogin) {
    return (
      <div className="card" style={s(`padding:24px`)}>
        <b>Admin sign-in required</b>
        <div><Link href={adminLoginHref("/admin/organizations")} className="btn btn-v btn-s" style={s(`margin-top:14px;display:inline-block`)}>Sign in as admin</Link></div>
      </div>
    );
  }
  if (forbidden) {
    return <div className="card" style={s(`padding:24px`)}><b>Only superior admins can manage organizations.</b><p style={s(muted + ";margin-top:6px")}>Ask a superior admin if an organization needs changing.</p></div>;
  }

  const st = data?.stats;
  const filterCards: [string, number, string, () => void, boolean][] = st ? [
    ["Active", st.active, "#1f8a55", () => setStatus(status === "active" ? "" : "active"), status === "active"],
    ["Inactive", st.inactive, "#b4323a", () => setStatus(status === "inactive" ? "" : "inactive"), status === "inactive"],
    ["Colleges", st.colleges, "#5b21b6", () => setType(type === "college" ? "" : "college"), type === "college"],
    ["Companies", st.companies, "#2f6fb0", () => setType(type === "company" ? "" : "company"), type === "company"],
  ] : [];

  return (
    <div data-screen>
      <div style={s(`display:flex;align-items:flex-start;justify-content:space-between;gap:16px;flex-wrap:wrap;margin-bottom:16px`)}>
        <div>
          <h1 className="disp" style={s(`font-size:24px;font-weight:600`)}>Organizations</h1>
          <p style={s(`font-size:12.5px;color:#7a7489;margin-top:3px`)}>
            {st ? `${plural(st.total, "organization")} · colleges have students and faculty, companies have professionals and recruiters` : "Loading…"}
          </p>
        </div>
        <button type="button" className="btn btn-v btn-s" onClick={() => setCreating(true)}>
          <svg className="ic" viewBox="0 0 24 24" style={s(`width:13px;height:13px;stroke:#fff`)}><use href="#a-plus" /></svg>New organization
        </button>
      </div>

      {st && (
        <div style={s(`display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:12px;margin-bottom:16px`)}>
          {filterCards.map(([label, n, color, onClick, on]) => (
            <button key={label} type="button" className="card" onClick={onClick} aria-pressed={on}
              style={s(`padding:14px 16px;text-align:left;cursor:pointer;border:${on ? "2px solid #7c3aed" : "1px solid rgba(255,255,255,.82)"}`)}>
              <div className="eyebrow">{label}</div>
              <div className="disp" style={s(`font-size:24px;font-weight:700;color:${color};margin-top:4px`)}>{n}</div>
            </button>
          ))}
        </div>
      )}

      <form onSubmit={(e) => { e.preventDefault(); setSearch(q.trim()); }} style={s(`display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px`)}>
        <input className="in" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search organizations…" aria-label="Search organizations" style={s(`flex:1;min-width:200px`)} />
        <select className="in" value={type} onChange={(e) => setType(e.target.value)} aria-label="Type" style={s(`width:auto`)}>
          <option value="">All types</option><option value="college">Colleges</option><option value="company">Companies</option>
        </select>
        <select className="in" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status" style={s(`width:auto`)}>
          <option value="">Any status</option><option value="active">Active</option><option value="inactive">Inactive</option>
        </select>
        <select className="in" value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort" style={s(`width:auto`)}>
          {SORTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <button type="submit" className="btn btn-v btn-s">Search</button>
      </form>

      {error && <div className="card" style={s(`padding:12px 16px;color:#b4323a;margin-bottom:12px`)}>{error}</div>}

      <div className="card" style={s(`padding:4px 0;overflow-x:auto`)}>
        <table style={s(`width:100%;border-collapse:collapse;font-size:13px;min-width:680px`)}>
          <thead>
            <tr style={s(`text-align:left;color:#9a8fb5;font-size:11px;text-transform:uppercase;letter-spacing:.4px`)}>
              <th style={s(`padding:10px 16px`)}>Organization</th><th style={s(`padding:10px`)}>Type</th><th style={s(`padding:10px`)}>Status</th>
              <th style={s(`padding:10px`)}>Members</th><th style={s(`padding:10px`)}>Private CTF events</th><th style={s(`padding:10px`)}>Added</th>
            </tr>
          </thead>
          <tbody>
            {data === null ? (
              <tr><td colSpan={6} style={s(`padding:18px 16px;color:#9a8fb5`)}>Loading…</td></tr>
            ) : data.organizations.length === 0 ? (
              <tr><td colSpan={6} style={s(`padding:18px 16px;color:#9a8fb5`)}>{search || type || status ? "No organizations match." : "No organizations yet. Create the first one."}</td></tr>
            ) : data.organizations.map((o) => (
              <tr key={o.id} onClick={() => router.push(orgHref(o.id))} className="adm-org-row"
                style={s(`border-top:1px solid rgba(124,58,237,.08);cursor:pointer`)}>
                <td style={s(`padding:10px 16px`)}>
                  <span style={s(`display:flex;align-items:center;gap:10px`)}>
                    <OrgIcon type={o.type} />
                    <Link href={orgHref(o.id)} onClick={(e) => e.stopPropagation()} style={s(`font-weight:600;color:inherit;text-decoration:none`)}>{o.name}</Link>
                  </span>
                </td>
                <td style={s(`padding:10px`)}><span className={`st ${o.type === "college" ? "st-v" : "st-info"}`}>{o.type}</span></td>
                <td style={s(`padding:10px`)}><span className={`st ${STATUS_BADGE[o.status]}`}>{o.status}</span></td>
                <td style={s(`padding:10px`)}>{plural(o.members, "member")}</td>
                <td style={s(`padding:10px;color:${o.event_count ? "inherit" : "#9a8fb5"}`)}>{o.event_count ? plural(o.event_count, "event") : "—"}</td>
                <td style={s(`padding:10px;color:#6a6480`)}>{when(o.created_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {data && data.pagination.total_pages > 1 && (
        <div style={s(`display:flex;gap:8px;align-items:center;justify-content:center;margin-top:12px`)}>
          <button type="button" className="btn btn-g btn-s" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
          <span style={s(muted)}>Page {data.pagination.page} of {data.pagination.total_pages} · {data.pagination.total} organizations</span>
          <button type="button" className="btn btn-g btn-s" disabled={page >= data.pagination.total_pages} onClick={() => setPage(page + 1)}>Next</button>
        </div>
      )}

      {creating && <CreateDialog onClose={() => setCreating(false)} onCreated={(o) => router.push(orgHref(o.id))} />}

      <style>{`.adm-org-row:hover, .adm-org-row:focus-within { background: rgba(124,58,237,.05); }`}</style>
    </div>
  );
}
