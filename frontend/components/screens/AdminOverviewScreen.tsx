"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { s } from "@/lib/style";
import { AdminAuthError, adminApi, adminLoginHref, getStoredAdmin } from "@/lib/admin";

// /admin: Platform overview (GET /api/admin/overview, backend
// services/adminOverviewService.js). Any admin sees it; it holds counts and
// public nicknames only. Links to the Users page show for superior admins only.

type Check = { ok: boolean; message?: string };
type Overview = {
  generatedAt: string;
  users: {
    total: number; new7d: number; unverified: number; active7d: number; admins: number;
    byType: Record<"learner" | "student" | "faculty" | "professional" | "recruiter", number>;
  };
  daily: { day: string; signups: number; topics: number }[];
  community: { posts: number; hiddenPosts: number; new7d: number; comments: number; reported: number };
  squads: { reportedMessages: number; flagAlerts: number; sanctions: number };
  certificates: { valid: number; new7d: number; revoked: number };
  ctf: {
    challenges: number; solves: number; solves7d: number; liveEvents: number; upcomingEvents: number;
    nextEvent: { id: string; title: string; startsAt: string; endsAt: string } | null;
  };
  recent: { kind: "signup" | "squad" | "event-live" | "post" | "community-report" | "squads-report"; at: string; title: string; detail: string }[];
  health: { checks: { postgres: Check; schema: Check; mongo: Check; email: Check }; uptimeSeconds: number; redis: boolean };
};

const fmt = (n: number) => n.toLocaleString();
const plural = (n: number, one: string, many = `${one}s`) => `${fmt(n)} ${n === 1 ? one : many}`;

function ago(iso: string, now: number) {
  const m = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60000));
  if (m < 1) return "now";
  if (m < 60) return `${m}m`;
  const h = Math.round(m / 60);
  if (h < 48) return `${h}h`;
  return `${Math.round(h / 24)}d`;
}

function uptime(sec: number) {
  if (sec < 3600) return `${Math.max(1, Math.round(sec / 60))} min`;
  if (sec < 172800) return `${Math.round(sec / 3600)} h`;
  return `${Math.round(sec / 86400)} days`;
}

function Ic({ name, size = 15, color = "#5b21b6" }: { name: string; size?: number; color?: string }) {
  return <svg className="ic" viewBox="0 0 24 24" style={s(`width:${size}px;height:${size}px;stroke:${color}`)}><use href={`#${name}`} /></svg>;
}

// One KPI card. `delta` is the small note in the corner (e.g. "+4 this week").
function Kpi({ icon, value, label, delta, tone = "up", href }: {
  icon: string; value: string; label: string; delta?: string; tone?: "up" | "warn" | "flat"; href?: string;
}) {
  const color = tone === "warn" ? "#b4323a" : tone === "flat" ? "#9a8fb5" : "#1f8a55";
  const body = (
    <>
      <div style={s(`display:flex;align-items:center;justify-content:space-between;gap:8px`)}>
        <span style={s(`width:34px;height:34px;border-radius:10px;background:rgba(124,58,237,.1);display:flex;align-items:center;justify-content:center`)}><Ic name={icon} size={17} /></span>
        {delta && <span style={s(`font-size:11px;font-weight:700;color:${color};text-align:right`)}>{delta}</span>}
      </div>
      <div className="kpi" style={s(`font-size:26px;margin-top:12px`)}>{value}</div>
      <div className="eyebrow" style={s(`font-size:10px;margin-top:2px`)}>{label}</div>
    </>
  );
  return href
    ? <Link href={href} className="card lift" style={s(`padding:18px;display:block;color:inherit;text-decoration:none`)}>{body}</Link>
    : <div className="card lift" style={s(`padding:18px`)}>{body}</div>;
}

