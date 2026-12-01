"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { s } from "@/lib/style";
import { AdminAuthError, adminApi, adminJson, adminLoginHref } from "@/lib/admin";
import { CATEGORY_LABEL } from "@/lib/arena";

// Admin: CTF Arena events (/admin/ctf). Build an event from Cyber Range
// challenges, publish it to the CTF Arena, follow its results. Uses
// /api/admin/ctf; the rules for what may change when are the backend's
// (backend/ctf/notes.md sections 8 and 14) and are mirrored here only to
// disable fields; the server has the final say.

type AdminChallenge = {
  slug: string; title: string; summary: string; category: string; difficulty: string; type: string;
  points: number; flagKind: "static" | "dynamic"; visibility: "range" | "event"; sharesRangeFlag: boolean; missing?: boolean;
};
type Phase = "upcoming" | "live" | "ended";
type AdminEvent = {
  id: string; title: string; description: string; startsAt: string; endsAt: string; status: "draft" | "published";
  phase: Phase; organizationId: string | null; minScore: number; chatLockdown?: boolean; totalPoints: number; challenges: AdminChallenge[];
  participants: number; warnings: string[];
};
type Org = { id: string; name: string; type: string };
type ResultRow = { rank: number; /** public nickname */ name: string; /** login username (admins only) */ username: string | null; score: number; solves: number; lastSolveAt: string | null; reachedMinScore: boolean };
type Results = { event: { id: string; title: string; phase: Phase; minScore: number; participants: number }; entries: ResultRow[] };

const ALL_FIELDS = ["title", "description", "startsAt", "endsAt", "organizationId", "minScore", "challenges", "chatLockdown"] as const;
type Field = (typeof ALL_FIELDS)[number];

// Same rules as the backend's editableFields()
function editable(event: AdminEvent | null): Field[] {
  if (!event || event.status === "draft" || event.phase === "upcoming") return [...ALL_FIELDS];
  // Squads lockdown can be switched any time (backend editableFields)
  return event.phase === "live" ? ["title", "description", "endsAt", "chatLockdown"] : ["title", "description", "chatLockdown"];
}

function statusBadge(e: AdminEvent) {
  if (e.status === "draft") return { label: "Draft", cls: "st-warn" };
  if (e.phase === "upcoming") return { label: "Upcoming", cls: "st-info" };
  if (e.phase === "live") return { label: "Live", cls: "st-ok" };
  return { label: "Ended", cls: "st-v" };
}

const fmt = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

