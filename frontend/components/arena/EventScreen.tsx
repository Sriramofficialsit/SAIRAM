"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { Icon } from "@/components/Icon";
import { UserAvatar } from "@/components/UserAvatar";
import { apiFetch } from "@/lib/auth";
import {
  CATEGORY_LABEL, CATEGORY_STYLE, DIFFICULTY_LABEL, challengeHref, countdownParts, eventElapsedPct, fetchEventBoard, formatWhen,
  type ArenaEventDetail, type ChallengeSummary, type EventBoard,
} from "@/lib/arena";
import { claimEventCertificate, downloadCertificatePdf } from "@/lib/certificates";
import { fetchProfileSettings } from "@/lib/profile";
import { CountUp } from "@/components/leaderboard/RankParts";
import { Markdown } from "./Markdown";
import { useNow } from "./useNow";
import "@/components/leaderboard/leaderboard.css";
import "./event.css";

// /ctf/event?id=<id>: one CTF Arena event (light theme, event.css). Its
// challenges (with the player's event progress) appear once it starts; the
// scoreboard is the event's own (GET /api/ctf/events/:id and /scoreboard),
// refreshed every 20 s while live.

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const DIFF_LEVEL: Record<string, number> = { easy: 1, medium: 2, hard: 3, insane: 4 };

