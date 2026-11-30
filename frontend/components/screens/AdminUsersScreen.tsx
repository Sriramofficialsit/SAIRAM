"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { s } from "@/lib/style";
import { apiFetch } from "@/lib/auth";
import { AdminAuthError, adminApi, adminJson, adminLoginHref } from "@/lib/admin";
import { UserAvatar } from "@/components/UserAvatar";

// /admin/users: every account (learners, college students and faculty,
// professionals and recruiters, admins). Backend: adminUsersController
// (superior admins only). Members show their public nickname and picture;
// the username is their private login name.

type AdminUser = {
  id: string; table: "users" | "organisation" | "professionals" | "admins"; account_type: string;
  name: string | null; username: string | null; email: string; contact_number: string | null;
  role: string | null; user_type: string | null; admin_role?: string; current_status: string | null;
  is_email_verified: boolean; last_active_at: string | null; created_at: string | null;
  linkedin_profile: string | null; currently_doing?: string | null; college_name?: string | null;
  department?: string | null; year?: string | null; designation?: string | null; company_name?: string | null;
  nickname: string | null; avatar: string | null;
};
type Stats = { total: number; active: number; pending: number; disabled: number; users_count: number; organisation_count: number; professionals_count: number; admins_count: number };
type ListResponse = { users: AdminUser[]; pagination: { page: number; total: number; total_pages: number }; stats: Stats };

const TYPE_FILTERS: [string, string][] = [
  ["", "All accounts"], ["learner", "Learners"], ["student", "College students"], ["faculty", "College faculty"],
  ["professional", "Professionals & recruiters"], ["recruiter", "Recruiters only"], ["admins", "Admins"],
];
const SORTS: [string, string][] = [
  ["created_at:DESC", "Newest first"], ["created_at:ASC", "Oldest first"], ["last_active_at:DESC", "Recently active"], ["username:ASC", "Username A–Z"],
];
const TYPE_LABEL: Record<string, string> = {
  learner: "Learner", student: "College student", faculty: "College faculty", professional: "Professional",
  recruiter: "Recruiter", admin: "Admin", superior_admin: "Superior admin",
};
const STATUS_BADGE: Record<string, string> = { active: "st-ok", pending: "st-warn", disabled: "st-no", inactive: "st-no" };

const when = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "—");
const muted = `font-size:11.5px;color:#9a8fb5`;
const typeOf = (u: AdminUser) => TYPE_LABEL[u.admin_role || u.user_type || u.role || ""] || u.role || "—";
const isAdmin = (u: AdminUser) => u.table === "admins";

// A random password that passes the rules (letters and numbers, 14 characters)
const randomPassword = () => {
  const chars = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(14));
  let p = Array.from(bytes, (b) => chars[b % chars.length]).join("");
  if (!/\d/.test(p)) p = p.slice(0, 13) + "7";
  if (!/[a-z]/i.test(p)) p = "k" + p.slice(1);
  return p;
};

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div style={s(`display:flex;justify-content:space-between;gap:12px;padding:7px 0;border-bottom:1px solid rgba(124,58,237,.08);font-size:13px`)}>
      <span style={s(`color:#6a6480`)}>{label}</span>
      <span style={s(`font-weight:600;text-align:right;word-break:break-word`)}>{value || "—"}</span>
    </div>
  );
}

