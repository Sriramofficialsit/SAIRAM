"use client";
import Link from "next/link";
import { useCallback, useEffect, useState, type CSSProperties } from "react";
import { Icon } from "@/components/Icon";
import { DashAnalytics } from "@/components/dashboard/DashAnalytics";
import { KpiRow } from "@/components/dashboard/KpiRow";
import { fetchDashboard, type Dashboard } from "@/lib/dashboard";
import { profileHref } from "@/lib/profile";
import { UserAvatar } from "@/components/UserAvatar";
import "@/components/dashboard/dash.css";

type Tone = CSSProperties & Record<`--${string}`, string | number>;
const v = (o: Record<string, string | number>) => o as Tone;

const WEEK = ["M", "T", "W", "T", "F", "S", "S"];
const DAILY_XP_GOAL = 100;

/* podium medal colours and icons, same as /leaderboard */
const MEDALS = [
  { icon: "ic-crown", medal: "#f5b301" },
  { icon: "ic-medal", medal: "#b8b8c8" },
  { icon: "ic-medal", medal: "#c98a52" },
];

/* module bars cycle through the dashboard palette */
const MODULE_COLORS = ["#7c3aed", "#38bdf8", "#a78bfa", "#fb7185", "#f43f5e", "#2dd4a7", "#818cf8", "#f5a524", "#10b981"];

function LevelRing({ pct }: { pct: number }) {
  const r = 46, len = 2 * Math.PI * r;
  return (
    <svg className="dq-lvl-ring" viewBox="0 0 104 104" aria-hidden="true">
      <defs>
        <linearGradient id="dq-lvl-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#c4b5fd" /><stop offset=".5" stopColor="#7c3aed" /><stop offset="1" stopColor="#38bdf8" />
        </linearGradient>
      </defs>
      <circle cx="52" cy="52" r={r} fill="none" stroke="rgba(124,58,237,.14)" strokeWidth="6" />
      <circle cx="52" cy="52" r={r} fill="none" stroke="url(#dq-lvl-g)" strokeWidth="6" strokeLinecap="round"
        strokeDasharray={`${(pct / 100) * len} ${len}`} transform="rotate(-90 52 52)" className="dq-lvl-arc" />
    </svg>
  );
}

function HeroScene() {
  return (
    <svg viewBox="0 0 1200 300" preserveAspectRatio="none" className="dq-hero-scene" aria-hidden="true">
      <defs>
        <radialGradient id="dqSunGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#ffd28a" stopOpacity={0.9} /><stop offset="55%" stopColor="#fb9a5a" stopOpacity={0.4} /><stop offset="100%" stopColor="#fb9a5a" stopOpacity={0} />
        </radialGradient>
      </defs>
      {[[90, 40, 1.6, 0], [210, 90, 1.2, .6], [640, 36, 1.6, 1.1], [820, 70, 1.2, 1.7], [1010, 34, 1.6, .3], [1130, 96, 1.2, 2.1], [420, 60, 1.3, 1.4]].map(([x, y, r, d], i) => (
        <circle key={i} className="twinkle" cx={x} cy={y} r={r} fill="#fff" style={{ animationDelay: `${d}s` }} />
      ))}
      {/* scenery mirrored so the summit sits behind the glass panels, not the heading */}
      <g transform="translate(1200 0) scale(-1 1)">
        <circle cx="520" cy="215" r="95" fill="url(#dqSunGlow)" />
        <circle cx="520" cy="215" r="30" fill="#ffe1ab" />
        <path d="M0,240 C120,210 220,170 340,180 C460,190 520,150 640,140 C760,130 860,170 980,160 C1080,152 1150,170 1200,165 L1200,300 L0,300 Z" fill="#5a3a72" opacity={0.55} />
        <path d="M0,260 C90,220 170,170 260,170 C360,170 400,210 470,220 C560,232 620,180 700,160 C790,138 860,190 950,195 C1030,200 1110,170 1200,180 L1200,300 L0,300 Z" fill="#3f2856" opacity={0.8} />
        <path d="M0,300 L0,275 C70,275 90,195 150,170 C210,145 250,135 300,110 C340,90 360,78 390,78 C420,78 450,100 490,130 C540,168 580,195 650,210 C720,225 780,200 840,220 C900,240 960,255 1030,245 C1090,236 1150,255 1200,260 L1200,300 Z" fill="#241a3f" />
        <path d="M362,98 L390,78 L418,98 L400,94 L390,84 L380,94 Z" fill="#fff" opacity={0.92} />
        <path d="M160 70 q6 -6 12 0 q6 -6 12 0" fill="none" stroke="rgba(255,255,255,.5)" strokeWidth={1.6} strokeLinecap="round" />
      </g>
      <line x1="810" y1="78" x2="810" y2="54" stroke="#fff" strokeWidth={2} />
      <path d="M810,54 L832,62 L810,70 Z" fill="#f2b84b" />
    </svg>
  );
}