function ago(iso: string | null, now: number) {
  if (!iso) return "";
  const s = Math.max(0, Math.floor((now - new Date(iso).getTime()) / 1000));
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

/* ───────────── countdown rings ───────────── */
function RingClock({ to, now, live }: { to: string; now: number; live: boolean }) {
  const { d, h, m, s } = countdownParts(to, now);
  const units = [
    { v: d, max: Math.max(d, 7), label: "days" },
    { v: h, max: 24, label: "hours" },
    { v: m, max: 60, label: "min" },
    { v: s, max: 60, label: "sec" },
  ];
  const r = 30;
  const c = 2 * Math.PI * r;
  return (
    <div className={`ev-rings${live ? " live" : ""}`} role="timer" aria-label={`${d} days ${h} hours ${m} minutes ${s} seconds`}>
      {units.map((u) => (
        <div key={u.label} className="ev-ring">
          <svg viewBox="0 0 72 72" aria-hidden="true">
            <circle cx="36" cy="36" r={r} className="t" />
            <circle cx="36" cy="36" r={r} className="f" style={{ strokeDasharray: c, strokeDashoffset: c * (1 - u.v / u.max) }} />
          </svg>
          <b key={u.v} className="disp">{String(u.v).padStart(2, "0")}</b>
          <small>{u.label}</small>
        </div>
      ))}
    </div>
  );
}

/* ───────────── challenge card ───────────── */
function ChallengeCard({ c, event, index }: { c: ChallengeSummary; event: ArenaEventDetail; index: number }) {
  const p = c.progress;
  const solved = p?.status === "solved";
  const canPlay = event.registered && event.phase !== "upcoming";
  const style = CATEGORY_STYLE[c.category] || CATEGORY_STYLE.misc;
  const level = DIFF_LEVEL[c.difficulty] || 1;

  // Spotlight that follows the cursor
  const onMove = (e: React.MouseEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty("--mx", `${e.clientX - r.left}px`);
    e.currentTarget.style.setProperty("--my", `${e.clientY - r.top}px`);
  };

  const body = (
    <>
      <span className="ev-ch-spot" aria-hidden="true" />
      <div className="ev-ch-top">
        <span className="ev-ch-ic"><Icon name={style.icon} size={20} /></span>
        <div className="ev-ch-pts">
          <b className="disp">{c.points}</b>
          <small>pts</small>
        </div>
      </div>
      <div className="ev-ch-cat">{CATEGORY_LABEL[c.category] || c.category}</div>
      <h3 className="disp">{c.title}</h3>
      <p>{c.summary}</p>
      <div className="ev-ch-foot">
        <span className={`ev-diff d${level}`} title={DIFFICULTY_LABEL[c.difficulty] || c.difficulty}>
          {[1, 2, 3, 4].map((n) => <i key={n} className={n <= level ? "on" : ""} />)}
          <em>{DIFFICULTY_LABEL[c.difficulty] || c.difficulty}</em>
        </span>
        <span className="ev-ch-solves"><Icon name="ic-users" size={13} />{c.solves}</span>
      </div>
      <div className={`ev-ch-cta${solved ? " done" : p ? " going" : ""}`}>
        {!canPlay ? (
          <><Icon name="ic-lock" size={14} />{event.phase === "upcoming" ? "Unlocks at start" : "Register to play"}</>
        ) : solved ? (
          <><Icon name="ic-check" size={14} />Captured · {p?.score ?? 0} pts</>
        ) : p ? (
          <><Icon name="ic-play" size={14} />Resume{p.hintsRevealed ? ` · ${plural(p.hintsRevealed, "hint")}` : ""}</>
        ) : event.phase === "ended" ? (
          <><Icon name="ic-eye" size={14} />View challenge</>
        ) : (
          <><Icon name="ic-target" size={14} />Start challenge</>
        )}
        {canPlay && <Icon name="ic-arrow" size={15} />}
      </div>
      {solved && <span className="ev-ch-stamp" aria-hidden="true"><Icon name="ic-flag" size={15} /></span>}
    </>
  );

  const cls = `ev-ch${solved ? " solved" : ""}${!canPlay ? " locked" : ""}`;
  const st = { ["--c" as string]: style.color, ["--i" as string]: Math.min(index, 12) };
  return canPlay ? (
    <Link href={challengeHref(c.slug, event.id)} className={cls} style={st} onMouseMove={onMove}>{body}</Link>
  ) : (
    <article className={cls} style={st} onMouseMove={onMove}>{body}</article>
  );
}

/* ───────────── certificate ───────────── */
function EventCertificate({ event, onClaimed }: { event: ArenaEventDetail; onClaimed: () => void }) {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const cert = event.certificate;

  // Start from the name saved for certificates (Settings → Public profile)
  const needsName = !cert && event.reachedMinScore;
  useEffect(() => {
    if (!needsName) return;
    fetchProfileSettings()
      .then((p) => setName((current) => current || p.certificateName || ""))
      .catch(() => {});
  }, [needsName]);

  const claim = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) { setError("Enter the name to print on your certificate."); return; }
    setBusy(true);
    setError("");
    try {
      await claimEventCertificate(event.id, name);
      onClaimed();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const download = async () => {
    if (!cert) return;
    setBusy(true);
    setError("");
    try {
      await downloadCertificatePdf(cert.serial);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (cert) {
    return (
      <div className="ev-panel ev-cert">
        <div className="ev-panel-h"><span><Icon name="ic-award" size={15} />Your certificate</span></div>
        {cert.status === "revoked" ? (
          <p className="ev-err">This certificate was revoked.</p>
        ) : (
          <>
            <div className="ev-cert-card">
              <span className="ev-cert-seal"><Icon name="ic-award" size={22} /></span>
              <div>
                <div className="mono">{cert.serial}</div>
                <small>Issued to {cert.holderName}</small>
              </div>
            </div>
            <div className="ev-cert-btns">
              <button type="button" className="ev-btn primary" onClick={download} disabled={busy}><Icon name="ic-download" size={14} />{busy ? "Preparing…" : "Download PDF"}</button>
              <Link className="ev-btn" href={`/verify?serial=${encodeURIComponent(cert.serial)}`}>Verify</Link>
            </div>
          </>
        )}
        {error && <p role="alert" className="ev-err">{error}</p>}
      </div>
    );
  }

  if (!event.reachedMinScore) return null;

  return (
    <form onSubmit={claim} className="ev-panel ev-cert won">
      <div className="ev-confetti" aria-hidden="true">{Array.from({ length: 14 }, (_, i) => <i key={i} style={{ ["--i" as string]: i }} />)}</div>
      <div className="ev-cert-won"><Icon name="ic-award" size={20} />Certificate unlocked!</div>
      <label>
        Name on the certificate
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} required placeholder="Your full name" />
      </label>
      <span className="ev-hint">Printed exactly as typed and can&apos;t be changed later.</span>
      <button type="submit" className="ev-btn primary" disabled={busy || !name.trim()}>{busy ? "Issuing…" : "Claim my certificate"}</button>
      {error && <p role="alert" className="ev-err">{error}</p>}
    </form>
  );
}

/* ───────────── page ───────────── */
export default function EventScreen() {
  const id = useSearchParams().get("id") || "";
  const [event, setEvent] = useState<ArenaEventDetail | null>(null);
  const [board, setBoard] = useState<EventBoard | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [loadedAt, setLoadedAt] = useState(0);
  const [cat, setCat] = useState("all");
  const [hideSolved, setHideSolved] = useState(false);
  const [moves, setMoves] = useState<Record<string, number>>({});
  const prevRanks = useRef<Map<string, number> | null>(null);
  const now = useNow();

  // Scoreboard, remembering who moved up or down since the last refresh
  const applyBoard = useCallback((b: EventBoard | null) => {
    if (!b) return;
    const prev = prevRanks.current;
    if (prev) {
      const changed: Record<string, number> = {};
      for (const e of b.entries) {
        const before = prev.get(e.name);
        if (before !== undefined && before !== e.rank) changed[e.name] = before - e.rank;
        if (before === undefined && prev.size > 0) changed[e.name] = 99; // new on the board
      }
      setMoves(changed);
    }
    prevRanks.current = new Map(b.entries.map((e) => [e.name, e.rank]));
    setBoard(b);
  }, []);

  const load = useCallback(async () => {
    if (!id) return setError("No event selected.");
    setLoadedAt(Date.now());
    try {
      const [er, b] = await Promise.all([apiFetch(`/api/ctf/events/${id}`), fetchEventBoard(id)]);
      const ed = await er.json().catch(() => ({}));
      if (er.status === 401) throw new Error("Sign in to see this event.");
      if (er.status === 404) throw new Error("This event doesn't exist, or isn't open to you.");
      if (!er.ok) throw new Error(ed.message || "Could not load the event.");
      setEvent(ed);
      applyBoard(b);
      setError("");
    } catch (e) {
      setError(e instanceof TypeError ? "Could not reach the server." : (e as Error).message);
    }
  }, [id, applyBoard]);

  useEffect(() => { load(); }, [load]);

  // Reload when the event starts or ends while open; refresh the scoreboard every 20 s while live
  const boundary = event ? [event.startsAt, event.endsAt].map((iso) => new Date(iso).getTime()).filter((t) => t > loadedAt).sort((a, b) => a - b)[0] : undefined;
  useEffect(() => {
    if (boundary && boundary <= now) load();
  }, [boundary, now, load]);
  useEffect(() => {
    if (event?.phase !== "live") return;
    const t = setInterval(() => { fetchEventBoard(id).then(applyBoard); }, 20000);
    return () => clearInterval(t);
  }, [event?.phase, id, applyBoard]);
  // Rank arrows fade after a few seconds
  useEffect(() => {
    if (!Object.keys(moves).length) return;
    const t = setTimeout(() => setMoves({}), 6000);
    return () => clearTimeout(t);
  }, [moves]);

  const register = async () => {
    setBusy(true);
    try {
      const r = await apiFetch(`/api/ctf/events/${id}/register`, { method: "POST" });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.message || "Could not register.");
      await load();
    } catch (e) {
      setError(e instanceof TypeError ? "Could not reach the server." : (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const challenges = useMemo(() => event?.challenges || [], [event]);
  const categories = useMemo(() => {
    const m = new Map<string, number>();
    for (const c of challenges) m.set(c.category, (m.get(c.category) || 0) + 1);
    return [...m.entries()];
  }, [challenges]);
  const solvedCount = challenges.filter((c) => c.progress?.status === "solved").length;
  const shown = challenges.filter((c) => (cat === "all" || c.category === cat) && !(hideSolved && c.progress?.status === "solved"));
  const activity = useMemo(
    () => [...(board?.entries || [])].filter((e) => e.lastSolveAt).sort((a, b) => (b.lastSolveAt || "").localeCompare(a.lastSolveAt || "")).slice(0, 5),
    [board],
  );

  const certPct = event && event.minScore > 0 ? Math.min(100, Math.round((event.myScore / event.minScore) * 100)) : event?.reachedMinScore ? 100 : 0;
  const elapsed = event ? eventElapsedPct(event, now) : 0;
  const leader = board?.entries[0]?.score || 1;

  return (
    <AppShell>
      <div data-screen className="ev">
        <div className="ev-bg" aria-hidden="true"><i className="a" /><i className="b" /><i className="c" /><span className="ev-noise" /></div>

        <nav className="ev-crumb" aria-label="Breadcrumb">
          <Link href="/ctf"><Icon name="ic-arrow-l" size={14} />CTF Arena</Link>
          <span>/</span>
          <b>{event?.title || "Event"}</b>
        </nav>

        {error && <div className="ev-alert" role="alert"><Icon name="ic-x" size={16} />{error}</div>}
        {!event && !error && (
          <div className="ev-skel" aria-busy="true" aria-label="Loading the event"><i className="h" /><div><i /><i /><i /><i /></div><div><i className="t" /><i className="t" /></div></div>
        )}

        {event && (
          <>
            {/* ─── hero ─── */}
            <header className={`ev-hero ${event.phase}`}>
              <div className="ev-hero-grid" aria-hidden="true" />
              <div className="ev-hero-l">
                <div className="ev-tags">
                  <span className={`ev-phase ${event.phase}`}>
                    {event.phase === "live" ? <span className="ev-dot" /> : <Icon name={event.phase === "upcoming" ? "ic-cal" : "ic-check"} size={12} />}
                    {event.phase === "live" ? "Live now" : event.phase === "upcoming" ? "Starting soon" : "Ended"}
                  </span>
                  <span className="ev-tag"><Icon name={event.collegeOnly ? "ic-shield" : "ic-globe"} size={12} />{event.collegeOnly ? "Your college" : "Open to all"}</span>
                  {event.registered && <span className="ev-tag ok"><Icon name="ic-check" size={12} />Registered</span>}
                </div>
                <h1 className="disp" data-text={event.title}>{event.title}</h1>
                <div className="ev-brief">
                  {event.description
                    ? <Markdown text={event.description} />
                    : <p>{plural(event.challengeCount, "challenge")} worth {event.totalPoints} points. Capture flags, climb the live scoreboard and score {event.minScore} to earn your certificate.</p>}
                </div>
                <div className="ev-meta">
                  <span><Icon name="ic-cal" size={14} />{formatWhen(event.startsAt)}</span>
                  <span className="arrow">→</span>
                  <span>{formatWhen(event.endsAt)}</span>
                  <span className="sep" />
                  <span><Icon name="ic-users" size={14} /><CountUp value={event.participants} /> registered</span>
                </div>
                {!event.registered && event.phase !== "ended" && (
                  <button type="button" className="ev-btn primary big" disabled={busy} onClick={register}>
                    <Icon name="ic-zap" size={16} />{busy ? "Registering…" : "Join this event"}<Icon name="ic-arrow" size={16} />
                  </button>
                )}
              </div>

              <div className="ev-hero-r">
                {event.phase === "ended" ? (
                  <div className="ev-over">
                    <span className="ev-over-ic"><Icon name="ic-flag" size={30} /></span>
                    <b className="disp">Event over</b>
                    <small>Final standings are locked in</small>
                  </div>
                ) : (
                  <>
                    <div className="ev-clock-h">{event.phase === "live" ? "Time remaining" : "Starts in"}</div>
                    <RingClock to={event.phase === "live" ? event.endsAt : event.startsAt} now={now} live={event.phase === "live"} />
                  </>
                )}
                <div className="ev-line">
                  <div className="ev-line-bar"><i style={{ width: `${event.phase === "upcoming" ? 0 : elapsed}%` }} />{event.phase === "live" && <b style={{ left: `${elapsed}%` }} />}</div>
                  <div className="ev-line-l"><span>Start</span><span>{event.phase === "live" ? `${Math.round(elapsed)}% elapsed` : ""}</span><span>End</span></div>
                </div>
              </div>
            </header>

            {/* ─── stats ─── */}
            {event.registered && (
              <section className="ev-stats">
                <div className="ev-stat">
                  <span className="ev-stat-ic v"><Icon name="ic-zap" size={18} /></span>
                  <div><b className="disp"><CountUp value={event.myScore} /></b><small>points</small></div>
                </div>
                <div className="ev-stat">
                  <span className="ev-stat-ic g"><Icon name="ic-crown" size={18} /></span>
                  <div><b className="disp">{board?.me ? <>#<CountUp value={board.me.rank} /></> : "–"}</b><small>{board?.me ? `of ${plural(board.entries.length, "scorer")}` : "rank"}</small></div>
                </div>
                <div className="ev-stat">
                  <span className="ev-stat-ic c"><Icon name="ic-flag" size={18} /></span>
                  <div><b className="disp">{solvedCount}<span>/{event.challengeCount}</span></b><small>captured</small></div>
                </div>
                <div className={`ev-stat cert${event.reachedMinScore ? " done" : ""}`}>
                  <span className="ev-stat-ic p" style={{ ["--p" as string]: certPct }}><em className="disp">{certPct}%</em></span>
                  <div>
                    <b className="disp">{event.reachedMinScore ? "Unlocked" : `${Math.max(0, event.minScore - event.myScore)} pts`}</b>
                    <small>{event.reachedMinScore ? "certificate" : `to certificate (${event.minScore})`}</small>
                  </div>
                </div>
              </section>
            )}

            <div className="ev-grid">
              {/* ─── challenges ─── */}
              <section className="ev-main">
                <div className="ev-sec-h">
                  <h2 className="disp">Challenges</h2>
                  {challenges.length > 0 && event.registered && (
                    <div className="ev-progress" title={`${solvedCount} of ${challenges.length} captured`}>
                      {challenges.map((c) => <i key={c.slug} className={c.progress?.status === "solved" ? "on" : c.progress ? "mid" : ""} />)}
                    </div>
                  )}
                </div>

                {event.challenges === null ? (
                  <div className="ev-vault">
                    <div className="ev-vault-door" aria-hidden="true"><span /><span /><Icon name="ic-lock" size={30} /></div>
                    <b className="disp">The vault opens when the event starts</b>
                    <p>{plural(event.challengeCount, "challenge")} worth {event.totalPoints} points are sealed until the countdown ends. {event.registered ? "You're registered. Be here at the start!" : "Join now so you're ready."}</p>
                    <div className="ev-vault-slots" aria-hidden="true">{Array.from({ length: Math.min(event.challengeCount, 8) }, (_, i) => <i key={i} style={{ ["--i" as string]: i }}><Icon name="ic-lock" size={16} /></i>)}</div>
                  </div>
                ) : (
                  <>
                    {(categories.length > 1 || solvedCount > 0) && (
                      <div className="ev-filters">
                        <button type="button" className={cat === "all" ? "on" : ""} onClick={() => setCat("all")}>All <em>{challenges.length}</em></button>
                        {categories.map(([k, n]) => (
                          <button key={k} type="button" className={cat === k ? "on" : ""} onClick={() => setCat(k)} style={{ ["--c" as string]: (CATEGORY_STYLE[k] || CATEGORY_STYLE.misc).color }}>
                            <span className="sw" />{CATEGORY_LABEL[k] || k} <em>{n}</em>
                          </button>
                        ))}
                        {solvedCount > 0 && (
                          <label className="ev-toggle">
                            <input type="checkbox" checked={hideSolved} onChange={(e) => setHideSolved(e.target.checked)} />
                            <span />Hide captured
                          </label>
                        )}
                      </div>
                    )}
                    {shown.length === 0 ? (
                      <div className="ev-none"><Icon name="ic-check" size={20} />Every challenge here is captured. Nice work!</div>
                    ) : (
                      <div className="ev-cards" key={`${cat}-${hideSolved}`}>
                        {shown.map((c, i) => <ChallengeCard key={c.slug} c={c} event={event} index={i} />)}
                      </div>
                    )}
                  </>
                )}
              </section>

              {/* ─── rail ─── */}
              <aside className="ev-rail">
                {!event.registered && event.phase === "ended" && (
                  <div className="ev-panel"><p className="ev-muted">You didn&apos;t take part in this event.</p></div>
                )}
                {event.registered && <EventCertificate event={event} onClaimed={load} />}

                <div className="ev-panel">
                  <div className="ev-panel-h">
                    <span><Icon name="ic-chart" size={15} />Scoreboard</span>
                    {event.phase === "live" && <span className="ev-live"><span className="ev-dot" />Live</span>}
                  </div>
                  {!board || board.entries.length === 0 ? (
                    <div className="ev-empty">
                      <Icon name={event.phase === "upcoming" ? "ic-clock" : "ic-flag"} size={22} />
                      <span>{event.phase === "upcoming" ? "Opens when the event starts." : "No flags yet. The first capture takes the lead."}</span>
                    </div>
                  ) : (
                    <ol className="ev-board">
                      {board.entries.slice(0, 10).map((e, i) => {
                        const mv = moves[e.name];
                        return (
                          <li key={e.name} className={`${e.isMe ? "me" : ""} r${e.rank <= 3 ? e.rank : ""}`} style={{ ["--i" as string]: i }}>
                            <span className="ev-rk">{e.rank <= 3 ? <Icon name={e.rank === 1 ? "ic-crown" : "ic-medal"} size={14} /> : e.rank}</span>
                            <UserAvatar avatar={e.avatar} name={e.name} fallback="letter" size={30} radius={10} />
                            <span className="ev-who">
                              <b>{e.name}{e.isMe && <em>you</em>}</b>
                              <span className="ev-bar"><i style={{ width: `${Math.max(4, (e.score / leader) * 100)}%` }} /></span>
                            </span>
                            <span className="ev-sc">
                              <b className="disp">{e.score}</b>
                              {mv !== undefined && <small className={mv > 0 ? "up" : "down"}>{mv === 99 ? "new" : mv > 0 ? `▲${mv}` : `▼${-mv}`}</small>}
                            </span>
                          </li>
                        );
                      })}
                      {board.me && board.me.rank > 10 && (
                        <li className="me gap"><span className="ev-rk">{board.me.rank}</span><span className="ev-who"><b>You</b></span><span className="ev-sc"><b className="disp">{board.me.score}</b></span></li>
                      )}
                    </ol>
                  )}
                </div>

                {activity.length > 0 && (
                  <div className="ev-panel">
                    <div className="ev-panel-h"><span><Icon name="ic-zap" size={15} />Recent captures</span></div>
                    <ul className="ev-feed">
                      {activity.map((e, i) => (
                        <li key={e.name} style={{ ["--i" as string]: i }}>
                          <span className="ev-feed-dot" />
                          <span><b>{e.isMe ? "You" : e.name}</b> captured a flag</span>
                          <time>{ago(e.lastSolveAt, now)}</time>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <details className="ev-panel ev-rules">
                  <summary className="ev-panel-h"><span><Icon name="ic-list" size={15} />Rules &amp; scoring</span><Icon name="ic-chevron" size={15} /></summary>
                  <ul>
                    <li><Icon name="ic-flag" size={14} />Each challenge is worth its points once. Hints lower what it pays.</li>
                    <li><Icon name="ic-clock" size={14} />Challenges unlock at the start and close at the end.</li>
                    <li><Icon name="ic-scale" size={14} />Ties go to whoever reached the score first.</li>
                    <li><Icon name="ic-award" size={14} />Score {event.minScore} or more to claim a verifiable certificate.</li>
                  </ul>
                </details>
              </aside>
            </div>
          </>
        )}
      </div>
    </AppShell>
  );
}
