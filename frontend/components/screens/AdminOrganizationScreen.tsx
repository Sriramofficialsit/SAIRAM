"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { s } from "@/lib/style";
import { AdminAuthError, adminApi, adminJson, adminLoginHref } from "@/lib/admin";
import { UserAvatar } from "@/components/UserAvatar";
import { OrgIcon, STATUS_BADGE, errText, muted, orgHref, plural, when, whenTime, type OrgStatus, type OrgType } from "@/components/admin/orgShared";

// /admin/organizations/view?id=<id>: one organization in full (superior
// admins only). Its numbers, members (opening each on the Users page), private
// CTF events, and the changes an admin can make: rename, type, deactivate /
// reactivate (cascades to its members), delete. Every change is recorded in
// the shared audit log (Squads safety → Audit log).

type OrgDetail = {
  id: string; name: string; type: OrgType; status: OrgStatus; members: number; event_count: number;
  created_at: string | null; updated_at: string | null;
  breakdown?: { students?: number; faculty?: number; professionals?: number; recruiters?: number };
  member_status?: { active: number; inactive: number };
  events?: { id: string; title: string; starts_at: string; ends_at: string; phase: "draft" | "upcoming" | "live" | "ended" }[];
};
type Member = {
  id: string; table: "organisation" | "professionals"; username: string; email: string; nickname: string | null;
  avatar: string | null; user_type: string | null; current_status: string | null; is_email_verified: boolean; created_at: string | null;
};
type MembersResponse = { members: Member[]; pagination: { page: number; total: number; total_pages: number } };

const PHASE_BADGE: Record<string, string> = { live: "st-ok", upcoming: "st-v", ended: "st-info", draft: "st-warn" };
const ROLE_LABEL: Record<string, string> = { student: "Student", faculty: "Faculty", professional: "Professional", recruiter: "Recruiter" };
const cardTitle = `font-size:14px;font-weight:600;margin-bottom:12px`;

function Stat({ label, value, color = "#1f1633", sub }: { label: string; value: React.ReactNode; color?: string; sub?: string }) {
  return (
    <div className="card" style={s(`padding:16px 18px`)}>
      <div className="eyebrow">{label}</div>
      <div className="disp" style={s(`font-size:24px;font-weight:700;color:${color};margin-top:4px`)}>{value}</div>
      {sub && <div style={s(muted + ";margin-top:2px")}>{sub}</div>}
    </div>
  );
}

// ---------- members ----------