export default function MainScreen() {
  const [data, setData] = useState<Dashboard | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    setLoading(true);
    setError("");
    fetchDashboard()
      .then(setData)
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  useEffect(load, [load]);

  if (!data) {
    return (
      <div data-screen className="dash2">
        <div className="dq-aurora" aria-hidden="true"><i /><i /><i /><i /></div>
        {error ? (
          <div className="dq-card dq-panel dq-state" role="alert">
            <Icon name="ic-x" size={18} />
            <div><b>Couldn&apos;t load your dashboard</b><span>{error}</span></div>
            <button type="button" className="btn btn-v btn-s" onClick={load} disabled={loading}>{loading ? "Retrying…" : "Try again"}</button>
          </div>
        ) : (
          <div className="dq-skel" aria-busy="true" aria-label="Loading your dashboard">
            <i className="hero" /><div className="row"><i /><i /><i /><i /><i /></div><div className="row two"><i /><i /></div>
          </div>
        )}
      </div>
    );
  }

  const { user, learn, course, today, leaderboard } = data;
  const name = user.nickname || "learner";
  const goals = [
    { icon: "ic-book", text: "Complete a lesson stage", done: today.stages, goal: 1, href: "/learn", cta: "Learn" },
    { icon: "ic-zap", text: `Earn ${DAILY_XP_GOAL} XP`, done: today.xp, goal: DAILY_XP_GOAL, href: "/learn", cta: "Learn" },
    { icon: "ic-flag", text: "Capture a CTF flag", done: today.flags, goal: 1, href: "/range", cta: "Range" },
  ];
  const goalsDone = goals.filter((g) => g.done >= g.goal).length;
  const leaderXp = Math.max(leaderboard.top[0]?.xp || 0, 1);
  const modulesDone = course.modules.filter((m) => m.total > 0 && m.done === m.total).length;

  return (
    <div data-screen className="dash2">
      <div className="dq-aurora" aria-hidden="true"><i /><i /><i /><i /></div>

      {/* ─── BASE CAMP: player banner (same night-mountain scene as /learn) ─── */}
      <section className="dq-hero">
        <HeroScene />

        <div className="dq-hero-player">
          <div className="dq-lvl">
            <LevelRing pct={learn.levelPct} />
            <UserAvatar avatar={user.avatar} name={name} fallback="mascot" className="dq-lvl-av" />
            <span className="dq-lvl-badge">LV {learn.level}</span>
          </div>
          <div className="dq-hero-id">
            <div className="dq-hero-eyebrow">
              <Icon name="ic-flag" size={14} />
              {course.current ? `${course.title} · Module ${course.current.module}: ${course.current.moduleTitle}` : `${course.title} · complete`}
            </div>
            <h1>Welcome back, <span className="grad dq-hero-grad">{name}</span></h1>
            <div className="dq-hero-xp">
              <div className="dq-xpbar"><i style={{ width: `${learn.levelPct}%` }} /></div>
              <span><b>{learn.xp.toLocaleString()}</b> XP · {learn.levelGoal - learn.levelXp} XP to Level {learn.level + 1}</span>
            </div>
            <div className="dq-hero-chips">
              <span className="hero-chip"><Icon name="ic-crown" size={14} style={{ stroke: "#ffd28a" }} />{learn.rank}</span>
              <span className="hero-chip"><Icon name="ic-star" size={14} style={{ stroke: "#ffd28a" }} />Level {learn.level}</span>
              {course.current && (
                <Link href="/learn" className="hero-chip"><Icon name="ic-play" size={14} style={{ stroke: "#c9f0e6" }} />Next: {course.current.key} {course.current.title}</Link>
              )}
            </div>
          </div>
        </div>

        <div className="dq-hero-side">
          <div className="dq-streak">
            <div className="dq-streak-top">
              <span className="dq-flame"><Icon name="ic-flame" size={20} /></span>
              <div>
                <b>{learn.streak.current}-day streak</b>
                <span>
                  {learn.streak.activeToday
                    ? "Done for today. See you tomorrow"
                    : learn.streak.current > 0
                      ? "Learn today to keep it going"
                      : "Finish a lesson stage to start one"}
                  {learn.streak.best > 0 && ` · best ${learn.streak.best}`}
                </span>
              </div>
            </div>
            <div className="dq-streak-days" aria-label="Days active this week">
              {WEEK.map((d, i) => <span key={i} className={learn.weekActive[i] ? "on" : ""}>{d}</span>)}
            </div>
          </div>

          <div className="dq-quests">
            <div className="dq-quests-h"><Icon name="ic-target" size={14} />Today&apos;s goals<span>{goalsDone}/{goals.length} done · resets at midnight</span></div>
            {goals.map((q) => {
              const done = q.done >= q.goal;
              return (
                <div key={q.text} className={`dq-quest${done ? " done" : ""}`}>
                  <span className="dq-quest-ic"><Icon name={done ? "ic-check" : q.icon} size={13} /></span>
                  <div className="dq-quest-body">
                    <div><b>{q.text}</b><em>{Math.min(q.done, q.goal)}/{q.goal}</em></div>
                    <div className="dq-quest-bar"><i style={{ width: `${Math.min(100, (q.done / q.goal) * 100)}%` }} /></div>
                  </div>
                  {done ? <span className="dq-xp-chip">Done</span> : <Link href={q.href} className="dq-xp-chip">{q.cta}</Link>}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ─── KPI ROW ─── */}
      <KpiRow data={data} />

      <div className="dq-layout">
        <div className="dq-main">
          {/* ─── ANALYTICS ─── */}
          <DashAnalytics data={data} />
        </div>

        {/* ── rail ── */}
        <aside className="dq-rail">
          <div className="dq-card dq-panel">
            <div className="dq-lb-head">
              <div>
                <div className="eyebrow">All learners</div>
                <h3 className="disp"><span className="grad">XP leaderboard</span></h3>
                <span>{leaderboard.players} ranked · by total XP</span>
              </div>
              <Link href="/leaderboard" className="gd-link">View all</Link>
            </div>

            {leaderboard.top.length > 0 ? (
              <>
                <div className="dq-podium">
                  {leaderboard.top.map((p, i) => (
                    <div key={`${p.name}-${i}`} className={`dq-pod r${i + 1}${p.me ? " me" : ""}`} style={v({ "--m": MEDALS[i].medal })}>
                      <UserAvatar avatar={p.avatar} name={p.name} fallback="mascot" className="dq-pod-av" />
                      <b><Link href={profileHref(p.name)} style={{ color: "inherit", textDecoration: "none" }}>{p.name}{p.me && " (you)"}</Link></b>
                      <span className="dq-pod-xp">{p.xp.toLocaleString()} XP</span>
                      <div className="dq-pod-step">
                        <Icon name={MEDALS[i].icon} size={18} />
                        <span className="disp">{p.rank}</span>
                      </div>
                    </div>
                  ))}
                </div>

                {leaderboard.nearby.length > 0 && (
                  <div className="dq-lb-list">
                    {leaderboard.nearby.map((p, i) => (
                      <div key={`${p.name}-${i}`} className={`dq-lb-row${p.me ? " me" : ""}`}>
                        <span className="n">{p.rank}</span>
                        <UserAvatar avatar={p.avatar} name={p.name} fallback="mascot" className="dq-lb-av" />
                        <Link href={profileHref(p.name)} className="name" style={{ textDecoration: "none" }}>{p.name}{p.me && " (you)"}</Link>
                        <div className="bar dq-lb-bar"><i className="barfx" style={{ width: `${Math.round((p.xp / leaderXp) * 100)}%` }} /></div>
                        <span className="pts">{p.xp.toLocaleString()}</span>
                      </div>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <p className="da-empty">No one has earned XP yet. Be the first on the board.</p>
            )}

            <div className="dq-lb-standing">
              <div><span>Your standing</span><b className="disp">{leaderboard.me ? `#${leaderboard.me.rank}` : "–"}</b></div>
              <p>
                <Icon name="ic-zap" size={12} />
                {!leaderboard.me
                  ? "Earn XP to join the board"
                  : leaderboard.toPass
                    ? `${leaderboard.toPass.gap.toLocaleString()} XP to pass ${leaderboard.toPass.name}`
                    : "You're at the top"}
              </p>
            </div>
          </div>

          <div className="dq-card dq-panel">
            <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 8 }}>
              <div><div className="disp" style={{ fontSize: 14, fontWeight: 600 }}>{course.title}</div><div style={{ fontSize: 11, color: "#9a8fb5", marginTop: 2 }}>{course.topicsDone} of {course.topicsTotal} topics · about {Math.round(course.minutesDone / 6) / 10}h of lessons</div></div>
              <span className="dq-tag">{modulesDone} of {course.modules.length} done</span>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 12, marginTop: 15 }}>
              {course.modules.map((m, i) => (
                <div key={m.num} className="dq-skill-row" style={v({ "--c": MODULE_COLORS[i % MODULE_COLORS.length] })}>
                  <span className="dq-skill-ic"><Icon name={m.icon || "ic-book"} size={14} /></span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="dq-skill-h"><span>{m.num}. {m.title}</span><em>{m.done}/{m.total}</em></div>
                    <div className="dq-xpbar sm tint"><i style={{ width: `${Math.max(m.pct, 2)}%` }} /></div>
                  </div>
                </div>
              ))}
            </div>
            <Link href="/learn" className="btn btn-g btn-s" style={{ width: "100%", marginTop: 16 }}>{course.current ? "Continue learning" : "Review the course"}</Link>
          </div>
        </aside>
      </div>
    </div>
  );
}
