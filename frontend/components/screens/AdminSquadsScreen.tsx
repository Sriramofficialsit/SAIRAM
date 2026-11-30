"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { s } from "@/lib/style";
import { AdminAuthError, adminApi, adminJson, adminLoginHref } from "@/lib/admin";
import { UserAvatar } from "@/components/UserAvatar";

// /admin/squads: Squads safety (backend chatModerationService + ctfIntegrityService).
// Admins see reported messages with their evidence, never whole chats.

type Who = { key: string; nickname: string; username: string | null; avatar?: string | null };
type ReportItem = {
  messageId: string;
  where: string;
  author: Who;
  authorRecord: { reportedMessages: number; mutedUntil: string | null; suspended: boolean };
  reports: { id: string; reporter: Who; reasonLabel: string; details: string; createdAt: string; resolution: { action: string; sanction: string; note: string } | null }[];
  snapshot: { body: string; sharedPost: { title: string } | null; createdAt: string; editedAt: string | null; deleted: boolean };
  context: { id: string; author: Who; body: string; deleted: boolean; createdAt: string; reported: boolean }[];
  history: { action: "edit" | "delete"; body: string; by: Who; at: string }[];
  now: { deleted: boolean; body: string } | null;
};
type FlagAlert = {
  id: string; challenge: { slug: string; title: string }; event: { title: string } | null;
  submitter: Who; owner: Who; count: number; firstAt: string; lastAt: string; status: string; note: string;
};
type Sanctioned = { member: Who; suspended: boolean; mutedUntil: string | null; updatedAt: string | null };
type LogEntry = { at: string; action: string; target: Who | null; sanction: string | null; note: string };

const SANCTION_LABEL: Record<string, string> = {
  none: "No action against the author",
  warn: "Warn the author",
  "mute-1h": "Mute 1 hour",
  "mute-24h": "Mute 24 hours",
  "mute-7d": "Mute 7 days",
  suspend: "Suspend posting (until lifted)",
};

const when = (iso: string) => new Date(iso).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const who = (w: Who) => (w.username && w.username !== w.nickname ? `${w.nickname} (@${w.username})` : w.nickname);

const box = `padding:16px 18px`;
const muted = `font-size:11.5px;color:#9a8fb5`;
const quote = `font-size:13px;line-height:1.5;background:rgba(124,58,237,.06);border-left:3px solid #7c3aed;border-radius:6px;padding:8px 10px;white-space:pre-wrap;word-break:break-word`;

