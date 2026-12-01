"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Icon } from "@/components/Icon";
import { apiFetch } from "@/lib/auth";
import { eventElapsedPct, eventHref, fetchEventBoard, fetchEvents, featuredEvent, formatWhen, type ArenaEvent, type EventBoard } from "@/lib/arena";
import { EventCard, PHASE_BADGE } from "@/components/arena/EventCard";
import { Countdown } from "@/components/arena/Countdown";
import { useNow } from "@/components/arena/useNow";
import { CountUp, Podium, type RankRow } from "@/components/leaderboard/RankParts";
import "@/components/leaderboard/leaderboard.css";
import "@/components/arena/ctf-events.css";

// The CTF Arena (/ctf): limited-time events that admins build from Cyber
// Range challenges (college events, class competitions), each with its own
// scoreboard and certificate (GET /api/ctf/events). The always-open library
// is the Cyber Range (/range).

const STEPS = [
  { icon: "ic-pin", title: "Register", text: "Join an event before or while it runs. College events show only to your college." },
  { icon: "ic-clock", title: "Wait for the start", text: "Challenges stay hidden until the clock hits zero, so everyone starts together." },
  { icon: "ic-flag", title: "Capture flags", text: "Solve challenges for points. Ties go to whoever got there first." },
  { icon: "ic-award", title: "Earn a certificate", text: "Reach the event's certificate score and claim a verifiable PDF." },
];