function Details({ user, onClose, onChanged, onToast }: {
  user: AdminUser; onClose: () => void; onChanged: (u: AdminUser | null) => void; onToast: (m: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [password, setPassword] = useState("");
  const [confirmDelete, setConfirmDelete] = useState("");
  const tableQ = `?table=${user.table}`;
  const deleteWord = user.username || user.email;

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError("");
    try { await fn(); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };
  const refresh = async () => {
    const r = await adminApi<{ user: AdminUser }>(`/users/${user.id}${tableQ}`);
    onChanged(r.user);
  };

  const setStatus = (status: string) => run(async () => {
    await adminApi(`/users/${user.id}${tableQ}`, adminJson("PUT", { current_status: status }));
    await refresh();
    onToast(status === "active" ? "Account enabled" : "Account disabled: they're signed out on their next request");
  });
  const setVerified = (v: boolean) => run(async () => {
    await adminApi(`/users/${user.id}${tableQ}`, adminJson("PUT", { is_email_verified: String(v) }));
    await refresh();
    onToast(v ? "Email marked as verified" : "Email marked as not verified");
  });
  const resetPassword = () => run(async () => {
    await adminApi(`/users/${user.id}/reset-password${tableQ}`, adminJson("POST", { new_password: password }));
    onToast("Password set. They're signed out everywhere; give them the new password privately.");
    setPassword("");
  });
  const removePicture = () => run(async () => {
    if (!window.confirm(`Remove ${user.nickname || user.username}'s profile picture?`)) return;
    await adminApi(`/users/${user.id}/avatar?accountType=${user.account_type}`, adminJson("DELETE"));
    await refresh();
    onToast("Picture removed");
  });
  const remove = () => run(async () => {
    await adminApi(`/users/${user.id}${tableQ}`, adminJson("DELETE"));
    onToast("Account deleted");
    onChanged(null);
  });

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="user-title" onClick={() => !busy && onClose()}
      style={s(`position:fixed;inset:0;z-index:60;background:rgba(21,15,35,.35);display:flex;justify-content:flex-end`)}>
      <div onClick={(e) => e.stopPropagation()} className="card"
        style={s(`width:100%;max-width:460px;height:100%;overflow-y:auto;border-radius:0;background:#fff;padding:22px`)}>
        <div style={s(`display:flex;gap:12px;align-items:center`)}>
          {isAdmin(user)
            ? <img src="/logo.png" alt="" style={s(`width:52px;height:52px;object-fit:contain`)} />
            : <UserAvatar avatar={user.avatar} name={user.nickname || user.username || "?"} fallback="mascot" size={52} radius={14} />}
          <div style={s(`flex:1;min-width:0`)}>
            <h2 id="user-title" className="disp" style={s(`font-size:18px;font-weight:700;margin:0;overflow-wrap:anywhere`)}>{user.nickname || user.name || user.username || user.email}</h2>
            <div style={s(muted)}>{typeOf(user)}{user.nickname ? ` · login @${user.username}` : ""}</div>
          </div>
          <button type="button" className="btn btn-g btn-s" onClick={onClose} aria-label="Close">✕</button>
        </div>

        <div style={s(`display:flex;gap:6px;flex-wrap:wrap;margin-top:12px`)}>
          {user.current_status && <span className={`st ${STATUS_BADGE[user.current_status] || "st-info"}`}>{user.current_status}</span>}
          <span className={`st ${user.is_email_verified ? "st-ok" : "st-warn"}`}>{user.is_email_verified ? "Email verified" : "Email not verified"}</span>
        </div>

        <div style={s(`margin-top:14px`)}>
          <Row label="Email" value={user.email} />
          <Row label="Login username (private)" value={user.username} />
          {!isAdmin(user) && <Row label="Nickname (public)" value={user.nickname} />}
          {user.name && user.name !== user.username && <Row label="Name" value={user.name} />}
          <Row label="Mobile" value={user.contact_number} />
          {user.currently_doing !== undefined && <Row label="Currently" value={user.currently_doing} />}
          {user.college_name !== undefined && <Row label="College" value={user.college_name} />}
          {user.department !== undefined && user.department && <Row label="Department" value={user.department} />}
          {user.year !== undefined && user.year && <Row label="Year" value={user.year} />}
          {user.company_name !== undefined && <Row label="Company" value={user.company_name} />}
          {user.designation && <Row label="Designation" value={user.designation} />}
          {user.linkedin_profile && <Row label="LinkedIn" value={<a href={user.linkedin_profile} target="_blank" rel="noopener noreferrer">{user.linkedin_profile.replace(/^https?:\/\/(www\.)?/, "")}</a>} />}
          <Row label="Joined" value={when(user.created_at)} />
          <Row label="Last active" value={when(user.last_active_at)} />
        </div>

        {error && <p className="set-error" role="alert" style={s(`margin-top:12px`)}>{error}</p>}

        {!isAdmin(user) && (
          <>
            <div className="eyebrow" style={s(`margin-top:18px`)}>Account</div>
            <div style={s(`display:flex;gap:8px;flex-wrap:wrap;margin-top:8px`)}>
              {user.current_status === "active"
                ? <button type="button" className="btn btn-no btn-s" disabled={busy} onClick={() => window.confirm(`Disable ${user.username}? They can't sign in until enabled again.`) && setStatus("disabled")}>Disable account</button>
                : <button type="button" className="btn btn-ok btn-s" disabled={busy} onClick={() => setStatus("active")}>Enable account</button>}
              <button type="button" className="btn btn-g btn-s" disabled={busy} onClick={() => setVerified(!user.is_email_verified)}>{user.is_email_verified ? "Mark email not verified" : "Mark email verified"}</button>
              {user.avatar && <button type="button" className="btn btn-g btn-s" disabled={busy} onClick={removePicture}>Remove picture</button>}
            </div>
          </>
        )}

        <div className="eyebrow" style={s(`margin-top:18px`)}>Set a new password</div>
        <p style={s(muted + ";margin:4px 0 8px")}>Signs them out everywhere. Give them the password privately and ask them to change it.</p>
        <div style={s(`display:flex;gap:8px`)}>
          <input className="in" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="10+ characters, letters and numbers" aria-label="New password" style={s(`flex:1`)} autoComplete="new-password" />
          <button type="button" className="btn btn-g btn-s" onClick={() => setPassword(randomPassword())}>Generate</button>
        </div>
        <button type="button" className="btn btn-v btn-s" style={s(`margin-top:8px`)} disabled={busy || password.length < 10} onClick={resetPassword}>Set password</button>

        <div className="eyebrow" style={s(`margin-top:22px;color:#b4323a`)}>Delete account</div>
        <p style={s(muted + ";margin:4px 0 8px")}>
          Permanent. Their learn progress, CTF progress, community posts, chat and achievements are deleted; certificates are revoked.
          Type <b>{deleteWord}</b> to confirm.
        </p>
        <div style={s(`display:flex;gap:8px`)}>
          <input className="in" value={confirmDelete} onChange={(e) => setConfirmDelete(e.target.value)} aria-label="Type to confirm deletion" style={s(`flex:1`)} />
          <button type="button" className="btn btn-no btn-s" disabled={busy || confirmDelete !== deleteWord} onClick={remove}>Delete</button>
        </div>
      </div>
    </div>
  );
}

export default function AdminUsersScreen() {
  const [data, setData] = useState<ListResponse | null>(null);
  const [type, setType] = useState("");
  const [status, setStatus] = useState("");
  const [sort, setSort] = useState("created_at:DESC");
  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<AdminUser | null>(null);
  const [needsLogin, setNeedsLogin] = useState(false);
  const [forbidden, setForbidden] = useState(false);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");

  const params = useCallback(() => {
    const [sort_by, sort_order] = sort.split(":");
    return new URLSearchParams({ page: String(page), limit: "20", search, user_type: type, status, sort_by, sort_order });
  }, [page, search, type, status, sort]);

  const load = useCallback(async () => {
    setError("");
    try {
      setData(await adminApi<ListResponse>(`/users?${params()}`));
    } catch (e) {
      if (e instanceof AdminAuthError) setNeedsLogin(true);
      else if (/superior|403|permission|access/i.test((e as Error).message)) setForbidden(true);
      else setError((e as Error).message);
    }
  }, [params]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { setPage(1); }, [type, status, sort, search]);

  // Deep link from other admin pages (e.g. an organization's member list):
  // /admin/users?open=<id>&table=<users|organisation|professionals>
  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    const id = p.get("open");
    if (!id) return;
    adminApi<{ user: AdminUser }>(`/users/${encodeURIComponent(id)}?${new URLSearchParams({ table: p.get("table") || "" })}`)
      .then((r) => setOpen(r.user))
      .catch((e) => { if (!(e instanceof AdminAuthError)) setError((e as Error).message); });
  }, []);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(""), 3500); return () => clearTimeout(t); }, [toast]);

  const exportCsv = async () => {
    try {
      const res = await apiFetch(`/api/admin/users/export?${new URLSearchParams({ search, user_type: type, status })}`);
      if (!res.ok) throw new Error(`Export failed (${res.status})`);
      const url = URL.createObjectURL(await res.blob());
      const a = Object.assign(document.createElement("a"), { href: url, download: `cyberthulir-users-${new Date().toISOString().slice(0, 10)}.csv` });
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  if (needsLogin) {
    return (
      <div className="card" style={s(`padding:24px`)}>
        <b>Admin sign-in required</b>
        <div><Link href={adminLoginHref("/admin/users")} className="btn btn-v btn-s" style={s(`margin-top:14px;display:inline-block`)}>Sign in as admin</Link></div>
      </div>
    );
  }
  if (forbidden) {
    return <div className="card" style={s(`padding:24px`)}><b>Only superior admins can manage users.</b><p style={s(muted + ";margin-top:6px")}>Ask a superior admin if you need an account changed.</p></div>;
  }

  const st = data?.stats;

  return (
    <div data-screen>
      <div style={s(`display:flex;align-items:flex-start;justify-content:space-between;gap:16px;flex-wrap:wrap;margin-bottom:16px`)}>
        <div>
          <h1 className="disp" style={s(`font-size:24px;font-weight:600`)}>Users</h1>
          <p style={s(`font-size:12.5px;color:#7a7489;margin-top:3px`)}>
            {st ? `${st.total} accounts · ${st.users_count} learners · ${st.organisation_count} college · ${st.professionals_count} professionals · ${st.admins_count} admins` : "Loading…"}
          </p>
        </div>
        <button type="button" className="btn btn-g btn-s" onClick={exportCsv}>Export CSV</button>
      </div>

      {st && (
        <div style={s(`display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px;margin-bottom:16px`)}>
          {([["Active", st.active, "#1f8a55", "active"], ["Pending", st.pending, "#a06b00", "pending"], ["Disabled", st.disabled, "#b4323a", "disabled"]] as const).map(([label, n, color, value]) => (
            <button key={label} type="button" className="card" onClick={() => setStatus(status === value ? "" : value)} aria-pressed={status === value}
              style={s(`padding:14px 16px;text-align:left;cursor:pointer;border:${status === value ? "2px solid #7c3aed" : "1px solid rgba(255,255,255,.82)"}`)}>
              <div className="eyebrow">{label}</div>
              <div className="disp" style={s(`font-size:24px;font-weight:700;color:${color};margin-top:4px`)}>{n}</div>
            </button>
          ))}
        </div>
      )}

      <form onSubmit={(e) => { e.preventDefault(); setSearch(q.trim()); }} style={s(`display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px`)}>
        <input className="in" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search username, email, mobile, college, company…" aria-label="Search users" style={s(`flex:1;min-width:220px`)} />
        <select className="in" value={type} onChange={(e) => setType(e.target.value)} aria-label="Account type" style={s(`width:auto`)}>
          {TYPE_FILTERS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <select className="in" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status" style={s(`width:auto`)}>
          <option value="">Any status</option><option value="active">Active</option><option value="pending">Pending</option><option value="disabled">Disabled</option>
        </select>
        <select className="in" value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort" style={s(`width:auto`)}>
          {SORTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <button type="submit" className="btn btn-v btn-s">Search</button>
      </form>

      {error && <div className="card" style={s(`padding:12px 16px;color:#b4323a;margin-bottom:12px`)}>{error}</div>}

      <div className="card" style={s(`padding:4px 0;overflow-x:auto`)}>
        <table style={s(`width:100%;border-collapse:collapse;font-size:13px;min-width:720px`)}>
          <thead>
            <tr style={s(`text-align:left;color:#9a8fb5;font-size:11px;text-transform:uppercase;letter-spacing:.4px`)}>
              <th style={s(`padding:10px 16px`)}>Account</th><th style={s(`padding:10px`)}>Type</th><th style={s(`padding:10px`)}>Email</th>
              <th style={s(`padding:10px`)}>Status</th><th style={s(`padding:10px`)}>Joined</th><th style={s(`padding:10px`)}>Last active</th>
            </tr>
          </thead>
          <tbody>
            {data === null ? (
              <tr><td colSpan={6} style={s(`padding:18px 16px;color:#9a8fb5`)}>Loading…</td></tr>
            ) : data.users.length === 0 ? (
              <tr><td colSpan={6} style={s(`padding:18px 16px;color:#9a8fb5`)}>No accounts match.</td></tr>
            ) : data.users.map((u) => (
              <tr key={`${u.table}-${u.id}`} onClick={() => setOpen(u)} tabIndex={0} onKeyDown={(e) => e.key === "Enter" && setOpen(u)}
                style={s(`border-top:1px solid rgba(124,58,237,.08);cursor:pointer`)} className="adm-user-row">
                <td style={s(`padding:10px 16px`)}>
                  <div style={s(`display:flex;gap:10px;align-items:center`)}>
                    {isAdmin(u)
                      ? <img src="/logo.png" alt="" style={s(`width:30px;height:30px;object-fit:contain`)} />
                      : <UserAvatar avatar={u.avatar} name={u.nickname || u.username || "?"} fallback="mascot" size={30} radius={9} />}
                    <div style={s(`min-width:0`)}>
                      <div style={s(`font-weight:700`)}>{u.nickname || u.name || u.username || "—"}</div>
                      <div style={s(muted)}>{u.username ? `@${u.username}` : u.email}</div>
                    </div>
                  </div>
                </td>
                <td style={s(`padding:10px`)}>{typeOf(u)}</td>
                <td style={s(`padding:10px;color:#6a6480`)}>{u.email}{!u.is_email_verified && <span className="st st-warn" style={s(`margin-left:6px;font-size:9.5px`)}>unverified</span>}</td>
                <td style={s(`padding:10px`)}><span className={`st ${STATUS_BADGE[u.current_status || ""] || "st-info"}`}>{u.current_status || "—"}</span></td>
                <td style={s(`padding:10px;color:#6a6480`)}>{when(u.created_at)}</td>
                <td style={s(`padding:10px;color:#6a6480`)}>{when(u.last_active_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {data && data.pagination.total_pages > 1 && (
        <div style={s(`display:flex;gap:8px;align-items:center;justify-content:center;margin-top:12px`)}>
          <button type="button" className="btn btn-g btn-s" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
          <span style={s(muted)}>Page {data.pagination.page} of {data.pagination.total_pages} · {data.pagination.total} accounts</span>
          <button type="button" className="btn btn-g btn-s" disabled={page >= data.pagination.total_pages} onClick={() => setPage(page + 1)}>Next</button>
        </div>
      )}

      {open && (
        <Details
          user={open}
          onClose={() => setOpen(null)}
          onChanged={(u) => { if (u) setOpen(u); else setOpen(null); load(); }}
          onToast={setToast}
        />
      )}

      <style>{`.adm-user-row:hover, .adm-user-row:focus-visible { background: rgba(124,58,237,.05); outline: none; }`}</style>
      {toast && <div className="set-toast" role="status">{toast}</div>}
    </div>
  );
}