// Signups and topics completed per day, as paired bars
function DailyChart({ daily }: { daily: Overview["daily"] }) {
  const W = 430, H = 150, base = 128;
  const max = Math.max(1, ...daily.map((d) => Math.max(d.signups, d.topics)));
  const slot = W / daily.length;
  const bw = Math.min(11, slot / 2 - 2);
  const h = (n: number) => (n / max) * (base - 8);
  const label = (day: string) => new Date(`${day}T00:00:00`).toLocaleDateString(undefined, { day: "numeric", month: "short" });
  const empty = daily.every((d) => d.signups === 0 && d.topics === 0);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={s(`width:100%;height:150px`)} role="img" aria-label="Signups and topics completed per day, last 14 days">
      <line x1="0" x2={W} y1={base} y2={base} stroke="rgba(124,58,237,.15)" />
      {daily.map((d, i) => {
        const x = i * slot + slot / 2;
        return (
          <g key={d.day}>
            <title>{`${label(d.day)}: ${plural(d.signups, "signup")}, ${plural(d.topics, "topic")} completed`}</title>
            <rect x={x - bw - 1} y={base - h(d.signups)} width={bw} height={Math.max(h(d.signups), d.signups ? 2 : 0)} rx="3" fill="#7c3aed" />
            <rect x={x + 1} y={base - h(d.topics)} width={bw} height={Math.max(h(d.topics), d.topics ? 2 : 0)} rx="3" fill="#c9b4f6" />
            <rect x={i * slot} y="0" width={slot} height={base} fill="transparent" />
            {(i % 3 === 0 || i === daily.length - 1) && (
              <text x={x} y={base + 16} textAnchor="middle" fontSize="9" fill="#9a8fb5" fontFamily="Rubik">{label(d.day)}</text>
            )}
          </g>
        );
      })}
      <text x="0" y="10" fontSize="9" fill="#9a8fb5" fontFamily="Rubik">{empty ? "No signups or completed topics in the last 14 days" : `max ${max}/day`}</text>
    </svg>
  );
}

const ROLE_ROWS: { key: keyof Overview["users"]["byType"]; label: string; color: string }[] = [
  { key: "learner", label: "Learner", color: "#7c3aed" },
  { key: "student", label: "Student", color: "#9560ea" },
  { key: "faculty", label: "Faculty", color: "#c9b4f6" },
  { key: "professional", label: "Professional", color: "#150f23" },
  { key: "recruiter", label: "Recruiter", color: "#e2a33a" },
];

function RoleDonut({ users }: { users: Overview["users"] }) {
  const C = 2 * Math.PI * 52;
  let offset = 0;
  const total = Math.max(1, users.total);
  return (
    <div style={s(`display:flex;align-items:center;gap:18px;flex-wrap:wrap`)}>
      <svg viewBox="0 0 150 150" style={s(`width:150px;height:150px;flex:none`)} role="img" aria-label="Members by account type">
        <circle cx="75" cy="75" r="52" fill="none" stroke="rgba(124,58,237,.08)" strokeWidth="16" />
        {ROLE_ROWS.map((r) => {
          const len = (users.byType[r.key] / total) * C;
          const el = len > 0 && (
            <circle key={r.key} cx="75" cy="75" r="52" fill="none" stroke={r.color} strokeWidth="16"
              strokeDasharray={`${len} ${C - len}`} strokeDashoffset={-offset} transform="rotate(-90 75 75)">
              <title>{`${r.label}: ${fmt(users.byType[r.key])}`}</title>
            </circle>
          );
          offset += len;
          return el;
        })}
        <text x="75" y="73" textAnchor="middle" fontSize="20" fontWeight="700" fill="#1f1633" fontFamily="Space Grotesk">{fmt(users.total)}</text>
        <text x="75" y="89" textAnchor="middle" fontSize="9" fill="#9a8fb5">members</text>
      </svg>
      <div style={s(`display:flex;flex-direction:column;gap:8px;font-size:12px;flex:1;min-width:140px`)}>
        {ROLE_ROWS.map((r) => (
          <div key={r.key} style={s(`display:flex;align-items:center;gap:8px`)}>
            <span style={s(`width:9px;height:9px;border-radius:3px;background:${r.color}`)} />
            <span style={s(`flex:1`)}>{r.label}</span>
            <span style={s(`color:#9a8fb5;font-weight:600`)}>{fmt(users.byType[r.key])}</span>
          </div>
        ))}
        <div style={s(`display:flex;align-items:center;gap:8px;border-top:1px solid rgba(124,58,237,.08);padding-top:8px;color:#7a7489`)}>
          <Ic name="a-shield" size={11} color="#7a7489" />
          <span style={s(`flex:1`)}>Admins (separate accounts)</span>
          <span style={s(`font-weight:600`)}>{fmt(users.admins)}</span>
        </div>
      </div>
    </div>
  );
}