function Members({ org }: { org: OrgDetail }) {
  const [data, setData] = useState<MembersResponse | null>(null);
  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");
  const [role, setRole] = useState("");
  const [page, setPage] = useState(1);
  const [error, setError] = useState("");
  const router = useRouter();
  const roles = org.type === "college" ? ["student", "faculty"] : ["professional", "recruiter"];

  useEffect(() => {
    setError("");
    adminApi<MembersResponse>(`/organizations/${org.id}/members?${new URLSearchParams({ search, role, page: String(page) })}`)
      .then(setData)
      .catch((e) => setError(errText(e)));
  }, [org.id, org.members, search, role, page]);
  useEffect(() => { setPage(1); }, [search, role]);

  const userHref = (m: Member) => `/admin/users?open=${m.id}&table=${m.table}`;

  return (
    <div className="card" style={s(`padding:20px`)}>
      <div style={s(`display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:12px`)}>
        <div className="disp" style={s(`font-size:14px;font-weight:600`)}>Members{data ? ` · ${data.pagination.total}` : ""}</div>
        <form onSubmit={(e) => { e.preventDefault(); setSearch(q.trim()); }} style={s(`display:flex;gap:6px;flex-wrap:wrap`)}>
          <input className="in" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nickname, username or email" aria-label="Search members" style={s(`width:240px;max-width:100%;padding:8px 10px;font-size:12.5px`)} />
          <select className="in" value={role} onChange={(e) => setRole(e.target.value)} aria-label="Role" style={s(`width:auto;padding:8px 10px;font-size:12.5px`)}>
            <option value="">Everyone</option>
            {roles.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}s</option>)}
          </select>
          <button type="submit" className="btn btn-g btn-s">Search</button>
        </form>
      </div>
      {error && <p style={s(`color:#b4323a;font-size:12.5px`)}>{error}</p>}
      <div style={s(`overflow-x:auto`)}>
        <table style={s(`width:100%;border-collapse:collapse;font-size:13px;min-width:640px`)}>
          <thead>
            <tr style={s(`text-align:left;color:#9a8fb5;font-size:11px;text-transform:uppercase;letter-spacing:.4px`)}>
              <th style={s(`padding:8px 6px`)}>Member</th><th style={s(`padding:8px`)}>Role</th><th style={s(`padding:8px`)}>Email</th>
              <th style={s(`padding:8px`)}>Status</th><th style={s(`padding:8px`)}>Joined</th>
            </tr>
          </thead>
          <tbody>
            {data === null ? (
              <tr><td colSpan={5} style={s(`padding:14px 6px;color:#9a8fb5`)}>Loading…</td></tr>
            ) : data.members.length === 0 ? (
              <tr><td colSpan={5} style={s(`padding:14px 6px;color:#9a8fb5`)}>{search || role ? "No members match." : "No members yet."}</td></tr>
            ) : data.members.map((m) => (
              <tr key={m.id} className="adm-org-row" tabIndex={0} onClick={() => router.push(userHref(m))} onKeyDown={(e) => e.key === "Enter" && router.push(userHref(m))}
                style={s(`border-top:1px solid rgba(124,58,237,.08);cursor:pointer`)}>
                <td style={s(`padding:9px 6px`)}>
                  <div style={s(`display:flex;gap:10px;align-items:center`)}>
                    <UserAvatar avatar={m.avatar} name={m.nickname || m.username} fallback="mascot" size={30} radius={9} />
                    <div style={s(`min-width:0`)}>
                      <Link href={userHref(m)} onClick={(e) => e.stopPropagation()} style={s(`font-weight:700;color:inherit;text-decoration:none`)}>{m.nickname || m.username}</Link>
                      <div style={s(muted)}>@{m.username}</div>
                    </div>
                  </div>
                </td>
                <td style={s(`padding:9px 8px`)}>{ROLE_LABEL[m.user_type || ""] || m.user_type || "—"}</td>
                <td style={s(`padding:9px 8px;color:#6a6480;word-break:break-all`)}>
                  {m.email}{!m.is_email_verified && <span className="st st-warn" style={s(`margin-left:6px;font-size:9.5px`)}>unverified</span>}
                </td>
                <td style={s(`padding:9px 8px`)}><span className={`st ${STATUS_BADGE[m.current_status || ""] || "st-info"}`}>{m.current_status || "—"}</span></td>
                <td style={s(`padding:9px 8px;color:#6a6480`)}>{when(m.created_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {data && data.pagination.total_pages > 1 && (
        <div style={s(`display:flex;gap:6px;align-items:center;justify-content:center;margin-top:12px`)}>
          <button type="button" className="btn btn-g btn-s" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
          <span style={s(muted)}>Page {data.pagination.page} of {data.pagination.total_pages}</span>
          <button type="button" className="btn btn-g btn-s" disabled={page >= data.pagination.total_pages} onClick={() => setPage(page + 1)}>Next</button>
        </div>
      )}
    </div>
  );
}

// ---------- page ----------

export default function AdminOrganizationScreen() {
  const id = useSearchParams().get("id") || "";
  const router = useRouter();
  const [org, setOrg] = useState<OrgDetail | null>(null);
  const [name, setName] = useState("");
  const [type, setType] = useState<OrgType>("college");
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [error, setError] = useState("");
  const [needsLogin, setNeedsLogin] = useState(false);
  const [forbidden, setForbidden] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState("");
  const [toast, setToast] = useState("");

  const load = useCallback(async () => {
    if (!id) { setLoadError("No organization selected."); return; }
    try {
      const r = await adminApi<{ organization: OrgDetail }>(`/organizations/${encodeURIComponent(id)}`);
      setOrg(r.organization);
      setName(r.organization.name);
      setType(r.organization.type);
    } catch (e) {
      if (e instanceof AdminAuthError) setNeedsLogin(true);
      else if (/superior|forbidden/i.test(errText(e))) setForbidden(true);
      else setLoadError(errText(e));
    }
  }, [id]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(""), 4500); return () => clearTimeout(t); }, [toast]);

  const run = async (fn: () => Promise<string | void>) => {
    setBusy(true);
    setError("");
    try {
      const message = await fn();
      if (message) setToast(message);
    } catch (e) {
      setError(errText(e));
    } finally {
      setBusy(false);
    }
  };

  if (needsLogin) {
    return (
      <div className="card" style={s(`padding:24px`)}>
        <b>Admin sign-in required</b>
        <div><Link href={adminLoginHref(orgHref(id))} className="btn btn-v btn-s" style={s(`margin-top:14px;display:inline-block`)}>Sign in as admin</Link></div>
      </div>
    );
  }
  if (forbidden) {
    return <div className="card" style={s(`padding:24px`)}><b>Only superior admins can manage organizations.</b></div>;
  }
  if (!org) {
    return (
      <div data-screen>
        <Link href="/admin/organizations" style={s(`font-size:12.5px;color:#5b21b6;font-weight:600`)}>← All organizations</Link>
        <div className="card" style={s(`padding:24px;margin-top:14px;color:${loadError ? "#b4323a" : "#9a8fb5"}`)}>{loadError || "Loading…"}</div>
      </div>
    );
  }

  const active = org.member_status?.active ?? 0;
  const inactive = org.member_status?.inactive ?? 0;
  const dirty = name.trim() !== org.name || type !== org.type;
  const deleteBlock = org.members > 0
    ? `it has ${plural(org.members, "member")}. Deactivate it instead, or move the members first.`
    : org.event_count > 0
      ? `it has ${plural(org.event_count, "private CTF event")}. Delete those events or open them to everyone first.`
      : "";

  const save = () => run(async () => {
    const body: Record<string, string> = {};
    if (name.trim() !== org.name) body.name = name.trim();
    if (type !== org.type) body.type = type;
    if (Object.keys(body).length === 0) return;
    await adminApi(`/organizations/${org.id}`, adminJson("PATCH", body));
    await load();
    return "Organization saved";
  });

  const setStatus = (next: OrgStatus) => {
    const question = next === "inactive"
      ? `Deactivate ${org.name}?\n\n${plural(active, "active member")} will be set inactive and signed out everywhere. Members you suspended individually are left as they are. Reactivating restores exactly these members.`
      : `Reactivate ${org.name}?\n\nThe members that were set inactive when it was deactivated get their accounts back.`;
    if (!window.confirm(question)) return;
    run(async () => {
      const r = await adminApi<{ message: string }>(`/organizations/${org.id}`, adminJson("PATCH", { status: next }));
      await load();
      return r.message;
    });
  };

  const remove = () => run(async () => {
    await adminApi(`/organizations/${org.id}`, adminJson("DELETE"));
    router.push("/admin/organizations");
  });

  const roleStats: [string, number][] = org.type === "college"
    ? [["Students", org.breakdown?.students ?? 0], ["Faculty", org.breakdown?.faculty ?? 0]]
    : [["Professionals", org.breakdown?.professionals ?? 0], ["Recruiters", org.breakdown?.recruiters ?? 0]];

  return (
    <div data-screen>
      <Link href="/admin/organizations" style={s(`font-size:12.5px;color:#5b21b6;font-weight:600`)}>← All organizations</Link>

      <div style={s(`display:flex;align-items:center;gap:16px;flex-wrap:wrap;margin:14px 0 18px`)}>
        <OrgIcon type={org.type} size={56} />
        <div style={s(`flex:1;min-width:220px`)}>
          <h1 className="disp" style={s(`font-size:24px;font-weight:600;overflow-wrap:anywhere`)}>{org.name}</h1>
          <div style={s(`display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-top:6px`)}>
            <span className={`st ${org.type === "college" ? "st-v" : "st-info"}`}>{org.type}</span>
            <span className={`st ${STATUS_BADGE[org.status]}`}>{org.status}</span>
            <span style={s(muted)}>added {when(org.created_at)} · last changed {when(org.updated_at)}</span>
          </div>
        </div>
        {org.status === "active" ? (
          <button type="button" className="btn btn-g btn-s" style={s(`color:#b4323a`)} disabled={busy} onClick={() => setStatus("inactive")}>Deactivate</button>
        ) : (
          <button type="button" className="btn btn-v btn-s" disabled={busy} onClick={() => setStatus("active")}>Reactivate</button>
        )}
      </div>

      {org.status === "inactive" && (
        <div className="card" style={s(`padding:12px 16px;margin-bottom:16px;background:rgba(229,72,77,.07);font-size:12.5px;color:#7a2a30`)}>
          This organization is inactive: its members that were active when it was deactivated can&apos;t sign in until you reactivate it.
        </div>
      )}
      {error && <div className="card" role="alert" style={s(`padding:12px 16px;margin-bottom:16px;color:#b4323a;font-size:13px`)}>{error}</div>}

      <div style={s(`display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px;margin-bottom:16px`)}>
        <Stat label="Members" value={org.members} />
        {roleStats.map(([label, n]) => <Stat key={label} label={label} value={n} />)}
        <Stat label="Active / inactive" value={<>{active}<span style={s(`color:#9a8fb5;font-size:18px`)}> / </span><span style={s(`color:${inactive ? "#b4323a" : "inherit"}`)}>{inactive}</span></>} />
        <Stat label="Private CTF events" value={org.event_count} color="#5b21b6" />
      </div>

      <div style={s(`display:grid;grid-template-columns:repeat(auto-fit,minmax(340px,1fr));gap:16px;align-items:start`)}>
        <div style={s(`display:flex;flex-direction:column;gap:16px;min-width:0`)}>
          <Members org={org} />

          <div className="card" style={s(`padding:20px`)}>
            <div className="disp" style={s(cardTitle)}>Private CTF events</div>
            {!org.events || org.events.length === 0 ? (
              <p style={s(muted)}>None yet. Create an event on <Link href="/admin/ctf" style={s(`color:#5b21b6`)}>CTF Events</Link> and limit it to this organization: only its members can see and join it.</p>
            ) : org.events.map((e) => (
              <div key={e.id} style={s(`display:flex;gap:10px;align-items:center;padding:10px 0;border-bottom:1px solid rgba(124,58,237,.07);flex-wrap:wrap`)}>
                <div style={s(`flex:1;min-width:180px`)}>
                  <div style={s(`font-size:13px;font-weight:700;overflow-wrap:anywhere`)}>{e.title}</div>
                  <div style={s(muted)}>{whenTime(e.starts_at)} → {whenTime(e.ends_at)}</div>
                </div>
                <span className={`st ${PHASE_BADGE[e.phase]}`}>{e.phase}</span>
                <Link href="/admin/ctf" className="btn btn-g btn-s">Manage</Link>
              </div>
            ))}
          </div>
        </div>

        <div style={s(`display:flex;flex-direction:column;gap:16px;min-width:0`)}>
          <div className="card" style={s(`padding:20px`)}>
            <div className="disp" style={s(cardTitle)}>Details</div>
            <label style={s(`display:block;margin-bottom:12px`)}>
              <span className="eyebrow">Name</span>
              <input className="in" value={name} onChange={(e) => setName(e.target.value)} maxLength={200} style={s(`margin-top:6px`)} />
            </label>
            <div className="eyebrow" style={s(`margin-bottom:6px`)}>Type</div>
            <div className="set-seg" role="radiogroup" aria-label="Organization type">
              {(["college", "company"] as const).map((t) => (
                <button key={t} type="button" role="radio" aria-checked={type === t} className={type === t ? "on" : ""}
                  disabled={org.members > 0 && t !== org.type} onClick={() => setType(t)}>
                  {t === "college" ? "College" : "Company"}
                </button>
              ))}
            </div>
            <p style={s(muted + ";margin-top:8px;line-height:1.5")}>
              {org.members > 0 ? "The type can't change while members belong to it. " : ""}
              Renaming also updates the {org.type === "college" ? "college name on its members' accounts and in the signup college list" : "company name on its members' accounts"}.
            </p>
            <div style={s(`display:flex;gap:8px;justify-content:flex-end;margin-top:12px`)}>
              <button type="button" className="btn btn-g btn-s" disabled={busy || !dirty} onClick={() => { setName(org.name); setType(org.type); }}>Reset</button>
              <button type="button" className="btn btn-v btn-s" disabled={busy || !dirty || name.trim().length < 2} onClick={save}>{busy ? "Saving…" : "Save changes"}</button>
            </div>
          </div>

          <div className="card" style={s(`padding:20px`)}>
            <div className="disp" style={s(cardTitle)}>Access</div>
            <p style={s(`font-size:12.5px;color:#6a6480;line-height:1.55;margin-bottom:12px`)}>
              {org.status === "active"
                ? <>Deactivating sets its {plural(active, "active member")} inactive and signs them out everywhere. Members you suspended individually stay as they are, and reactivating restores exactly the ones it switched off.</>
                : <>Inactive. Reactivating gives back access to the members that were active when it was deactivated.</>}
            </p>
            {org.status === "active" ? (
              <button type="button" className="btn btn-g btn-s" style={s(`color:#b4323a`)} disabled={busy} onClick={() => setStatus("inactive")}>Deactivate organization</button>
            ) : (
              <button type="button" className="btn btn-v btn-s" disabled={busy} onClick={() => setStatus("active")}>Reactivate organization</button>
            )}
          </div>

          <div className="card" style={s(`padding:20px;border:1px solid rgba(229,72,77,.25)`)}>
            <div className="disp" style={s(cardTitle + ";color:#b4323a")}>Delete</div>
            {deleteBlock ? (
              <p style={s(`font-size:12.5px;color:#6a6480;line-height:1.55`)}>Can&apos;t be deleted: {deleteBlock}</p>
            ) : (
              <>
                <p style={s(`font-size:12.5px;color:#6a6480;line-height:1.55;margin-bottom:10px`)}>Removes the organization for good. Type its name to confirm.</p>
                <div style={s(`display:flex;gap:6px;flex-wrap:wrap`)}>
                  <input className="in" value={confirmDelete} onChange={(e) => setConfirmDelete(e.target.value)} placeholder={org.name} aria-label="Type the organization name to confirm deletion" style={s(`flex:1;min-width:180px;padding:8px 10px;font-size:12.5px`)} />
                  <button type="button" className="btn btn-g btn-s" style={s(`color:#b4323a`)} disabled={busy || confirmDelete.trim() !== org.name} onClick={remove}>Delete organization</button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      <style>{`.adm-org-row:hover, .adm-org-row:focus-visible { background: rgba(124,58,237,.05); outline: none; }`}</style>
      {toast && <div className="set-toast" role="status">{toast}</div>}
    </div>
  );
}