function ReportCard({ item, onDone, onError }: { item: ReportItem; onDone: (msg: string) => void; onError: (msg: string) => void }) {
  const [sanction, setSanction] = useState("none");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const open = item.reports.some((r) => !r.resolution);

  const resolve = async (action: "dismiss" | "delete") => {
    setBusy(true);
    try {
      await adminApi(`/squads/messages/${item.messageId}/resolve`, adminJson("POST", { action, sanction: action === "dismiss" ? "none" : sanction, note }));
      onDone(action === "dismiss" ? "Report dismissed" : "Message removed" + (sanction !== "none" ? ` · ${SANCTION_LABEL[sanction].toLowerCase()}` : ""));
    } catch (e) {
      onError((e as Error).message);
      setBusy(false);
    }
  };

  const original = item.history.find((h) => h.action === "edit")?.body;

  const removePicture = async () => {
    if (!window.confirm(`Remove ${item.author.nickname}'s profile picture? They can upload a new one.`)) return;
    const i = item.author.key.indexOf(":");
    try {
      await adminApi(`/users/${item.author.key.slice(i + 1)}/avatar?accountType=${item.author.key.slice(0, i)}`, adminJson("DELETE"));
      onDone("Picture removed");
    } catch (e) {
      onError((e as Error).message);
    }
  };

  return (
    <div className="card" style={s(box)}>
      <div style={s(`display:flex;gap:10px;align-items:flex-start;flex-wrap:wrap`)}>
        <div style={s(`flex:1;min-width:220px`)}>
          <div style={s(`display:flex;gap:6px;flex-wrap:wrap;align-items:center`)}>
            <span className="st st-no">{item.reports.length} report{item.reports.length === 1 ? "" : "s"}</span>
            <span className="st st-info">{item.where}</span>
            {item.snapshot.deleted && <span className="st st-warn">Deleted by author</span>}
            {item.now?.deleted && !item.snapshot.deleted && <span className="st st-warn">Removed</span>}
          </div>
          <div style={s(`display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:8px`)}>
            <UserAvatar avatar={item.author.avatar} name={item.author.nickname} size={28} radius={8} />
            <span style={s(`font-size:13px;font-weight:600`)}>Author: {who(item.author)}</span>
            {item.author.avatar && <button type="button" className="btn btn-g btn-s" style={s(`padding:5px 9px;font-size:10.5px`)} onClick={removePicture}>Remove picture</button>}
          </div>
          <div style={s(muted)}>
            {item.authorRecord.reportedMessages} reported message{item.authorRecord.reportedMessages === 1 ? "" : "s"} in total
            {item.authorRecord.suspended ? " · posting suspended" : item.authorRecord.mutedUntil ? ` · muted until ${when(item.authorRecord.mutedUntil)}` : ""}
          </div>
        </div>
      </div>

      <div className="eyebrow" style={s(`margin-top:14px`)}>Reported message · {when(item.snapshot.createdAt)}</div>
      <div style={s(quote + ";margin-top:6px")}>{item.snapshot.body || (item.snapshot.sharedPost ? `[shared post: ${item.snapshot.sharedPost.title}]` : "(empty)")}</div>
      {original && original !== item.snapshot.body && (
        <>
          <div className="eyebrow" style={s(`margin-top:10px`)}>Before it was edited</div>
          <div style={s(quote + ";margin-top:6px;border-left-color:#e5484d")}>{original}</div>
        </>
      )}
      {item.history.length > 0 && (
        <div style={s(muted + ";margin-top:6px")}>
          History: {item.history.map((h) => `${h.action === "edit" ? "edited" : "deleted"} by ${who(h.by)} ${when(h.at)}`).join(" · ")}
        </div>
      )}

      <details style={s(`margin-top:12px`)}>
        <summary style={s(`cursor:pointer;font-size:12.5px;font-weight:600;color:#5b21b6`)}>Conversation around it ({item.context.length} messages, as when reported)</summary>
        <div style={s(`display:flex;flex-direction:column;gap:6px;margin-top:8px;max-height:320px;overflow:auto`)}>
          {item.context.map((c) => (
            <div key={c.id} style={s(`font-size:12.5px;padding:6px 8px;border-radius:8px;${c.reported ? "background:rgba(229,72,77,.1);border:1px solid rgba(229,72,77,.3)" : "background:rgba(124,58,237,.04)"}`)}>
              <b>{who(c.author)}</b> <span style={s(muted)}>{when(c.createdAt)}</span>
              <div style={s(`white-space:pre-wrap;word-break:break-word`)}>{c.reported ? item.snapshot.body : c.deleted ? <i style={s(`color:#9a8fb5`)}>deleted</i> : c.body}</div>
            </div>
          ))}
        </div>
      </details>

      <div className="eyebrow" style={s(`margin-top:12px`)}>Reports</div>
      <ul style={s(`list-style:none;padding:0;margin:6px 0 0;display:flex;flex-direction:column;gap:6px`)}>
        {item.reports.map((r) => (
          <li key={r.id} style={s(`font-size:12.5px`)}>
            <b>{r.reasonLabel}</b> · by {who(r.reporter)} · <span style={s(muted)}>{when(r.createdAt)}</span>
            {r.details && <div style={s(`color:#6a6480;margin-top:2px`)}>&ldquo;{r.details}&rdquo;</div>}
            {r.resolution && <div style={s(muted)}>Resolved: {r.resolution.action}{r.resolution.sanction !== "none" ? ` + ${SANCTION_LABEL[r.resolution.sanction] || r.resolution.sanction}` : ""}{r.resolution.note ? ` · ${r.resolution.note}` : ""}</div>}
          </li>
        ))}
      </ul>

      {open && (
        <div style={s(`display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:14px;padding-top:12px;border-top:1px solid rgba(124,58,237,.12)`)}>
          <select className="in" value={sanction} onChange={(e) => setSanction(e.target.value)} aria-label="Action against the author" style={s(`width:auto;min-width:220px`)}>
            {Object.entries(SANCTION_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <input className="in" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} placeholder="Reason shown to the author (optional)" aria-label="Reason" style={s(`flex:1;min-width:200px`)} />
          <button type="button" className="btn btn-no btn-s" disabled={busy} onClick={() => resolve("delete")}>{item.now?.deleted ? "Resolve" : "Remove message"}{sanction !== "none" ? " + apply" : ""}</button>
          <button type="button" className="btn btn-g btn-s" disabled={busy || sanction !== "none"} title={sanction !== "none" ? "Choose 'No action' to dismiss" : ""} onClick={() => resolve("dismiss")}>Dismiss report</button>
        </div>
      )}
    </div>
  );
}

type Tab = "reports" | "flags" | "sanctions" | "log";

export default function AdminSquadsScreen() {
  const [tab, setTab] = useState<Tab>("reports");
  const [reportStatus, setReportStatus] = useState<"open" | "resolved">("open");
  const [flagStatus, setFlagStatus] = useState<"open" | "reviewed" | "dismissed">("open");
  const [reports, setReports] = useState<ReportItem[] | null>(null);
  const [flags, setFlags] = useState<FlagAlert[] | null>(null);
  const [sanctions, setSanctions] = useState<Sanctioned[] | null>(null);
  const [log, setLog] = useState<LogEntry[] | null>(null);
  const [counts, setCounts] = useState<{ reports: number; flags: number } | null>(null);
  const [needsLogin, setNeedsLogin] = useState(false);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");

  const fail = (e: unknown) => {
    if (e instanceof AdminAuthError) setNeedsLogin(true);
    else setError((e as Error).message);
  };

  const load = useCallback(async () => {
    setError("");
    try {
      if (tab === "reports") setReports((await adminApi<{ items: ReportItem[] }>(`/squads/reports?status=${reportStatus}`)).items);
      if (tab === "flags") setFlags((await adminApi<{ items: FlagAlert[] }>(`/squads/flag-alerts?status=${flagStatus}`)).items);
      if (tab === "sanctions") setSanctions((await adminApi<{ items: Sanctioned[] }>("/squads/sanctions")).items);
      if (tab === "log") setLog((await adminApi<{ items: LogEntry[] }>("/squads/log")).items);
      const [r, f] = await Promise.all([
        adminApi<{ items: ReportItem[] }>("/squads/reports?status=open"),
        adminApi<{ items: FlagAlert[] }>("/squads/flag-alerts?status=open"),
      ]);
      setCounts({ reports: r.items.length, flags: f.items.length });
    } catch (e) {
      fail(e);
    }
  }, [tab, reportStatus, flagStatus]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(""), 3000); return () => clearTimeout(t); }, [toast]);

  const done = (msg: string) => { setToast(msg); load(); };

  const reviewFlag = async (a: FlagAlert, status: string) => {
    const note = status === "open" ? "" : window.prompt(status === "reviewed" ? "Note (what you did, e.g. warned both):" : "Why dismiss? (optional)", a.note) ?? null;
    if (note === null) return;
    try { await adminApi(`/squads/flag-alerts/${encodeURIComponent(a.id)}`, adminJson("POST", { status, note })); done(`Alert marked ${status}`); } catch (e) { fail(e); }
  };

  const lift = async (m: Sanctioned) => {
    const note = window.prompt(`Lift the ${m.suspended ? "suspension" : "mute"} of ${who(m.member)}? Note shown to them (optional):`, "");
    if (note === null) return;
    const [type, id] = [m.member.key.slice(0, m.member.key.indexOf(":")), m.member.key.slice(m.member.key.indexOf(":") + 1)];
    try { await adminApi(`/squads/sanctions/${type}/${id}/lift`, adminJson("POST", { note })); done("Lifted"); } catch (e) { fail(e); }
  };

  if (needsLogin) {
    return (
      <div className="card" style={s(`padding:24px`)}>
        <b>Admin sign-in required</b>
        <div><Link href={adminLoginHref("/admin/squads")} className="btn btn-v btn-s" style={s(`margin-top:14px;display:inline-block`)}>Sign in as admin</Link></div>
      </div>
    );
  }

  const tabs: [Tab, string][] = [
    ["reports", `Reports${counts ? ` (${counts.reports})` : ""}`],
    ["flags", `Flag sharing${counts ? ` (${counts.flags})` : ""}`],
    ["sanctions", "Muted & suspended"],
    ["log", "Audit log"],
  ];

  return (
    <div data-screen>
      <div style={s(`margin-bottom:18px`)}>
        <h1 className="disp" style={s(`font-size:24px;font-weight:600`)}>Squads safety</h1>
        <p style={s(`font-size:12.5px;color:#7a7489;margin-top:3px`)}>
          Reported messages (with the text kept even if deleted), shared-flag alerts and sanctions. You only see what was reported, never whole chats.
        </p>
      </div>

      <div style={s(`display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px`)}>
        {tabs.map(([k, label]) => (
          <button key={k} type="button" className={`btn btn-s ${tab === k ? "btn-v" : "btn-g"}`} onClick={() => setTab(k)}>{label}</button>
        ))}
      </div>

      {error && <div className="card" style={s(`padding:12px 16px;color:#b4323a;margin-bottom:12px`)}>{error}</div>}

      {tab === "reports" && (
        <>
          <div style={s(`display:flex;gap:6px;margin-bottom:12px`)}>
            {(["open", "resolved"] as const).map((st) => (
              <button key={st} type="button" className={`btn btn-s ${reportStatus === st ? "btn-p" : "btn-g"}`} onClick={() => setReportStatus(st)}>{st === "open" ? "Open" : "Resolved"}</button>
            ))}
          </div>
          {reports === null ? <p style={s(muted)}>Loading…</p> : reports.length === 0 ? (
            <div className="card" style={s(box)}>{reportStatus === "open" ? "No open reports. 🎉" : "No resolved reports yet."}</div>
          ) : (
            <div style={s(`display:flex;flex-direction:column;gap:12px`)}>
              {reports.map((r) => <ReportCard key={r.messageId} item={r} onDone={done} onError={setError} />)}
            </div>
          )}
        </>
      )}

      {tab === "flags" && (
        <>
          <div style={s(`display:flex;gap:6px;margin-bottom:12px`)}>
            {(["open", "reviewed", "dismissed"] as const).map((st) => (
              <button key={st} type="button" className={`btn btn-s ${flagStatus === st ? "btn-p" : "btn-g"}`} onClick={() => setFlagStatus(st)}>{st[0].toUpperCase() + st.slice(1)}</button>
            ))}
          </div>
          <p style={s(muted + ";margin:0 0 10px")}>
            Raised when a player submits another player&apos;s flag for the same challenge. Flags are unique per player, so this means one of them shared it. The submitter only saw &ldquo;Not the flag&rdquo;.
          </p>
          {flags === null ? <p style={s(muted)}>Loading…</p> : flags.length === 0 ? (
            <div className="card" style={s(box)}>No {flagStatus} alerts.</div>
          ) : (
            <div style={s(`display:flex;flex-direction:column;gap:10px`)}>
              {flags.map((a) => (
                <div key={a.id} className="card" style={s(box + ";display:flex;gap:14px;align-items:center;flex-wrap:wrap")}>
                  <div style={s(`flex:1;min-width:260px`)}>
                    <div style={s(`font-size:13.5px`)}><b>{who(a.submitter)}</b> submitted the flag of <b>{who(a.owner)}</b></div>
                    <div style={s(muted + ";margin-top:3px")}>
                      {a.challenge.title} · {a.event ? `event: ${a.event.title}` : "Cyber Range"} · {a.count} time{a.count === 1 ? "" : "s"} · last {when(a.lastAt)}
                      {a.note ? ` · note: ${a.note}` : ""}
                    </div>
                  </div>
                  <div style={s(`display:flex;gap:6px`)}>
                    {a.status !== "reviewed" && <button type="button" className="btn btn-v btn-s" onClick={() => reviewFlag(a, "reviewed")}>Mark reviewed</button>}
                    {a.status !== "dismissed" && <button type="button" className="btn btn-g btn-s" onClick={() => reviewFlag(a, "dismissed")}>Dismiss</button>}
                    {a.status !== "open" && <button type="button" className="btn btn-g btn-s" onClick={() => reviewFlag(a, "open")}>Reopen</button>}
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {tab === "sanctions" && (
        sanctions === null ? <p style={s(muted)}>Loading…</p> : sanctions.length === 0 ? (
          <div className="card" style={s(box)}>Nobody is muted or suspended.</div>
        ) : (
          <div style={s(`display:flex;flex-direction:column;gap:10px`)}>
            {sanctions.map((m) => (
              <div key={m.member.key} className="card" style={s(box + ";display:flex;gap:14px;align-items:center")}>
                <div style={s(`flex:1`)}>
                  <b style={s(`font-size:13.5px`)}>{who(m.member)}</b>
                  <div style={s(muted)}>{m.suspended ? "Posting suspended until lifted" : `Muted until ${when(m.mutedUntil!)}`}</div>
                </div>
                <button type="button" className="btn btn-g btn-s" onClick={() => lift(m)}>Lift</button>
              </div>
            ))}
          </div>
        )
      )}

      {tab === "log" && (
        log === null ? <p style={s(muted)}>Loading…</p> : log.length === 0 ? (
          <div className="card" style={s(box)}>No moderation actions yet.</div>
        ) : (
          <div className="card" style={s(`padding:6px 0`)}>
            {log.map((l, i) => (
              <div key={i} style={s(`display:flex;gap:12px;padding:8px 16px;font-size:12.5px;border-bottom:1px solid rgba(124,58,237,.08)`)}>
                <span style={s(muted + ";min-width:120px")}>{when(l.at)}</span>
                <b style={s(`min-width:150px`)}>{l.action}</b>
                <span style={s(`flex:1`)}>{l.target ? who(l.target) : ""}{l.sanction && l.sanction !== "none" ? ` · ${SANCTION_LABEL[l.sanction] || l.sanction}` : ""}{l.note ? ` · ${l.note}` : ""}</span>
              </div>
            ))}
          </div>
        )
      )}

      {toast && <div className="set-toast" role="status">{toast}</div>}
    </div>
  );
}
