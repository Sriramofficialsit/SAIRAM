"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState, type CSSProperties } from "react";
import { Icon } from "@/components/Icon";
import { DashAnalytics } from "@/components/dashboard/DashAnalytics";
import { KpiRow } from "@/components/dashboard/KpiRow";
import { fetchDashboard, type Dashboard } from "@/lib/dashboard";
import { fetchLeaderboard, type Leaderboard } from "@/lib/leaderboard";
import { eventHref, fetchEvents, featuredEvent, formatWhen, rangeRank, timeUntil, type ArenaEvent } from "@/lib/arena";
import { fetchOverview, formatIssued, type Certificate, type Overview } from "@/lib/certificates";
import { profileHref } from "@/lib/profile";
import { UserAvatar } from "@/components/UserAvatar";
import { useNow } from "@/components/arena/useNow";
import "@/components/dashboard/dash.css";

// /dashboard: the learner's Cyber Range, CTF Arena events, Leaderboard and
// Certificates at a glance. Data: GET /api/dashboard (Range stats), plus the
// Range points leaderboard, the events list and the certificates overview.

type Tone = CSSProperties & Record<`--${string}`, string | number>;
const v = (o: Record<string, string | number>) => o as Tone;

/* podium medal colours and icons, same as /leaderboard */
const MEDALS = [
  { icon: "ic-crown", medal: "#f5b301" },
  { icon: "ic-medal", medal: "#b8b8c8" },
  { icon: "ic-medal", medal: "#c98a52" },
];

function RankRing({ pct }: { pct: number }) {
  const r = 46, len = 2 * Math.PI * r;
  return (
    <svg className="dq-lvl-ring" viewBox="0 0 104 104" aria-hidden="true">
      <defs>
        <linearGradient id="dq-lvl-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fda4af" /><stop offset=".5" stopColor="#a78bfa" /><stop offset="1" stopColor="#38bdf8" />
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
      <g transform="translate(1200 0) scale(-1 1)">
        <circle cx="520" cy="215" r="95" fill="url(#dqSunGlow)" />
        <circle cx="520" cy="215" r="30" fill="#ffe1ab" />
        <path d="M0,240 C120,210 220,170 340,180 C460,190 520,150 640,140 C760,130 860,170 980,160 C1080,152 1150,170 1200,165 L1200,300 L0,300 Z" fill="#5a3a72" opacity={0.55} />
        <path d="M0,260 C90,220 170,170 260,170 C360,170 400,210 470,220 C560,232 620,180 700,160 C790,138 860,190 950,195 C1030,200 1110,170 1200,180 L1200,300 L0,300 Z" fill="#3f2856" opacity={0.8} />
        <path d="M0,300 L0,275 C70,275 90,195 150,170 C210,145 250,135 300,110 C340,90 360,78 390,78 C420,78 450,100 490,130 C540,168 580,195 650,210 C720,225 780,200 840,220 C900,240 960,255 1030,245 C1090,236 1150,255 1200,260 L1200,300 Z" fill="#241a3f" />
      </g>
    </svg>
  );
}