type Filter = "all" | ArenaEvent["phase"];
const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "live", label: "Live" },
  { id: "upcoming", label: "Upcoming" },
  { id: "ended", label: "Past" },
];
const PHASE_ORDER: Record<ArenaEvent["phase"], number> = { live: 0, upcoming: 1, ended: 2 };

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export default function CtfArenaScreen() {
  const [events, setEvents] = useState<ArenaEvent[] | null>(null);
  const [board, setBoard] = useState<EventBoard | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [loadedAt, setLoadedAt] = useState(0);
  const now = useNow();

  const load = useCallback(async () => {
    setLoadedAt(Date.now());
    try {
      setEvents(await fetchEvents());
      setError("");
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  // Reload once when an event starts or ends while the page is open
  const boundary = events
    ?.flatMap((e) => [e.startsAt, e.endsAt])
    .map((iso) => new Date(iso).getTime())
    .filter((t) => t > loadedAt)
    .sort((a, b) => a - b)[0];
  useEffect(() => {
    if (boundary && boundary <= now) load();
  }, [boundary, now, load]);

  const featured = useMemo(() => (events ? featuredEvent(events) : null), [events]);

  // Featured event's top players (live: refreshed every 20 s)
  const featuredId = featured?.id;
  const featuredPhase = featured?.phase;
  useEffect(() => {
    if (!featuredId || featuredPhase === "upcoming") {
      setBoard(null);
      return;
    }
    let alive = true;
    const pull = () => fetchEventBoard(featuredId).then((b) => { if (alive) setBoard(b); });
    pull();
    const t = featuredPhase === "live" ? setInterval(pull, 20000) : undefined;
    return () => {
      alive = false;
      if (t) clearInterval(t);
    };
  }, [featuredId, featuredPhase]);

  const register = async (event: ArenaEvent) => {
    setBusy(event.id);
    try {
      const r = await apiFetch(`/api/ctf/events/${event.id}/register`, { method: "POST" });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.message || "Could not register.");
      await load();
    } catch (e) {
      setError(e instanceof TypeError ? "Could not reach the server." : (e as Error).message);
    } finally {
      setBusy("");
    }
  };

  const counts = useMemo(() => {
    const c = { all: 0, live: 0, upcoming: 0, ended: 0 } as Record<Filter, number>;
    for (const e of events || []) {
      c.all++;
      c[e.phase]++;
    }
    return c;
  }, [events]);
  const players = (events || []).reduce((n, e) => n + e.participants, 0);

  const list = (events || [])
    .filter((e) => e.id !== featured?.id && (filter === "all" || e.phase === filter))
    .sort((a, b) => PHASE_ORDER[a.phase] - PHASE_ORDER[b.phase] || (a.phase === "ended" ? b.endsAt.localeCompare(a.endsAt) : a.startsAt.localeCompare(b.startsAt)));

  return (
    <div data-screen className="ctf">
      {/* ─── hero ─── */}
      <header className="lb-hero ctf-hero">
        <div className="lb-hero-bg" aria-hidden="true">
          <i className="o1" /><i className="o2" /><i className="o3" />
          <span className="lb-hero-grid" />
          {Array.from({ length: 12 }, (_, i) => (
            <b key={i} style={{ ["--x" as string]: `${(i * 41 + 9) % 100}%`, ["--y" as string]: `${(i * 57 + 13) % 100}%`, ["--t" as string]: `${(i % 5) * 0.6}s` }} />
          ))}
        </div>
        <div className="lb-hero-copy">
          <div className="lb-hero-eyebrow"><Icon name="ic-swords" size={14} /><span>Capture the flag</span></div>
          <h1 className="disp">CTF <span>Arena</span></h1>
          <p>Timed hacking events for colleges and classes. Register, race the clock, climb the live scoreboard and earn a certificate.</p>
          <div className="ctf-hero-cta">
            {featured && featured.phase !== "ended" && (
              <Link href={eventHref(featured.id)} className="btn ctf-btn-glow">
                {featured.phase === "live" ? "Enter the live event" : "See the next event"} <Icon name="ic-arrow" size={16} />
              </Link>
            )}
            <Link href="/leaderboard" className="btn ctf-btn-ghost"><Icon name="ic-crown" size={15} />Leaderboard</Link>
          </div>
        </div>
        <div className="lb-hero-stats">
          <div className={counts.live ? "mine" : ""}>
            <span className="disp">{counts.live ? <><span className="ctf-dot" /> <CountUp value={counts.live} /></> : 0}</span>
            <small>live now</small>
          </div>
          <div><span className="disp"><CountUp value={counts.upcoming} /></span><small>upcoming</small></div>
          <div><span className="disp"><CountUp value={players} /></span><small>players</small></div>
        </div>
      </header>

      {error && <div className="ctf-error" role="alert"><Icon name="ic-x" size={16} />{error}</div>}

      {!events && !error && (
        <div className="ctf-skel" aria-busy="true" aria-label="Loading events">
          <i className="big" />
          <div><i /><i /><i /></div>
        </div>
      )}

      {/* ─── no events ─── */}
      {events && events.length === 0 && (
        <div className="ctf-empty">
          <span className="ctf-empty-ic"><Icon name="ic-cal" size={30} /></span>
          <h3 className="disp">No events scheduled yet</h3>
          <p>When your college or instructor schedules an event, it shows up here with a countdown. Until then, sharpen your skills in the Cyber Range.</p>
          <Link href="/range" className="btn btn-v btn-s">Open the Cyber Range <Icon name="ic-arrow" size={14} /></Link>
        </div>
      )}

      {/* ─── spotlight ─── */}
      {featured && <Spotlight event={featured} board={board} now={now} busy={busy === featured.id} onRegister={register} />}

      {/* ─── all events ─── */}
      {events && events.length > 1 && (
        <section className="ctf-section">
          <div className="ctf-section-head">
            <h2 className="disp">All events</h2>
            <div className="ctf-filters" role="tablist" aria-label="Filter events">
              {FILTERS.map((f) => (
                <button key={f.id} type="button" role="tab" aria-selected={filter === f.id} className={filter === f.id ? "on" : ""} onClick={() => setFilter(f.id)} disabled={f.id !== "all" && counts[f.id] === 0}>
                  {f.id === "live" && counts.live > 0 && <span className="ctf-dot" />}
                  {f.label}
                  <em>{counts[f.id] - (featured && (f.id === "all" || f.id === featured.phase) ? 1 : 0)}</em>
                </button>
              ))}
            </div>
          </div>
          {list.length === 0 ? (
            <p className="ctf-none">No other {filter === "all" ? "" : FILTERS.find((f) => f.id === filter)?.label.toLowerCase() + " "}events.</p>
          ) : (
            <div className="ctf-cards" key={filter}>
              {list.map((e, i) => <EventCard key={e.id} event={e} now={now} busy={busy === e.id} onRegister={register} index={i} />)}
            </div>
          )}
        </section>
      )}

      {/* ─── how it works ─── */}
      <section className="ctf-section">
        <div className="ctf-section-head"><h2 className="disp">How events work</h2></div>
        <ol className="ctf-steps">
          {STEPS.map((step, i) => (
            <li key={step.title} style={{ ["--i" as string]: i }}>
              <span className="ctf-step-ic"><Icon name={step.icon} size={20} /><em>{i + 1}</em></span>
              <b className="disp">{step.title}</b>
              <p>{step.text}</p>
            </li>
          ))}
        </ol>
        <Link href="/range" className="ctf-practise"><Icon name="ic-target" size={15} />Practise first in the Cyber Range <Icon name="ic-arrow" size={14} /></Link>
      </section>
    </div>
  );
}

/** The live (or next) event, front and centre */
function Spotlight({ event, board, now, busy, onRegister }: { event: ArenaEvent; board: EventBoard | null; now: number; busy: boolean; onRegister: (e: ArenaEvent) => void }) {
  const rows: RankRow[] = (board?.entries || []).slice(0, 5).map((e) => ({
    rank: e.rank, name: e.name, avatar: e.avatar, value: e.score, me: e.isMe, detail: plural(e.solves, "solve"),
  }));
  const certPct = event.minScore > 0 ? Math.min(100, (event.myScore / event.minScore) * 100) : event.reachedMinScore ? 100 : 0;

  return (
    <section className={`ctf-spot ${event.phase}`}>
      <div className="ctf-spot-main">
        <div className="ctf-spot-tags">
          <span className={`ec-phase ${event.phase}`}>
            {event.phase === "live" ? <span className="ctf-dot" /> : <Icon name={event.phase === "upcoming" ? "ic-cal" : "ic-check"} size={12} />}
            {event.phase === "live" ? "Live now" : event.phase === "upcoming" ? "Next event" : "Latest results"}
          </span>
          {event.collegeOnly && <span className="ctf-tag"><Icon name="ic-shield" size={12} />Your college</span>}
          {event.registered && <span className="ctf-tag ok"><Icon name="ic-check" size={12} />Registered</span>}
        </div>
        <h2 className="disp">{event.title}</h2>
        <div className="ctf-spot-when"><Icon name="ic-cal" size={14} />{formatWhen(event.startsAt)} → {formatWhen(event.endsAt)}</div>

        {event.phase !== "ended" ? (
          <div className="ctf-spot-cd">
            <div className="eyebrow">{event.phase === "live" ? "Ends in" : "Starts in"}</div>
            <Countdown to={event.phase === "live" ? event.endsAt : event.startsAt} now={now} tone={event.phase === "live" ? "violet" : "soft"} />
            {event.phase === "live" && (
              <div className="ctf-spot-elapsed"><i style={{ width: `${eventElapsedPct(event, now)}%` }} /></div>
            )}
          </div>
        ) : (
          <div className="ctf-spot-ended"><Icon name="ic-flag" size={16} />Finished {formatWhen(event.endsAt)} · {PHASE_BADGE.ended.label}</div>
        )}

        <div className="ctf-spot-stats">
          <div><b className="disp"><CountUp value={event.challengeCount} /></b><span>challenges</span></div>
          <div><b className="disp"><CountUp value={event.participants} /></b><span>players</span></div>
          <div><b className="disp"><CountUp value={event.minScore} /></b><span>pts for certificate</span></div>
        </div>

        {event.registered && event.phase !== "upcoming" && (
          <div className="ctf-spot-me">
            <div><span>Your score</span><b className="disp">{event.myScore} pts</b></div>
            <div className="ec-bar"><i className={event.reachedMinScore ? "done" : ""} style={{ width: `${Math.max(certPct, 2)}%` }} /></div>
            <small>{event.reachedMinScore ? "Certificate score reached" : `${Math.max(0, event.minScore - event.myScore)} pts to your certificate`} · {event.mySolves} solved</small>
          </div>
        )}

        <div className="ctf-spot-actions">
          {!event.registered && event.phase !== "ended" && (
            <button type="button" className="btn ctf-btn-glow" disabled={busy} onClick={() => onRegister(event)}>
              {busy ? "Registering…" : "Register now"} <Icon name="ic-arrow" size={16} />
            </button>
          )}
          <Link href={eventHref(event.id)} className={`btn ${event.registered && event.phase === "live" ? "ctf-btn-glow" : "ctf-btn-ghost"}`}>
            {event.phase === "live" && event.registered ? "Play now" : event.phase === "ended" ? "Full results" : "Event details"} <Icon name="ic-arrow" size={15} />
          </Link>
        </div>
      </div>

      <div className="ctf-spot-board">
        <div className="ctf-spot-board-h">
          <span className="eyebrow">{event.phase === "ended" ? "Final standings" : "Live scoreboard"}</span>
          {event.phase === "live" && <span className="ctf-live"><span className="ctf-dot" />Live</span>}
        </div>
        {event.phase === "upcoming" ? (
          <div className="ctf-spot-wait">
            <span className="ctf-lock"><Icon name="ic-lock" size={26} /></span>
            <b>Challenges are locked</b>
            <span>{plural(event.challengeCount, "challenge")} unlock the moment the event starts. {event.registered ? "You're in — see you at the start." : "Register now so you're ready."}</span>
          </div>
        ) : rows.length === 0 ? (
          <div className="ctf-spot-wait">
            <span className="ctf-lock"><Icon name="ic-flag" size={26} /></span>
            <b>{board ? "No flags captured yet" : "Loading…"}</b>
            {board && <span>The first solve takes the top spot.</span>}
          </div>
        ) : (
          <>
            <Podium rows={rows} unit="pts" compact animKey={event.id} />
            {rows.slice(3).map((e) => (
              <div key={e.rank} className={`ctf-spot-row${e.me ? " me" : ""}`}>
                <span>{e.rank}</span><b>{e.name}{e.me ? " (you)" : ""}</b><em>{e.value} pts</em>
              </div>
            ))}
            {board?.me && board.me.rank > 5 && (
              <div className="ctf-spot-row me"><span>{board.me.rank}</span><b>You</b><em>{board.me.score} pts</em></div>
            )}
            <Link href={eventHref(event.id)} className="ctf-spot-more">Full scoreboard <Icon name="ic-arrow" size={13} /></Link>
          </>
        )}
      </div>
    </section>
  );
}
