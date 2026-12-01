"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Icon } from "@/components/Icon";
import { fetchLeaderboard, type Leaderboard } from "@/lib/leaderboard";
import { eventHref, fetchEventBoard, fetchEvents, featuredEvent, timeUntil, type ArenaEvent, type EventBoard } from "@/lib/arena";
import { useNow } from "@/components/arena/useNow";
import { CountUp, Podium, RankList, type RankRow } from "@/components/leaderboard/RankParts";
import "@/components/dashboard/dash.css";
import "@/components/leaderboard/leaderboard.css";

type Tab = "xp" | "ctf" | "event";

const TABS: { id: Tab; icon: string; label: string }[] = [
  { id: "xp", icon: "ic-zap", label: "XP" },
  { id: "ctf", icon: "ic-flag", label: "Range points" },
  { id: "event", icon: "ic-swords", label: "CTF events" },
];

const RANKED: Record<Tab, string> = {
  xp: "Ranked by total XP",
  ctf: "Ranked by Cyber Range points · ties go to whoever got there first",
  event: "Ranked by event points · ties go to whoever got there first",
};

const fmt = (n: number) => n.toLocaleString();
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export default function LeaderboardScreen() {
  const [tab, setTab] = useState<Tab>("xp");
  const [scope, setScope] = useState("global");
  const [data, setData] = useState<Leaderboard | null>(null);
  const [events, setEvents] = useState<ArenaEvent[] | null>(null);
  const [eventId, setEventId] = useState("");
  const [eventBoard, setEventBoard] = useState<EventBoard | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [retry, setRetry] = useState(0);
  const now = useNow();

  // XP / Range boards (the Range board also feeds "Your totals" on the events tab)
  const loadBoard = useCallback(() => {
    const board = tab === "event" ? "ctf" : tab;
    setLoading(true);
    setError("");
    fetchLeaderboard(board, tab === "event" ? "global" : scope)
      .then((d) => {
        setData(d);
        if (tab !== "event" && d.scope !== scope) setScope(d.scope);
      })
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  }, [tab, scope]);
  useEffect(loadBoard, [loadBoard]);

  // Event list, the first time the events tab opens
  useEffect(() => {
    if (tab !== "event" || events) return;
    fetchEvents()
      .then((list) => {
        setEvents(list);
        const started = list.filter((e) => e.phase !== "upcoming");
        const pick = featuredEvent(started);
        if (pick) setEventId(pick.id);
      })
      .catch((e: Error) => setError(e.message));
  }, [tab, events, retry]);

  // The chosen event's scoreboard, refreshed every 20 s while it's live
  const event = events?.find((e) => e.id === eventId) || null;
  const eventPhase = event?.phase;
  useEffect(() => {
    if (tab !== "event" || !eventId) return;
    let alive = true;
    const pull = () => fetchEventBoard(eventId).then((b) => { if (alive) setEventBoard(b || { entries: [], me: null }); });
    setEventBoard(null);
    pull();
    const t = eventPhase === "live" ? setInterval(pull, 20000) : undefined;
    return () => {
      alive = false;
      if (t) clearInterval(t);
    };
  }, [tab, eventId, eventPhase]);

  // One row shape for every board
  const rows: RankRow[] = useMemo(() => {
    if (tab === "event") {
      return (eventBoard?.entries || []).map((e) => ({
        rank: e.rank, name: e.name, avatar: e.avatar, value: e.score, me: e.isMe, detail: plural(e.solves, "solve"),
      }));
    }
    return (data?.entries || []).map((e) => ({
      rank: e.rank, name: e.name, avatar: e.avatar, value: e.value, me: e.me,
      detail: tab === "xp" ? `LV ${e.level} · ${e.title}` : plural(e.solves || 0, "solve"),
    }));
  }, [tab, data, eventBoard]);

  const unit = tab === "xp" ? "XP" : "pts";
  const leader = rows[0]?.value || 0;
  const animKey = `${tab}-${scope}-${eventId}`;
  const scopeLabel = data?.scopes.find((s) => s.id === scope)?.label || "Global";
  const players = tab === "event" ? event?.participants ?? 0 : data?.players ?? 0;
  const myRank = tab === "event" ? eventBoard?.me?.rank : data?.me?.rank;
  const myValue = tab === "event" ? eventBoard?.me?.score : data?.me?.value;
  const boardEvents = (events || []).filter((e) => e.phase !== "upcoming");

  const switchTab = (t: Tab) => {
    if (t === tab) return;
    setData(null);
    setError("");
    setTab(t);
  };

  const ready = tab === "event" ? Boolean(data && events) : Boolean(data);

  return (
    <div data-screen className="lb">
      {/* ─── hero ─── */}
      <header className="lb-hero">
        <div className="lb-hero-bg" aria-hidden="true">
          <i className="o1" /><i className="o2" /><i className="o3" />
          <span className="lb-hero-grid" />
          {Array.from({ length: 14 }, (_, i) => (
            <b key={i} style={{ ["--x" as string]: `${(i * 37 + 7) % 100}%`, ["--y" as string]: `${(i * 53 + 11) % 100}%`, ["--t" as string]: `${(i % 5) * 0.7}s` }} />
          ))}
        </div>
        <div className="lb-hero-copy">
          <div className="lb-hero-eyebrow">
            <Icon name="ic-crown" size={14} />
            <span>{tab === "event" ? event?.title || "CTF Arena events" : scope === "global" ? "All learners" : scopeLabel}</span>
            {tab === "event" && event?.phase === "live" && <span className="lb-live"><i />Live</span>}
          </div>
          <h1 className="disp">Leader<span>board</span></h1>
          <p>{RANKED[tab]}</p>
        </div>
        <div className="lb-hero-stats">
          <div><span className="disp"><CountUp value={players} /></span><small>{tab === "event" ? "players" : "ranked"}</small></div>
          <div><span className="disp"><CountUp value={leader} /></span><small>top {unit}</small></div>
          <div className="mine"><span className="disp">{myRank ? <>#<CountUp value={myRank} /></> : "–"}</span><small>your rank</small></div>
        </div>
      </header>

      {/* ─── controls ─── */}
      <div className="lb-controls">
        <div className="lb-seg" role="tablist" aria-label="Board" style={{ ["--n" as string]: TABS.findIndex((t) => t.id === tab) }}>
          <span className="lb-seg-pill" aria-hidden="true" />
          {TABS.map((t) => (
            <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} className={tab === t.id ? "on" : ""} onClick={() => switchTab(t.id)}>
              <Icon name={t.icon} size={14} />
              {t.label}
            </button>
          ))}
        </div>

        {tab !== "event" && data && data.scopes.length > 1 && (
          <div className="lb-scopes" role="tablist" aria-label="Who to compare with">
            {data.scopes.map((s) => (
              <button key={s.id} type="button" role="tab" aria-selected={scope === s.id} className={scope === s.id ? "on" : ""} onClick={() => setScope(s.id)}>
                <Icon name={s.id === "global" ? "ic-globe" : "ic-users"} size={13} />
                {s.label}
              </button>
            ))}
          </div>
        )}

        {tab === "event" && boardEvents.length > 0 && (
          <div className="lb-scopes" role="tablist" aria-label="Event">
            {boardEvents.map((e) => (
              <button key={e.id} type="button" role="tab" aria-selected={eventId === e.id} className={eventId === e.id ? "on" : ""} onClick={() => setEventId(e.id)}>
                {e.phase === "live" ? <span className="lb-dot" /> : <Icon name="ic-flag" size={13} />}
                {e.title}
              </button>
            ))}
          </div>
        )}
      </div>

      {!ready ? (
        error ? (
          <div className="dq-card dq-panel dq-state" role="alert">
            <Icon name="ic-x" size={18} />
            <div><b>Couldn&apos;t load the leaderboard</b><span>{error}</span></div>
            <button type="button" className="btn btn-v btn-s" onClick={() => { loadBoard(); setRetry((n) => n + 1); }} disabled={loading}>{loading ? "Retrying…" : "Try again"}</button>
          </div>
        ) : (
          <Skeleton />
        )
      ) : (
        <div className={`lb-grid${loading ? " lb-loading" : ""}`}>
          <div className="lb-main">
            {tab === "event" && boardEvents.length === 0 ? (
              <div className="glass lb-empty">
                <span className="lb-empty-ic"><Icon name="ic-swords" size={26} /></span>
                <b>No event scoreboards yet</b>
                <span>Scoreboards appear here once a CTF Arena event goes live.</span>
                <Link href="/ctf" className="btn btn-v btn-s">Open the CTF Arena</Link>
              </div>
            ) : tab === "event" && !eventBoard ? (
              <Skeleton />
            ) : rows.length === 0 ? (
              <div className="glass lb-empty">
                <span className="lb-empty-ic"><Icon name={tab === "xp" ? "ic-zap" : "ic-flag"} size={26} /></span>
                <b>No one on this board yet</b>
                <span>{tab === "event" ? "Be the first to capture a flag in this event." : tab === "xp" ? "Earn XP to take the first spot." : "Capture a flag in the Cyber Range to score the first points."}</span>
                <Link href={tab === "event" && event ? eventHref(event.id) : "/range"} className="btn btn-v btn-s">{tab === "event" ? "Go to the event" : "Open the Cyber Range"}</Link>
              </div>
            ) : (
              <>
                <Podium rows={rows} unit={unit} animKey={animKey} />
                {rows.length > 3 && (
                  <RankList rows={rows.slice(3)} unit={unit} leader={leader} animKey={animKey} gapBeforeLast={rows.length > 50} />
                )}
              </>
            )}
          </div>

          <aside className="lb-rail">
            {/* standing */}
            <div className="card lb-card">
              <div className="eyebrow">Your standing</div>
              {myRank && myValue !== undefined ? (
                <div className="lb-stand-row">
                  <StandRing pct={players > 1 ? Math.round(((players - myRank) / (players - 1)) * 100) : 100} rank={myRank} />
                  <div>
                    <div className="lb-stand-val disp">{fmt(myValue)} {unit}</div>
                    <div className="lb-sub">of {fmt(players)} {tab === "event" ? "players" : "ranked"}</div>
                    {tab !== "event" && data?.me?.toPass && <div className="lb-sub">{fmt(data.me.toPass.gap)} to pass <b>{data.me.toPass.name}</b></div>}
                    {tab !== "event" && data?.me && !data.me.toPass && <div className="lb-sub lb-top">Top of this board</div>}
                    {tab === "event" && myRank === 1 && <div className="lb-sub lb-top">Leading the event</div>}
                  </div>
                </div>
              ) : (
                <>
                  <div className="disp lb-standing">–</div>
                  <div className="lb-sub">
                    {tab === "event" ? (event?.registered ? "Solve a challenge to get on the board." : "Register for the event to compete.") : tab === "xp" ? "Earn XP to join this board." : "Capture a flag in the Cyber Range to join this board."}
                  </div>
                </>
              )}
              {tab !== "event" && data?.me?.toTop10 != null && <div className="lb-chip"><Icon name="ic-target" size={13} />{fmt(data.me.toTop10)} {unit} to reach the top 10</div>}
            </div>

            {/* the chosen event, on the events tab */}
            {tab === "event" && event && (
              <div className="card lb-card lb-ev">
                <div className="eyebrow">{event.phase === "live" ? "Ends in" : "Event"}</div>
                <div className={`disp lb-ev-time${event.phase === "live" ? " live" : ""}`}>{event.phase === "live" ? timeUntil(event.endsAt, now) : "Ended"}</div>
                <div className="lb-ev-chips">
                  <span><Icon name="ic-flag" size={13} />{plural(event.challengeCount, "challenge")}</span>
                  <span><Icon name="ic-award" size={13} />Certificate at {event.minScore}</span>
                </div>
                {event.registered && (
                  <>
                    <div className="lb-mini"><i style={{ width: `${event.minScore ? Math.min(100, (event.myScore / event.minScore) * 100) : 100}%` }} /></div>
                    <div className="lb-sub">{event.reachedMinScore ? "Certificate score reached" : `${Math.max(0, event.minScore - event.myScore)} pts to your certificate`}</div>
                  </>
                )}
                <Link href={eventHref(event.id)} className="btn btn-v btn-s lb-ev-btn">
                  {event.phase === "live" && event.registered ? "Play the event" : "Open the event"} <Icon name="ic-arrow" size={14} />
                </Link>
              </div>
            )}

            {data && (
              <div className="card lb-card">
                <div className="eyebrow">Your totals</div>
                <div className="lb-total">
                  <span className="lb-total-ic xp"><Icon name="ic-zap" size={16} /></span>
                  <div>
                    <b><CountUp value={data.mine.xp} /> XP</b>
                    <span>Level {data.mine.level} · {data.mine.title}</span>
                    <div className="lb-mini"><i style={{ width: `${Math.max(data.mine.levelPct, 2)}%` }} /></div>
                  </div>
                </div>
                <div className="lb-total">
                  <span className="lb-total-ic ctf"><Icon name="ic-flag" size={16} /></span>
                  <div>
                    <b><CountUp value={data.mine.ctfPoints} /> pts</b>
                    <span>{plural(data.mine.ctfSolves, "challenge")} solved in the Cyber Range</span>
                  </div>
                </div>
                <div className="lb-total">
                  <span className="lb-total-ic fire"><Icon name="ic-flame" size={16} /></span>
                  <div>
                    <b>{data.mine.streak.current > 0 ? `${data.mine.streak.current}-day streak` : "No streak yet"}</b>
                    <span>{data.mine.streak.activeToday ? "Done for today" : "Play today to keep it going"}{data.mine.streak.best > 0 ? ` · best ${data.mine.streak.best}` : ""}</span>
                  </div>
                </div>
              </div>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}

function Skeleton() {
  return (
    <div className="lb-skel" aria-busy="true" aria-label="Loading the leaderboard">
      <div className="lb-skel-pod"><i /><i /><i /></div>
      {Array.from({ length: 5 }, (_, i) => <div key={i} className="lb-skel-row" />)}
    </div>
  );
}

/** Ring showing how far up the board you are (full = first) */
function StandRing({ pct, rank }: { pct: number; rank: number }) {
  const r = 30;
  const c = 2 * Math.PI * r;
  return (
    <div className="lb-ring">
      <svg viewBox="0 0 72 72" aria-hidden="true">
        <circle cx="36" cy="36" r={r} className="track" />
        <circle cx="36" cy="36" r={r} className="fill" style={{ strokeDasharray: c, ["--off" as string]: c * (1 - pct / 100), ["--c" as string]: c }} />
      </svg>
      <span className="disp">#{rank}</span>
    </div>
  );
}