export default function MainScreen() {
  const [data, setData] = useState<Dashboard | null>(null);
  const [board, setBoard] = useState<Leaderboard | null>(null);
  const [events, setEvents] = useState<ArenaEvent[] | null>(null);
  const [certs, setCerts] = useState<Overview | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const now = useNow(30000);

  const load = useCallback(() => {
    setLoading(true);
    setError("");
    fetchDashboard()
      .then(setData)
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
    // Side data: the page still works if any of these fail
    fetchLeaderboard("ctf", "global").then(setBoard).catch(() => setBoard(null));
    fetchEvents().then(setEvents).catch(() => setEvents([]));
    fetchOverview().then(setCerts).catch(() => setCerts(null));
  }, []);

  useEffect(load, [load]);

  const next = useMemo(() => {
    const open = (events || []).filter((e) => e.phase !== "ended");
    return open.length ? featuredEvent(open) : null;
  }, [events]);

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

  const { user, ctf, today, thisWeek } = data;
  const name = user.nickname || "learner";
  const rank = rangeRank(ctf.points);
  const lbRank = board ? board.me?.rank ?? null : ctf.rank;
  const top = board?.entries.slice(0, 3) || [];
  const meIdx = board ? board.entries.findIndex((e) => e.me) : -1;
  const nearby = board && meIdx > 2 ? board.entries.slice(Math.max(3, meIdx - 1), meIdx + 2) : board?.entries.slice(3, 5) || [];
  const leader = Math.max(board?.entries[0]?.value || 0, 1);
  const openEvents = (events || [])
    .filter((e) => e.phase !== "ended" && e.id !== next?.id)
    .sort((a, b) => (a.phase === b.phase ? a.startsAt.localeCompare(b.startsAt) : a.phase === "live" ? -1 : 1))
    .slice(0, 3);
  const myCerts: Certificate[] = certs
    ? [...certs.events]
        .sort((a, b) => b.issuedAt.localeCompare(a.issuedAt))
        .slice(0, 3)
    : [];
  const claimable = (events || []).filter((e) => e.reachedMinScore && !e.certificate);

  return (
    <div data-screen className="dash2">
      <div className="dq-aurora" aria-hidden="true"><i /><i /><i /><i /></div>

      {/* ─── hero: Range rank ─── */}
      <section className="dq-hero">
        <HeroScene />

        <div className="dq-hero-player">
          <div className="dq-lvl">
            <RankRing pct={rank.pct} />
            <UserAvatar avatar={user.avatar} name={name} fallback="mascot" className="dq-lvl-av" />
            <span className="dq-lvl-badge">RANK {rank.level}</span>
          </div>
          <div className="dq-hero-id">
            <div className="dq-hero-eyebrow"><Icon name="ic-term" size={14} />Cyber Range · {rank.title}</div>
            <h1>Welcome back, <span className="grad dq-hero-grad">{name}</span></h1>
            <div className="dq-hero-xp">
              <div className="dq-xpbar"><i style={{ width: `${rank.pct}%` }} /></div>
              <span><b>{ctf.points.toLocaleString()}</b> pts · {rank.next ? `${rank.toNext} pts to ${rank.next.title}` : "Top rank reached"}</span>
            </div>
            <div className="dq-hero-chips">
              <span className="hero-chip"><Icon name="ic-crown" size={14} style={{ stroke: "#ffd28a" }} />{lbRank ? `#${lbRank} on the leaderboard` : "Not ranked yet"}</span>
              <span className="hero-chip"><Icon name="ic-flag" size={14} style={{ stroke: "#ffd28a" }} />{ctf.solved} of {ctf.total} captured</span>
              <Link href="/range" className="hero-chip"><Icon name="ic-play" size={14} style={{ stroke: "#c9f0e6" }} />Open the Cyber Range</Link>
            </div>
          </div>
        </div>

        <div className="dq-hero-side">
          <div className="dq-streak dx-today">
            <div className="dq-streak-top">
              <span className="dq-flame"><Icon name="ic-flag" size={20} /></span>
              <div>
                <b>{today.flags} flag{today.flags === 1 ? "" : "s"} today</b>
                <span>{thisWeek.flags} this week in the Cyber Range</span>
              </div>
            </div>
            <Link href="/range" className="dx-today-btn">{today.flags ? "Capture another" : "Capture a flag"} <Icon name="ic-arrow" size={13} /></Link>
          </div>

          <div className="dq-quests dx-next">
            <div className="dq-quests-h"><Icon name="ic-swords" size={14} />{next ? (next.phase === "live" ? "Live CTF event" : "Next CTF event") : "CTF events"}</div>
            {next ? (
              <>
                <b className="dx-next-title">{next.title}</b>
                <div className="dx-next-when">
                  {next.phase === "live" ? <><span className="dx-live"><i />Live</span>ends in {timeUntil(next.endsAt, now)}</> : <>starts in <b>{timeUntil(next.startsAt, now)}</b> · {formatWhen(next.startsAt)}</>}
                </div>
                {next.registered && next.phase === "live" && (
                  <div className="dx-next-score">{next.myScore} / {next.minScore} pts to certificate</div>
                )}
                <Link href={eventHref(next.id)} className="dq-xp-chip dx-next-btn">
                  {next.registered ? (next.phase === "live" ? "Play now" : "You're registered") : "Register"} <Icon name="ic-arrow" size={12} />
                </Link>
              </>
            ) : (
              <>
                <span className="dx-next-when">No live or upcoming events right now.</span>
                <Link href="/ctf" className="dq-xp-chip dx-next-btn">See past events <Icon name="ic-arrow" size={12} /></Link>
              </>
            )}
          </div>
        </div>
      </section>

      {/* ─── KPIs ─── */}
      <KpiRow data={data} events={events} certs={certs} board={board} />

      <div className="dq-layout">
        <div className="dq-main">
          <DashAnalytics data={data} events={events} />
        </div>

        <aside className="dq-rail">
          {/* leaderboard */}
          <div className="dq-card dq-panel">
            <div className="dq-lb-head">
              <div>
                <div className="eyebrow">Leaderboard</div>
                <h3 className="disp"><span className="grad">Range points</span></h3>
                <span>{board ? `${board.players} ranked` : "Loading…"}</span>
              </div>
              <Link href="/leaderboard" className="gd-link">View all</Link>
            </div>

            {top.length > 0 ? (
              <>
                <div className="dq-podium">
                  {[1, 0, 2].filter((i) => top[i]).map((i) => {
                    const p = top[i];
                    return (
                      <div key={`${p.name}-${i}`} className={`dq-pod r${i + 1}${p.me ? " me" : ""}`} style={v({ "--m": MEDALS[i].medal })}>
                        <UserAvatar avatar={p.avatar} name={p.name} fallback="mascot" className="dq-pod-av" />
                        <b><Link href={profileHref(p.name)} style={{ color: "inherit", textDecoration: "none" }}>{p.name}{p.me && " (you)"}</Link></b>
                        <span className="dq-pod-xp">{p.value.toLocaleString()} pts</span>
                        <div className="dq-pod-step">
                          <Icon name={MEDALS[i].icon} size={18} />
                          <span className="disp">{p.rank}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
                {nearby.length > 0 && (
                  <div className="dq-lb-list">
                    {nearby.map((p) => (
                      <div key={`${p.name}-${p.rank}`} className={`dq-lb-row${p.me ? " me" : ""}`}>
                        <span className="n">{p.rank}</span>
                        <UserAvatar avatar={p.avatar} name={p.name} fallback="mascot" className="dq-lb-av" />
                        <Link href={profileHref(p.name)} className="name" style={{ textDecoration: "none" }}>{p.name}{p.me && " (you)"}</Link>
                        <div className="bar dq-lb-bar"><i className="barfx" style={{ width: `${Math.round((p.value / leader) * 100)}%` }} /></div>
                        <span className="pts">{p.value.toLocaleString()}</span>
                      </div>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <p className="da-empty">{board ? "No one has scored yet. Capture a flag to take the top spot." : "Loading the leaderboard…"}</p>
            )}

            <div className="dq-lb-standing">
              <div><span>Your standing</span><b className="disp">{lbRank ? `#${lbRank}` : "–"}</b></div>
              <p>
                <Icon name="ic-zap" size={12} />
                {!board?.me ? "Capture a flag to join the board" : board.me.toPass ? `${board.me.toPass.gap.toLocaleString()} pts to pass ${board.me.toPass.name}` : "You're at the top"}
              </p>
            </div>
          </div>

          {/* events */}
          <div className="dq-card dq-panel">
            <div className="dq-lb-head">
              <div>
                <div className="eyebrow">CTF Arena</div>
                <h3 className="disp"><span className="grad">Events</span></h3>
              </div>
              <Link href="/ctf" className="gd-link">All events</Link>
            </div>
            {!events ? (
              <p className="da-empty">Loading events…</p>
            ) : openEvents.length === 0 && !next ? (
              <p className="da-empty">No events scheduled right now. Practise in the Cyber Range meanwhile.</p>
            ) : (
              <ul className="dx-events">
                {(openEvents.length ? openEvents : next ? [next] : []).map((e) => (
                  <li key={e.id}>
                    <Link href={eventHref(e.id)}>
                      <span className={`dx-ev-ic ${e.phase}`}><Icon name={e.phase === "live" ? "ic-swords" : "ic-cal"} size={15} /></span>
                      <span className="dx-ev-t">
                        <b>{e.title}</b>
                        <small>{e.phase === "live" ? `Live · ends in ${timeUntil(e.endsAt, now)}` : `Starts in ${timeUntil(e.startsAt, now)}`} · {e.challengeCount} challenges</small>
                      </span>
                      <span className={`dx-ev-tag${e.registered ? " ok" : ""}`}>{e.registered ? "Joined" : "Join"}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* certificates */}
          <div className="dq-card dq-panel">
            <div className="dq-lb-head">
              <div>
                <div className="eyebrow">Certifications</div>
                <h3 className="disp"><span className="grad">Certificates</span></h3>
              </div>
              <Link href="/certificates" className="gd-link">View all</Link>
            </div>
            {claimable.length > 0 && (
              <Link href={eventHref(claimable[0].id)} className="dx-claim">
                <Icon name="ic-award" size={16} />
                <span><b>Certificate ready to claim</b><small>{claimable[0].title}</small></span>
                <Icon name="ic-arrow" size={14} />
              </Link>
            )}
            {myCerts.length > 0 ? (
              <ul className="dx-certs">
                {myCerts.map((c) => (
                  <li key={c.serial}>
                    <span className="dx-cert-seal"><Icon name="ic-award" size={15} /></span>
                    <span className="dx-ev-t">
                      <b>{c.trackTitle}</b>
                      <small>{c.kind === "event" ? "CTF event" : c.level} · {formatIssued(c.issuedAt)}{c.status === "revoked" ? " · revoked" : ""}</small>
                    </span>
                    <Link href={`/verify?serial=${encodeURIComponent(c.serial)}`} className="dx-ev-tag">Verify</Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="da-empty">{certs ? "No certificates yet. Reach an event's certificate score to earn one." : "Loading certificates…"}</p>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