const ACTIVITY: Record<Overview["recent"][number]["kind"], { icon: string; href?: string; action?: string }> = {
  signup: { icon: "a-user" },
  squad: { icon: "a-users" },
  "event-live": { icon: "a-flag", href: "/admin/ctf", action: "View" },
  post: { icon: "a-msg", href: "/admin/community", action: "Open" },
  "community-report": { icon: "a-shield", href: "/admin/community", action: "Moderate" },
  "squads-report": { icon: "a-shield", href: "/admin/squads", action: "Review" },
};

export default function AdminOverviewScreen() {
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState("");
  const [needsLogin, setNeedsLogin] = useState(false);
  const [loading, setLoading] = useState(false);
  const [superior, setSuperior] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setData(await adminApi<Overview>(`/overview?tz=${new Date().getTimezoneOffset()}`));
    } catch (e) {
      if (e instanceof AdminAuthError) setNeedsLogin(true);
      else setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setSuperior(getStoredAdmin()?.adminRole === "superior_admin");
    load();
  }, [load]);

  if (needsLogin) {
    return (
      <div className="card" style={s(`padding:24px`)}>
        <b>Admin sign-in required</b>
        <div><Link href={adminLoginHref("/admin")} className="btn btn-v btn-s" style={s(`margin-top:14px;display:inline-block`)}>Sign in as admin</Link></div>
      </div>
    );
  }

  const now = data ? new Date(data.generatedAt).getTime() : Date.now();
  const openReports = data ? data.community.reported + data.squads.reportedMessages : 0;

  // What needs an admin, most urgent first; only non-zero items
  const attention: { text: string; href: string; tone: "red" | "amber" | "violet" }[] = data ? [
    data.squads.reportedMessages > 0 && { text: `${plural(data.squads.reportedMessages, "reported Squads message")} to review`, href: "/admin/squads", tone: "red" as const },
    data.community.reported > 0 && { text: `${plural(data.community.reported, "reported Community item")} to review`, href: "/admin/community", tone: "red" as const },
    data.squads.flagAlerts > 0 && { text: `${plural(data.squads.flagAlerts, "shared-flag alert")} (possible cheating)`, href: "/admin/squads", tone: "amber" as const },
    data.community.hiddenPosts > 0 && { text: `${plural(data.community.hiddenPosts, "post")} hidden by member reports`, href: "/admin/community", tone: "amber" as const },
    data.ctf.liveEvents > 0 && { text: `${plural(data.ctf.liveEvents, "CTF event")} live now`, href: "/admin/ctf", tone: "violet" as const },
    superior && data.users.unverified > 0 && { text: `${plural(data.users.unverified, "account")} with an unverified email`, href: "/admin/users", tone: "violet" as const },
  ].filter(Boolean) as { text: string; href: string; tone: "red" | "amber" | "violet" }[] : [];

  const toneBg = { red: "rgba(229,72,77,.09)", amber: "rgba(245,165,36,.1)", violet: "rgba(124,58,237,.08)" };
  const toneFg = { red: "#b4323a", amber: "#a06a09", violet: "#5b21b6" };

  const healthRows: { name: string; check: Check }[] = data ? [
    { name: "PostgreSQL", check: data.health.checks.postgres },
    { name: "Database schema", check: data.health.checks.schema },
    { name: "MongoDB", check: data.health.checks.mongo },
    { name: "Email (Gmail SMTP)", check: data.health.checks.email },
  ] : [];

  return (
    <div data-screen>
      <div style={s(`display:flex;align-items:flex-start;justify-content:space-between;gap:20px;margin-bottom:22px;flex-wrap:wrap`)}>
        <div>
          <h1 className="disp" style={s(`font-size:26px;font-weight:600`)}>Platform <span className="grad">overview</span></h1>
          <p style={s(`font-size:13px;color:#7a7489;margin-top:4px`)}>
            {data ? `Everything at a glance · updated ${new Date(data.generatedAt).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}` : "Loading…"}
          </p>
        </div>
        <div style={s(`display:flex;gap:8px`)}>
          <button type="button" className="btn btn-g btn-s" onClick={load} disabled={loading}>{loading ? "Refreshing…" : "Refresh"}</button>
          <Link href="/admin/community" className="btn btn-v btn-s"><Ic name="a-plus" size={13} color="#fff" />Announce</Link>
        </div>
      </div>

      {error && <div className="card" style={s(`padding:14px 18px;margin-bottom:16px;color:#b4323a;font-size:13px`)}>{error}</div>}

      {data && (
        <>
          <div style={s(`display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:14px`)}>
            <Kpi icon="a-users" value={fmt(data.users.total)} label="Members" delta={`+${fmt(data.users.new7d)} this week`} tone={data.users.new7d ? "up" : "flat"} href={superior ? "/admin/users" : undefined} />
            <Kpi icon="a-user" value={fmt(data.users.active7d)} label="Active this week" delta="learn path" tone="flat" />
            <Kpi icon="a-shield" value={fmt(openReports)} label="Open reports" delta={openReports ? "needs review" : "all clear"} tone={openReports ? "warn" : "flat"} href={data.squads.reportedMessages && !data.community.reported ? "/admin/squads" : "/admin/community"} />
            <Kpi icon="a-video" value={fmt(data.ctf.liveEvents)} label="Live CTF events" delta={`${fmt(data.ctf.upcomingEvents)} upcoming`} tone="flat" href="/admin/ctf" />
            <Kpi icon="a-msg" value={fmt(data.community.posts)} label="Community posts" delta={`+${fmt(data.community.new7d)} this week`} tone={data.community.new7d ? "up" : "flat"} href="/admin/community" />
            <Kpi icon="a-cert" value={fmt(data.certificates.valid)} label="Certificates issued" delta={`+${fmt(data.certificates.new7d)} this week`} tone={data.certificates.new7d ? "up" : "flat"} />
            <Kpi icon="a-flag" value={fmt(data.ctf.solves)} label="Cyber Range solves" delta={`+${fmt(data.ctf.solves7d)} this week`} tone={data.ctf.solves7d ? "up" : "flat"} />
            <Kpi icon="a-term" value={fmt(data.ctf.challenges)} label="CTF challenges" delta="enabled" tone="flat" />
          </div>

          <div style={s(`display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:16px;margin-top:16px;align-items:start`)}>
            <div className="card" style={s(`padding:20px`)}>
              <div style={s(`display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;gap:10px;flex-wrap:wrap`)}>
                <div>
                  <div className="disp" style={s(`font-size:14px;font-weight:600`)}>Signups & learning</div>
                  <div className="eyebrow" style={s(`font-size:10px;margin-top:2px`)}>last 14 days</div>
                </div>
                <div style={s(`display:flex;gap:10px;font-size:10.5px;color:#9a8fb5`)}>
                  <span style={s(`display:flex;align-items:center;gap:5px`)}><span style={s(`width:8px;height:8px;border-radius:3px;background:#7c3aed`)} />Signups</span>
                  <span style={s(`display:flex;align-items:center;gap:5px`)}><span style={s(`width:8px;height:8px;border-radius:3px;background:#c9b4f6`)} />Topics completed</span>
                </div>
              </div>
              <DailyChart daily={data.daily} />
            </div>
            <div className="card" style={s(`padding:20px`)}>
              <div className="disp" style={s(`font-size:14px;font-weight:600;margin-bottom:10px`)}>Members by type</div>
              <RoleDonut users={data.users} />
            </div>
          </div>

          <div style={s(`display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:16px;margin-top:16px;align-items:start`)}>
            <div className="card" style={s(`padding:20px`)}>
              <div style={s(`display:flex;align-items:center;justify-content:space-between;margin-bottom:6px`)}>
                <div className="disp" style={s(`font-size:14px;font-weight:600`)}>Recent activity</div>
                <Link href="/admin/squads" style={s(`font-size:11px;font-weight:600`)}>View audit log</Link>
              </div>
              {data.recent.length === 0 && <p style={s(`font-size:12.5px;color:#9a8fb5;padding:12px 0`)}>Nothing yet.</p>}
              {data.recent.map((item, i) => {
                const meta = ACTIVITY[item.kind];
                return (
                  <div key={`${item.kind}-${item.at}-${i}`} style={s(`display:flex;align-items:flex-start;gap:12px;padding:12px 0;border-bottom:1px solid rgba(124,58,237,.07)`)}>
                    <span style={s(`width:30px;height:30px;border-radius:9px;background:rgba(124,58,237,.09);display:flex;align-items:center;justify-content:center;flex:none`)}><Ic name={meta.icon} /></span>
                    <div style={s(`flex:1;min-width:0`)}>
                      <div style={s(`font-size:12.5px;font-weight:600`)}>{item.title}</div>
                      <div style={s(`font-size:11.5px;color:#7a7489;margin-top:2px;overflow-wrap:anywhere`)}>{item.detail}</div>
                    </div>
                    <time dateTime={item.at} title={new Date(item.at).toLocaleString()} style={s(`font-size:10.5px;color:#9a8fb5;white-space:nowrap`)}>{ago(item.at, now)}</time>
                    {meta.href && <Link href={meta.href} className="btn btn-g btn-s">{meta.action}</Link>}
                  </div>
                );
              })}
            </div>

            <div style={s(`display:flex;flex-direction:column;gap:16px`)}>
              <div className="card" style={s(`padding:20px`)}>
                <div className="disp" style={s(`font-size:14px;font-weight:600;margin-bottom:10px`)}>Needs your attention</div>
                {attention.length === 0 ? (
                  <div style={s(`display:flex;align-items:center;gap:10px;padding:10px;border-radius:10px;background:rgba(62,201,138,.1);font-size:12px;font-weight:600;color:#1f8a55`)}>
                    <Ic name="a-check" color="#1f8a55" /> All clear: no open reports or alerts.
                  </div>
                ) : (
                  <div style={s(`display:flex;flex-direction:column;gap:9px`)}>
                    {attention.map((a) => (
                      <div key={a.text} style={s(`display:flex;align-items:center;gap:10px;padding:10px;border-radius:10px;background:${toneBg[a.tone]}`)}>
                        <Ic name="a-shield" color={toneFg[a.tone]} />
                        <span style={s(`flex:1;font-size:12px;font-weight:600`)}>{a.text}</span>
                        <Link href={a.href} className="btn btn-g btn-s">Open</Link>
                      </div>
                    ))}
                  </div>
                )}
                {data.ctf.nextEvent && (
                  <p style={s(`font-size:11.5px;color:#7a7489;margin-top:12px`)}>
                    {new Date(data.ctf.nextEvent.startsAt).getTime() <= now ? "Live now" : "Next event"}: <b>{data.ctf.nextEvent.title}</b>
                    {" "}· {new Date(data.ctf.nextEvent.startsAt).getTime() <= now
                      ? `ends ${new Date(data.ctf.nextEvent.endsAt).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}`
                      : new Date(data.ctf.nextEvent.startsAt).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                  </p>
                )}
              </div>

              <div className="card" style={s(`padding:20px`)}>
                <div className="disp" style={s(`font-size:14px;font-weight:600;margin-bottom:10px`)}>System health</div>
                <div style={s(`display:flex;align-items:center;gap:10px;padding:9px 0;border-bottom:1px solid rgba(124,58,237,.06)`)}>
                  <span className="ping" style={s(`display:inline-block;width:7px;height:7px;border-radius:999px;color:#3ec98a;background:#3ec98a`)} />
                  <span style={s(`flex:1;font-size:12.5px;font-weight:500`)}>API</span>
                  <span style={s(`font-size:10.5px;color:#9a8fb5`)}>up {uptime(data.health.uptimeSeconds)}</span>
                  <span className="st st-ok">operational</span>
                </div>
                {healthRows.map(({ name, check }) => (
                  <div key={name} title={check.message} style={s(`display:flex;align-items:center;gap:10px;padding:9px 0;border-bottom:1px solid rgba(124,58,237,.06)`)}>
                    <span className="ping" style={s(`display:inline-block;width:7px;height:7px;border-radius:999px;color:${check.ok ? "#3ec98a" : "#e5484d"};background:${check.ok ? "#3ec98a" : "#e5484d"}`)} />
                    <span style={s(`flex:1;font-size:12.5px;font-weight:500`)}>{name}</span>
                    <span className={`st ${check.ok ? "st-ok" : "st-no"}`}>{check.ok ? "operational" : "problem"}</span>
                  </div>
                ))}
                <div style={s(`display:flex;align-items:center;gap:10px;padding:9px 0`)}>
                  <span style={s(`display:inline-block;width:7px;height:7px;border-radius:999px;background:#c9c3d9`)} />
                  <span style={s(`flex:1;font-size:12.5px;font-weight:500`)}>Redis</span>
                  <span style={s(`font-size:10.5px;color:#9a8fb5`)}>{data.health.redis ? "configured" : "not used (single process)"}</span>
                </div>
                {healthRows.some((r) => !r.check.ok && r.check.message) && (
                  <ul style={s(`margin:10px 0 0;padding-left:16px;font-size:11.5px;color:#b4323a;line-height:1.5`)}>
                    {healthRows.filter((r) => !r.check.ok && r.check.message).map((r) => <li key={r.name}>{r.check.message}</li>)}
                  </ul>
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