// <input type="datetime-local"> works in local time without a zone
const toLocalInput = (iso: string) => {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
const fromLocalInput = (value: string) => (value ? new Date(value).toISOString() : "");

const th = s(`padding:0 14px`);
const td = s(`padding:10px 14px;font-size:12.5px;vertical-align:middle`);
const headRow = s(`height:36px;font-size:10px;font-weight:700;letter-spacing:.4px;text-transform:uppercase;color:#9a8fb5;background:rgba(124,58,237,.05)`);
const label = s(`font-size:12px;font-weight:600;color:#4a3d6b;display:flex;flex-direction:column;gap:6px`);

// ---------- editor ----------

type Draft = { title: string; description: string; startsAt: string; endsAt: string; organizationId: string; minScore: string; challenges: string[]; chatLockdown: boolean };

function draftFrom(event: AdminEvent | null): Draft {
  if (!event) {
    const start = new Date(Date.now() + 24 * 3600e3);
    start.setMinutes(0, 0, 0);
    const end = new Date(start.getTime() + 3 * 3600e3);
    return { title: "", description: "", startsAt: toLocalInput(start.toISOString()), endsAt: toLocalInput(end.toISOString()), organizationId: "", minScore: "0", challenges: [], chatLockdown: true };
  }
  return {
    title: event.title, description: event.description, startsAt: toLocalInput(event.startsAt), endsAt: toLocalInput(event.endsAt),
    organizationId: event.organizationId || "", minScore: String(event.minScore), challenges: event.challenges.map((c) => c.slug),
    chatLockdown: Boolean(event.chatLockdown),
  };
}

function EventEditor({
  event, library, orgs, onSaved, onCancel,
}: { event: AdminEvent | null; library: AdminChallenge[]; orgs: Org[]; onSaved: (e: AdminEvent) => void; onCancel: () => void }) {
  const [d, setD] = useState<Draft>(() => draftFrom(event));
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [category, setCategory] = useState("all");
  const can = editable(event);
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setD((prev) => ({ ...prev, [key]: value }));

  const bySlug = useMemo(() => new Map(library.map((c) => [c.slug, c])), [library]);
  const total = d.challenges.reduce((sum, slug) => sum + (bySlug.get(slug)?.points || 0), 0);
  const sharedFlag = d.challenges.map((slug) => bySlug.get(slug)).filter((c) => c?.sharesRangeFlag);
  const categories = [...new Set(library.map((c) => c.category))].sort();
  const shown = library.filter((c) => category === "all" || c.category === category);

  const toggle = (slug: string) =>
    set("challenges", d.challenges.includes(slug) ? d.challenges.filter((x) => x !== slug) : [...d.challenges, slug]);
  const move = (slug: string, by: number) => {
    const list = [...d.challenges];
    const i = list.indexOf(slug);
    const j = i + by;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    set("challenges", list);
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrors([]);
    // Every field is text for the API; send only what may change now
    const values: Record<Field, string> = {
      title: d.title, description: d.description, startsAt: fromLocalInput(d.startsAt), endsAt: fromLocalInput(d.endsAt),
      organizationId: d.organizationId, minScore: d.minScore, challenges: d.challenges.join(","), chatLockdown: String(d.chatLockdown),
    };
    const body = Object.fromEntries(can.map((key) => [key, values[key]]));
    try {
      const r = event
        ? await adminApi<{ event: AdminEvent }>(`/ctf/events/${event.id}`, adminJson("PATCH", body))
        : await adminApi<{ event: AdminEvent }>("/ctf/events", adminJson("POST", body));
      onSaved(r.event);
    } catch (err: any) {
      setErrors(err.errors?.length ? err.errors : [err.message]);
    } finally {
      setBusy(false);
    }
  };

  const off = (field: Field) => !can.includes(field);

  return (
    <form onSubmit={save} className="glass" style={s(`border-radius:15px;padding:20px;margin-bottom:18px;display:flex;flex-direction:column;gap:14px`)}>
      <div style={s(`display:flex;justify-content:space-between;align-items:center;gap:12px`)}>
        <h2 className="disp" style={s(`font-size:17px;font-weight:600`)}>{event ? `Edit: ${event.title}` : "New event"}</h2>
        {event && can.length < ALL_FIELDS.length && (
          <span className="st st-warn">{event.phase === "live" ? "Live: only title, description, end time and Squads lockdown can change" : "Ended: only title, description and Squads lockdown can change"}</span>
        )}
      </div>

      <div style={s(`display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:12px`)}>
        <label style={label}>Title
          <input className="in" value={d.title} onChange={(e) => set("title", e.target.value)} maxLength={120} required disabled={off("title")} placeholder="CyberThulir Winter CTF 2026" />
        </label>
        <label style={label}>Audience
          <select className="in" value={d.organizationId} onChange={(e) => set("organizationId", e.target.value)} disabled={off("organizationId")}>
            <option value="">Everyone</option>
            {orgs.map((o) => <option key={o.id} value={o.id}>{o.name} only</option>)}
          </select>
        </label>
        <label style={label}>Starts
          <input className="in" type="datetime-local" value={d.startsAt} onChange={(e) => set("startsAt", e.target.value)} required disabled={off("startsAt")} />
        </label>
        <label style={label}>Ends
          <input className="in" type="datetime-local" value={d.endsAt} onChange={(e) => set("endsAt", e.target.value)} required disabled={off("endsAt")} />
        </label>
        <label style={label}>Certificate at score (max 1000{total > 0 ? ` · challenges total ${total} pts` : ""})
          <input className="in" type="number" min={0} max={1000} step={1} value={d.minScore} onChange={(e) => set("minScore", e.target.value)} required disabled={off("minScore")} />
        </label>
      </div>
      <label style={s(`display:flex;gap:10px;align-items:flex-start;font-size:13px;line-height:1.5;cursor:pointer`)}>
        <input type="checkbox" checked={d.chatLockdown} onChange={(e) => set("chatLockdown", e.target.checked)} disabled={off("chatLockdown")} style={s(`margin-top:3px;accent-color:#7c3aed`)} />
        <span><b>Lock Squads during the event.</b> While it&apos;s live, registered players can read Squads but not post, so answers can&apos;t be passed around there. Everyone else is unaffected.</span>
      </label>
      <label style={label}>Description
        <textarea className="in" rows={3} value={d.description} onChange={(e) => set("description", e.target.value)} maxLength={5000} disabled={off("description")} placeholder="What the event is about, rules, prizes…" />
      </label>

      <div>
        <div style={s(`display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:8px`)}>
          <div style={s(`font-size:12px;font-weight:600;color:#4a3d6b`)}>
            Challenges · {d.challenges.length} selected · {total} pts
          </div>
          <div style={s(`display:flex;gap:6px;flex-wrap:wrap`)}>
            {["all", ...categories].map((c) => (
              <button key={c} type="button" className={`btn ${category === c ? "btn-v" : "btn-g"} btn-s`} onClick={() => setCategory(c)}>
                {c === "all" ? "All" : CATEGORY_LABEL[c] || c}
              </button>
            ))}
          </div>
        </div>
        <div style={s(`display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:8px`)}>
          {shown.map((c) => {
            const on = d.challenges.includes(c.slug);
            return (
              <label key={c.slug} className="card" style={s(`padding:10px 12px;display:flex;gap:10px;align-items:flex-start;cursor:${off("challenges") ? "not-allowed" : "pointer"};border:1px solid ${on ? "#7c3aed" : "transparent"};opacity:${off("challenges") && !on ? ".5" : "1"}`)}>
                <input type="checkbox" checked={on} onChange={() => toggle(c.slug)} disabled={off("challenges")} style={s(`margin-top:3px`)} />
                <span style={s(`flex:1;min-width:0`)}>
                  <b style={s(`font-size:12.5px;font-weight:600`)}>{c.title}</b>
                  <span style={s(`display:flex;gap:5px;flex-wrap:wrap;margin-top:5px`)}>
                    <span className="st st-v">{CATEGORY_LABEL[c.category] || c.category}</span>
                    <span className="st st-info">{c.points} pts</span>
                    {c.visibility === "event" && <span className="st st-ok">event-only</span>}
                    {c.sharesRangeFlag && <span className="st st-warn" title="One flag for everyone, and it's in the Cyber Range: whoever solved it there knows the flag">shared flag</span>}
                  </span>
                </span>
              </label>
            );
          })}
        </div>
      </div>

      {d.challenges.length > 0 && (
        <div>
          <div style={s(`font-size:12px;font-weight:600;color:#4a3d6b;margin-bottom:6px`)}>Order players see</div>
          <ol style={s(`display:flex;flex-direction:column;gap:4px;padding-left:18px;font-size:12.5px`)}>
            {d.challenges.map((slug, i) => (
              <li key={slug}>
                <span style={s(`display:inline-flex;align-items:center;gap:8px`)}>
                  {bySlug.get(slug)?.title || slug}
                  {!off("challenges") && (
                    <>
                      <button type="button" className="btn btn-g btn-s" style={s(`padding:2px 7px`)} disabled={i === 0} onClick={() => move(slug, -1)} aria-label="Move up">↑</button>
                      <button type="button" className="btn btn-g btn-s" style={s(`padding:2px 7px`)} disabled={i === d.challenges.length - 1} onClick={() => move(slug, 1)} aria-label="Move down">↓</button>
                    </>
                  )}
                </span>
              </li>
            ))}
          </ol>
        </div>
      )}

      {sharedFlag.length > 0 && (
        <div className="st st-warn" style={s(`text-transform:none;letter-spacing:0;font-size:12px;font-weight:500;padding:10px 12px;line-height:1.5`)}>
          {sharedFlag.map((c) => c!.title).join(", ")} {sharedFlag.length === 1 ? "has" : "have"} one flag for everyone and {sharedFlag.length === 1 ? "is" : "are"} in the Cyber Range:
          whoever solved {sharedFlag.length === 1 ? "it" : "them"} there knows the flag. Prefer per-learner-flag or event-only challenges.
        </div>
      )}
      {errors.length > 0 && (
        <div role="alert" className="st st-no" style={s(`text-transform:none;letter-spacing:0;font-size:12px;font-weight:500;padding:10px 12px;line-height:1.5`)}>
          {errors.map((m) => <div key={m}>{m}</div>)}
        </div>
      )}

      <div style={s(`display:flex;gap:8px;justify-content:flex-end`)}>
        <button type="button" className="btn btn-g btn-s" onClick={onCancel}>Cancel</button>
        <button type="submit" className="btn btn-v btn-s" disabled={busy}>{busy ? "Saving…" : event ? "Save changes" : "Create draft"}</button>
      </div>
    </form>
  );
}

// ---------- results ----------

function ResultsPanel({ eventId, onClose }: { eventId: string; onClose: () => void }) {
  const [results, setResults] = useState<Results | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    adminApi<Results>(`/ctf/events/${eventId}/results`).then(setResults).catch((e) => setError(e.message));
  }, [eventId]);

  const reached = results ? results.entries.filter((e) => e.reachedMinScore).length : 0;

  return (
    <div className="glass" style={s(`border-radius:15px;padding:20px;margin-bottom:18px`)}>
      <div style={s(`display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:12px`)}>
        <div>
          <h2 className="disp" style={s(`font-size:17px;font-weight:600`)}>Results{results ? `: ${results.event.title}` : ""}</h2>
          {results && (
            <p style={s(`font-size:12px;color:#7a7489;margin-top:3px`)}>
              {results.event.participants} registered · {results.entries.length} scored · {reached} reached the certificate score ({results.event.minScore})
            </p>
          )}
        </div>
        <button type="button" className="btn btn-g btn-s" onClick={onClose}>Close</button>
      </div>
      {error && <p style={s(`color:#b4323a;font-size:12.5px`)}>{error}</p>}
      {results && results.entries.length === 0 && <p style={s(`font-size:12.5px;color:#7a7489`)}>No solves yet.</p>}
      {results && results.entries.length > 0 && (
        <div style={s(`overflow-x:auto`)}>
          <table style={s(`width:100%;min-width:560px;border-collapse:collapse`)}>
            <thead><tr style={headRow}><td style={th}>#</td><td style={th}>Player</td><td style={th}>Score</td><td style={th}>Solves</td><td style={th}>Last solve</td><td style={th}>Certificate</td></tr></thead>
            <tbody>
              {results.entries.map((e) => (
                <tr key={e.rank} style={s(`border-top:1px solid rgba(124,58,237,.08)`)}>
                  <td style={td}><b>{e.rank}</b></td>
                  <td style={td}>{e.name}{e.username && e.username !== e.name ? <span style={{ color: "#9a8fb5" }}> · @{e.username}</span> : null}</td>
                  <td style={td}><b style={s(`color:#5b21b6`)}>{e.score}</b></td>
                  <td style={td}>{e.solves}</td>
                  <td style={td}>{e.lastSolveAt ? fmt(e.lastSolveAt) : "—"}</td>
                  <td style={td}>{e.reachedMinScore ? <span className="st st-ok">reached</span> : <span className="st st-warn">below</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ---------- page ----------

export default function AdminCtfScreen() {
  const [tab, setTab] = useState<"events" | "library">("events");
  const [events, setEvents] = useState<AdminEvent[] | null>(null);
  const [library, setLibrary] = useState<AdminChallenge[]>([]);
  const [orgs, setOrgs] = useState<Org[]>([]);
  const [needsLogin, setNeedsLogin] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [editing, setEditing] = useState<AdminEvent | "new" | null>(null);
  const [resultsFor, setResultsFor] = useState<string | null>(null);
  const [busyId, setBusyId] = useState("");

  const fail = (e: unknown) => {
    if (e instanceof AdminAuthError) setNeedsLogin(true);
    else setError(e instanceof Error ? e.message : "Something went wrong");
  };

  const load = useCallback(async () => {
    try {
      const [ev, ch, or] = await Promise.all([
        adminApi<{ events: AdminEvent[] }>("/ctf/events"),
        adminApi<{ challenges: AdminChallenge[] }>("/ctf/challenges"),
        adminApi<{ organizations: Org[] }>("/ctf/organizations"),
      ]);
      setEvents(ev.events);
      setLibrary(ch.challenges);
      setOrgs(or.organizations);
    } catch (e) {
      fail(e);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const act = async (event: AdminEvent, action: "publish" | "unpublish" | "delete") => {
    if (action === "delete" && !window.confirm(`Delete "${event.title}"? This can't be undone.`)) return;
    setBusyId(event.id);
    setError("");
    setNotice("");
    try {
      if (action === "delete") {
        await adminApi(`/ctf/events/${event.id}`, adminJson("DELETE"));
        setNotice(`Deleted "${event.title}".`);
      } else {
        await adminApi(`/ctf/events/${event.id}/${action}`, adminJson("POST"));
        setNotice(action === "publish" ? `Published "${event.title}": it's now listed in the CTF Arena.` : `"${event.title}" is a draft again.`);
      }
      await load();
    } catch (e) {
      fail(e);
    } finally {
      setBusyId("");
    }
  };

  const saved = async (event: AdminEvent) => {
    setEditing(null);
    setNotice(event.warnings.length ? `Saved "${event.title}" with ${event.warnings.length} warning(s).` : `Saved "${event.title}".`);
    await load();
  };

  if (needsLogin) {
    return (
      <div data-screen>
        <div className="glass" style={s(`border-radius:15px;padding:28px;max-width:460px`)}>
          <h1 className="disp" style={s(`font-size:20px;font-weight:600`)}>Admin sign-in required</h1>
          <p style={s(`font-size:13px;color:#6a6480;margin-top:8px;line-height:1.55`)}>Managing CTF events needs an admin session.</p>
          <Link href={adminLoginHref("/admin/ctf")} className="btn btn-v btn-s" style={s(`margin-top:14px;display:inline-block`)}>Sign in as admin</Link>
        </div>
      </div>
    );
  }

  return (
    <div data-screen>
      <div style={s(`display:flex;align-items:flex-start;justify-content:space-between;gap:20px;margin-bottom:16px`)}>
        <div>
          <h1 className="disp" style={s(`font-size:24px;font-weight:600`)}>CTF Arena events</h1>
          <p style={s(`font-size:12.5px;color:#7a7489;margin-top:3px`)}>
            Build a time-limited event from Cyber Range challenges, publish it to the CTF Arena, follow the results
          </p>
        </div>
        {tab === "events" && !editing && (
          <button className="btn btn-v btn-s" onClick={() => { setResultsFor(null); setEditing("new"); }}>
            <svg className="ic" viewBox="0 0 24 24" style={s(`width:13px;height:13px`)}><use href="#a-plus" /></svg>New event
          </button>
        )}
      </div>

      <div style={s(`display:flex;gap:8px;margin-bottom:14px`)} role="tablist">
        <button role="tab" aria-selected={tab === "events"} className={`btn ${tab === "events" ? "btn-v" : "btn-g"} btn-s`} onClick={() => setTab("events")}>Events{events ? ` (${events.length})` : ""}</button>
        <button role="tab" aria-selected={tab === "library"} className={`btn ${tab === "library" ? "btn-v" : "btn-g"} btn-s`} onClick={() => setTab("library")}>Challenge library ({library.length})</button>
      </div>

      {error && <div role="alert" className="st st-no" style={s(`display:block;text-transform:none;letter-spacing:0;font-size:12.5px;font-weight:500;padding:10px 12px;margin-bottom:12px`)}>{error}</div>}
      {notice && <div role="status" className="st st-ok" style={s(`display:block;text-transform:none;letter-spacing:0;font-size:12.5px;font-weight:500;padding:10px 12px;margin-bottom:12px`)}>{notice}</div>}

      {tab === "events" && (
        <>
          {editing && (
            <EventEditor
              key={editing === "new" ? "new" : editing.id}
              event={editing === "new" ? null : editing}
              library={library}
              orgs={orgs}
              onSaved={saved}
              onCancel={() => setEditing(null)}
            />
          )}
          {resultsFor && <ResultsPanel key={resultsFor} eventId={resultsFor} onClose={() => setResultsFor(null)} />}

          <div className="glass" style={s(`border-radius:15px;overflow:hidden`)}>
            <div style={s(`overflow-x:auto`)}>
              <table style={s(`width:100%;min-width:900px;border-collapse:collapse`)}>
                <thead>
                  <tr style={headRow}>
                    <td style={th}>Event</td><td style={th}>Status</td><td style={th}>Audience</td><td style={th}>Challenges</td>
                    <td style={th}>Players</td><td style={th}>Certificate</td><td style={th}><div style={s(`text-align:right`)}>Actions</div></td>
                  </tr>
                </thead>
                <tbody>
                  {events === null && <tr><td style={td} colSpan={7}>Loading…</td></tr>}
                  {events && events.length === 0 && (
                    <tr><td style={td} colSpan={7}>No events yet. Create one with <b>New event</b>.</td></tr>
                  )}
                  {events?.map((e) => {
                    const badge = statusBadge(e);
                    const started = e.status === "published" && e.phase !== "upcoming";
                    const org = orgs.find((o) => o.id === e.organizationId);
                    return (
                      <tr key={e.id} style={s(`border-top:1px solid rgba(124,58,237,.08)`)}>
                        <td style={td}>
                          <b style={s(`font-weight:600`)}>{e.title}</b>
                          <div style={s(`font-size:11px;color:#9a8fb5;margin-top:2px`)}>{fmt(e.startsAt)} → {fmt(e.endsAt)}</div>
                          {e.warnings.length > 0 && <div style={s(`font-size:11px;color:#a06a09;margin-top:2px`)} title={e.warnings.join("\n")}>⚠ {e.warnings.length} warning{e.warnings.length === 1 ? "" : "s"}</div>}
                        </td>
                        <td style={td}><span className={`st ${badge.cls}`}>{badge.label}</span></td>
                        <td style={td}>{e.organizationId ? org?.name || "One organization" : "Everyone"}</td>
                        <td style={td}>{e.challenges.length} · {e.totalPoints} pts</td>
                        <td style={td}>{e.participants}</td>
                        <td style={td}>
                          {e.minScore} pts
                          <div><Link href={`/admin/ctf/certificate?id=${encodeURIComponent(e.id)}`} style={s(`font-size:11px;font-weight:600;color:#5b21b6`)}>Certificate design</Link></div>
                        </td>
                        <td style={td}>
                          <div style={s(`display:flex;gap:6px;justify-content:flex-end;flex-wrap:wrap`)}>
                            <button className="btn btn-g btn-s" onClick={() => { setResultsFor(null); setEditing(e); }}>Edit</button>
                            {e.status === "draft" && <button className="btn btn-v btn-s" disabled={busyId === e.id} onClick={() => act(e, "publish")}>Publish</button>}
                            {e.status === "published" && e.phase === "upcoming" && <button className="btn btn-g btn-s" disabled={busyId === e.id} onClick={() => act(e, "unpublish")}>Unpublish</button>}
                            {e.status === "published" && e.phase !== "upcoming" && <button className="btn btn-g btn-s" onClick={() => { setEditing(null); setResultsFor(e.id); }}>Results</button>}
                            {!started && <button className="btn btn-g btn-s" style={s(`color:#b4323a`)} disabled={busyId === e.id} onClick={() => act(e, "delete")}>Delete</button>}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {tab === "library" && (
        <div className="glass" style={s(`border-radius:15px;overflow:hidden`)}>
          <div style={s(`overflow-x:auto`)}>
            <table style={s(`width:100%;min-width:800px;border-collapse:collapse`)}>
              <thead>
                <tr style={headRow}>
                  <td style={th}>Challenge</td><td style={th}>Category</td><td style={th}>Points</td><td style={th}>Difficulty</td>
                  <td style={th}>Type</td><td style={th}>Flag</td><td style={th}>Visibility</td>
                </tr>
              </thead>
              <tbody>
                {library.map((c) => (
                  <tr key={c.slug} style={s(`border-top:1px solid rgba(124,58,237,.08)`)}>
                    <td style={td}><b style={s(`font-weight:600`)}>{c.title}</b><div className="mono" style={s(`font-size:10px;color:#9a8fb5`)}>{c.slug}</div></td>
                    <td style={td}><span className="st st-v">{CATEGORY_LABEL[c.category] || c.category}</span></td>
                    <td style={td}><b style={s(`color:#5b21b6`)}>{c.points} pts</b></td>
                    <td style={td}>{c.difficulty}</td>
                    <td style={td}>{c.type}</td>
                    <td style={td}>{c.flagKind === "dynamic" ? <span className="st st-ok">per learner</span> : <span className="st st-warn">shared</span>}</td>
                    <td style={td}>{c.visibility === "event" ? <span className="st st-info">event-only</span> : "Cyber Range"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p style={s(`font-size:11.5px;color:#9a8fb5;padding:12px 14px`)}>
            Challenges are folders in backend/ctf/challenges/ (see backend/ctf/notes.md); add or change them in code, then pick them here.
          </p>
        </div>
      )}
    </div>
  );
}
