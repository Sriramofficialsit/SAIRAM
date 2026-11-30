"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { apiFetch } from "@/lib/auth";
import { Icon } from "@/components/Icon";
import {
  CATEGORY_LABEL,
  CATEGORY_STYLE,
  DIFFICULTIES,
  DIFFICULTY_LABEL,
  challengeHref,
  eventHref,
  timeUntil,
  type ChallengeProgress,
  type EventPhase,
} from "@/lib/arena";
import { Markdown } from "./Markdown";
import { ART_ACCENT, CategoryArt } from "./art/CategoryArt";
import { useNow } from "./useNow";
import "./arena.css";

// The event the current challenge is played in, or null for the Cyber Range.
// ArenaPlayScreen sets it (from ?event=) before rendering the challenge, so
// every challengeApi()/simApi() call, including those deep inside a
// challenge's own screen, goes to the right scope without passing it around.
// Only one challenge page is shown at a time.
let currentEventId: string | null = null;
export function setChallengeEvent(eventId: string | null) {
  currentEventId = eventId;
}

const challengeBase = (slug: string) =>
  currentEventId
    ? `/api/ctf/events/${encodeURIComponent(currentEventId)}/challenges/${slug}`
    : `/api/ctf/challenges/${slug}`;

// Fired after every action in a simulated target (and after a reset), so the
// workspace refreshes the objectives the target may have ticked
const PROGRESS_EVENT = "ctf:progress-changed";

export type ChallengeObjective = { id: string; text: string; done: boolean };

export type CveInfo = { id: string; cvss?: number; affected?: string; fixed?: string; advisory?: string };

export type ChallengeMeta = {
  slug: string;
  title: string;
  category: string;
  difficulty: string;
  type: "static" | "simulated" | "instance";
  points: number;
  solves: number;
  description: string;
  files: { name: string; url: string }[];
  // text is null until the hint has been revealed (and paid for)
  hints: { cost: number; text: string | null }[];
  // challenge.json "objectives"; ticked by the simulated target, all ticked once solved
  objectives: ChallengeObjective[];
  related: { slug: string; title: string; category: string }[];
  progress: ChallengeProgress | null;
  // The CVE the challenge is based on; only sent once solved (what you exploited)
  cve?: CveInfo | null;
  // Can be played again once solved (POST /replay): Cyber Range, per-learner flags
  replayable?: boolean;
  // Set when played inside a CTF Arena event
  event: { id: string; title: string; phase: EventPhase; endsAt: string } | null;
};

/** Calls one challenge's API, in the Cyber Range or the current event (always as the signed-in account). */
export async function challengeApi<T = any>(slug: string, path: string, init?: RequestInit): Promise<T> {
  const res = await apiFetch(`${challengeBase(slug)}${path}`, init);
  const data = await res.json().catch(() => ({}));
  if (typeof window !== "undefined" && (path.startsWith("/sim") || path === "/reset")) {
    window.dispatchEvent(new Event(PROGRESS_EVENT));
  }
  // /sim/ssh/* uses 401 for the simulated SSH login, not the platform session
  if (res.status === 401 && !path.startsWith("/sim/ssh")) {
    throw new Error("Your session has expired. Please sign in again to play this challenge.");
  }
  // The backend's catch-all 404 means the arena routes aren't deployed
  if (res.status === 404 && data.message === "Not found") {
    throw new Error("Challenges aren't available on the server yet. Please try again later.");
  }
  if (res.status >= 500) {
    throw new Error("The arena server had a problem. Please try again.");
  }
  return data as T;
}

/** Calls a simulated challenge's fake target (ctf/challenges/<slug>/sim/router.js). */
export const simApi = <T = any,>(slug: string, path: string, init?: RequestInit) => challengeApi<T>(slug, `/sim${path}`, init);

export const postJson = (body: unknown): RequestInit => ({ method: "POST", body: JSON.stringify(body) });

/** "4:07" / "1:02:33" from milliseconds */
function clock(ms: number) {
  const t = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const sec = String(t % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
}

/** Counts up from 0 to `to` once mounted */
function CountUp({ to, ms = 900 }: { to: number; ms?: number }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return setN(to);
    let raf = 0;
    const t0 = performance.now();
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / ms);
      setN(Math.round(to * (1 - Math.pow(1 - k, 3))));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [to, ms]);
  return <>{n}</>;
}

const CONFETTI = ["#c2ef4e", "#a78bfa", "#7c3aed", "#38bdf8", "#fa7faa", "#fde047"];

/** Shown once, right after the flag is accepted */
function Celebration({
  points,
  title,
  elapsed,
  hints,
  next,
  backHref,
  backLabel,
  onClose,
}: {
  points: number;
  title: string;
  elapsed: string | null;
  hints: number;
  next: { slug: string; title: string } | null;
  backHref: string;
  backLabel: string;
  onClose: () => void;
}) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  // Once on open: focus the dialog, Escape closes it
  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onCloseRef.current();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return (
    <div className="cw-win" role="dialog" aria-modal="true" aria-labelledby="cw-win-title" onClick={onClose}>
      <div className="cw-confetti" aria-hidden="true">
        {Array.from({ length: 36 }, (_, i) => (
          <i
            key={i}
            style={{
              left: `${(i * 37) % 100}%`,
              background: CONFETTI[i % CONFETTI.length],
              animationDelay: `${(i % 9) * 0.07}s`,
              animationDuration: `${1.6 + (i % 5) * 0.25}s`,
              transform: `rotate(${i * 29}deg)`,
            }}
          />
        ))}
      </div>
      <div className="cw-win-card" onClick={(e) => e.stopPropagation()}>
        <span className="cw-win-badge"><Icon name="ic-flag" size={30} /></span>
        <div className="cw-win-eyebrow">Mission complete</div>
        <h2 id="cw-win-title" className="cw-win-title disp">Flag captured</h2>
        <p className="cw-win-sub">{title}</p>
        <div className="cw-win-xp disp">+<CountUp to={points} /><small>pts</small></div>
        <div className="cw-win-stats">
          {elapsed && <span><Icon name="ic-clock" size={14} />{elapsed}</span>}
          <span><Icon name="ic-bulb" size={14} />{hints ? `${hints} hint${hints === 1 ? "" : "s"}` : "No hints"}</span>
        </div>
        <div className="cw-win-actions">
          {next ? (
            <Link href={challengeHref(next.slug)} className="cw-win-btn primary">
              Next mission<Icon name="ic-arrow" size={15} />
            </Link>
          ) : (
            <Link href={backHref} className="cw-win-btn primary">
              {backLabel}<Icon name="ic-arrow" size={15} />
            </Link>
          )}
          <button ref={closeRef} type="button" className="cw-win-btn" onClick={onClose}>Review lab</button>
        </div>
        {next && <div className="cw-win-next">Up next: <b>{next.title}</b></div>}
      </div>
    </div>
  );
}

const BRIEF_KEY = "cw:brief-hidden";

/**
 * The full-screen challenge workspace: a top bar (back, title, status), the
 * brief on the left (description, objectives, flag box, hints) and the
 * challenge's own UI on the right. `children` is that UI: a simulated
 * target, or downloads for a static challenge.
 */
export function ChallengeFrame({
  slug,
  frame = true,
  children,
}: {
  slug: string;
  // false: the screen draws its own surface in the dark lab pane (e.g. BrowserLab)
  frame?: boolean;
  children?: ReactNode | ((meta: ChallengeMeta) => ReactNode);
}) {
  const [meta, setMeta] = useState<ChallengeMeta | null>(null);
  const [error, setError] = useState("");
  const [answer, setAnswer] = useState("");
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [revealing, setRevealing] = useState(false);
  const [celebrate, setCelebrate] = useState(false);

  // The brief panel can be hidden for more lab space (remembered per browser)
  const [briefHidden, setBriefHidden] = useState(false);
  useEffect(() => {
    try { setBriefHidden(localStorage.getItem(BRIEF_KEY) === "1"); } catch {}
  }, []);
  const toggleBrief = () =>
    setBriefHidden((v) => {
      try { localStorage.setItem(BRIEF_KEY, v ? "0" : "1"); } catch {}
      return !v;
    });

  useEffect(() => {
    setMeta(null);
    setError("");
    setResult(null);
    challengeApi<ChallengeMeta & { message?: string }>(slug, "")
      .then((m) => (m && m.title ? setMeta({ ...m, objectives: m.objectives || [] }) : setError(m?.message || "Could not load this challenge.")))
      .catch((e) => setError(e instanceof TypeError ? "Could not reach the arena server." : e.message));
  }, [slug]);

  // After actions in the target, refresh objectives (debounced: a tool may make several calls)
  const refreshTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    const refresh = () => {
      if (refreshTimer.current) clearTimeout(refreshTimer.current);
      refreshTimer.current = setTimeout(() => {
        challengeApi<{ progress?: ChallengeProgress | null; objectives?: ChallengeObjective[] }>(slug, "/progress")
          .then((r) =>
            setMeta((m) => (m && r.objectives ? { ...m, objectives: r.objectives, progress: r.progress ?? m.progress } : m)),
          )
          .catch(() => {});
      }, 250);
    };
    window.addEventListener(PROGRESS_EVENT, refresh);
    return () => {
      window.removeEventListener(PROGRESS_EVENT, refresh);
      if (refreshTimer.current) clearTimeout(refreshTimer.current);
    };
  }, [slug]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!answer.trim()) return;
    setSubmitting(true);
    try {
      const r = await challengeApi<{ correct?: boolean; message?: string; progress?: ChallengeProgress; objectives?: ChallengeObjective[]; cve?: CveInfo | null }>(slug, "/submit", postJson({ flag: answer }));
      const solvedNow = r.progress?.status === "solved" && !r.progress.replaying;
      setMeta((m) =>
        m && r.progress
          ? { ...m, progress: r.progress, cve: r.cve ?? m.cve, objectives: r.objectives || (solvedNow ? m.objectives.map((o) => ({ ...o, done: true })) : m.objectives) }
          : m,
      );
      setResult(r.correct ? { ok: true, text: "Correct flag. Challenge solved." } : { ok: false, text: r.message || "Not the flag." });
      if (r.correct) setAnswer("");
      if (r.correct && solvedNow) setCelebrate(true);
    } catch (err: any) {
      setResult({ ok: false, text: err.message || "Could not submit." });
    } finally {
      setSubmitting(false);
    }
  };

  const reveal = async (index: number) => {
    setRevealing(true);
    try {
      const r = await challengeApi<{ hints?: ChallengeMeta["hints"]; progress?: ChallengeProgress }>(slug, `/hints/${index}`, { method: "POST" });
      if (r.hints) setMeta((m) => (m ? { ...m, hints: r.hints!, progress: r.progress ?? m.progress } : m));
    } finally {
      setRevealing(false);
    }
  };

  // Play a solved challenge again: new machine, new flag, no points
  const [replayBusy, setReplayBusy] = useState(false);
  const [labRound, setLabRound] = useState(0);
  const replay = async () => {
    if (!window.confirm("Play this challenge again? You get a new machine and a new flag. Your score and solve stay as they are, and the replay earns no points.")) return;
    setReplayBusy(true);
    try {
      const r = await challengeApi<{ progress?: ChallengeProgress; objectives?: ChallengeObjective[]; message?: string }>(slug, "/replay", { method: "POST" });
      if (!r.progress) throw new Error(r.message || "Could not start the replay.");
      setMeta((m) => (m ? { ...m, progress: r.progress!, objectives: r.objectives || m.objectives } : m));
      setResult(null);
      setAnswer("");
      setLabRound((n) => n + 1);
    } catch (err: any) {
      setResult({ ok: false, text: err.message || "Could not start the replay." });
    } finally {
      setReplayBusy(false);
    }
  };

  const progress = meta?.progress;
  // During a replay the challenge plays like an unsolved one (it stays solved for the score)
  const replaying = Boolean(progress?.replaying);
  const solved = progress?.status === "solved" && !replaying;
  const replays = progress?.replays ?? 0;
  const potential = meta ? Math.max(meta.points - (progress?.hintPenalty ?? 0), 0) : 0;
  const now = useNow();
  const event = meta?.event || null;
  // The page may sit open past the end; treat it as ended from then on
  const eventOver = Boolean(event && (event.phase === "ended" || new Date(event.endsAt).getTime() <= now));

  const back = currentEventId
    ? { href: eventHref(currentEventId), label: event?.title || "Event" }
    : { href: "/range", label: "Range" };

  const hintsOpen = meta ? meta.hints.filter((h) => h.text !== null).length : 0;
  const nextHint = meta && hintsOpen < meta.hints.length ? meta.hints[hintsOpen] : null;

  // Objectives + the final "submit the flag" step
  const steps = meta ? meta.objectives.length + 1 : 0;
  const stepsDone = meta ? meta.objectives.filter((o) => o.done).length + (solved ? 1 : 0) : 0;
  const pct = steps ? Math.round((stepsDone / steps) * 100) : 0;
  const level = meta ? Math.max(DIFFICULTIES.indexOf(meta.difficulty), 0) + 1 : 1;
  const accent = meta ? CATEGORY_STYLE[meta.category] : undefined;

  // Mission clock: from first open until solved (frozen once solved)
  const startedAt = replaying ? null : progress?.startedAt;
  const endAt = solved && progress?.solvedAt ? new Date(progress.solvedAt).getTime() : now;
  const elapsed = startedAt ? clock(endAt - new Date(startedAt).getTime()) : null;

  const scopeLabel = currentEventId ? "CTF ARENA" : "CYBER RANGE";
  const catLabel = meta ? CATEGORY_LABEL[meta.category] || meta.category : "";
  const diffLabel = meta ? DIFFICULTY_LABEL[meta.difficulty] || meta.difficulty : "";

  return (
    <div className={`cw${briefHidden ? " brief-off" : ""}`} style={{ "--acc": (meta && ART_ACCENT[meta.category]) || "#7c3aed" } as React.CSSProperties}>
      {/* ---------- top bar: exit, crumb, step tracker, status (the lesson StepTracker look) ---------- */}
      <header className="cw-top">
        <Link href={back.href} className="cw-exit" aria-label={`Exit to ${back.label}`} title={`Back to ${back.label}`}>
          <Icon name="ic-x" size={20} />
        </Link>
        <Link href="/dashboard" className="cw-logo" aria-label="CyberThulir dashboard">
          <img src="/logo.png" alt="" />
        </Link>
        <div className="cw-crumb mono">
          {meta ? `${scopeLabel} · ${catLabel.toUpperCase()} · ${diffLabel.toUpperCase()}` : scopeLabel}
        </div>

        {meta ? (
          <ol className="cw-track" aria-label={`Mission progress: ${stepsDone} of ${steps} steps done`}>
            {meta.objectives.map((o, i) => {
              const state = o.done ? "done" : i === meta.objectives.filter((x) => x.done).length && !solved ? "current" : "todo";
              return (
                <li key={o.id} data-state={state} title={o.text}>
                  <span className="cw-track-dot">{o.done ? <Icon name="ic-check" size={15} /> : i + 1}</span>
                  <span className="cw-track-label">Step {i + 1}</span>
                </li>
              );
            })}
            <li data-state={solved ? "done" : meta.objectives.every((o) => o.done) ? "current" : "todo"} title="Submit the recovered flag">
              <span className="cw-track-dot"><Icon name={solved ? "ic-check" : "ic-flag"} size={15} /></span>
              <span className="cw-track-label">Flag</span>
            </li>
          </ol>
        ) : (
          <div className="cw-track-skel" aria-hidden="true" />
        )}

        <div className="cw-top-right">
          {elapsed && (
            <span className={`cw-clock mono${solved ? " done" : ""}`} title={solved ? "Time to solve" : "Time on this mission"}>
              <Icon name="ic-clock" size={13} />{elapsed}
            </span>
          )}
          {event && (
            <span className={`cw-pill ${eventOver ? "" : "live"}`} role="status">
              {!eventOver && <i aria-hidden="true" />}
              {eventOver ? "Event ended" : `Ends in ${timeUntil(event.endsAt, now)}`}
            </span>
          )}
          {meta &&
            (replaying ? (
              <span className="cw-pill replay mono">REPLAY {replays} · 0 PTS</span>
            ) : solved ? (
              <span className="cw-pill ok mono"><Icon name="ic-check" size={13} />SOLVED</span>
            ) : (
              <span className="cw-pill pts mono">+{potential} PTS</span>
            ))}
          <button
            type="button"
            className={`cw-brief-toggle${briefHidden ? " off" : ""}`}
            onClick={toggleBrief}
            aria-pressed={!briefHidden}
            aria-label={briefHidden ? "Show the mission brief" : "Hide the mission brief"}
            title={briefHidden ? "Show the mission brief" : "Hide the brief for more lab space"}
          >
            <Icon name="ic-layers" size={17} />
          </button>
        </div>
      </header>
      <div className="cw-topline" aria-hidden="true"><i style={{ width: `${pct}%` }} /></div>

      <div className="cw-body">
        {/* ---------- left: the mission brief ---------- */}
        <aside className="cw-side">
          {error && <div className="cw-error"><Icon name="ic-bug" size={16} />{error}</div>}
          {!meta && !error && (
            <div className="cw-skeleton" aria-hidden="true"><i /><i /><i /><i /></div>
          )}

          {meta && (
            <>
              <section className="cw-head">
                <div className="cw-head-art">
                  <CategoryArt category={meta.category} />
                  <span className="cw-head-pts"><Icon name="ic-zap" size={12} />{meta.points} pts</span>
                </div>
                <div className="cw-head-top">
                  <span className="cw-head-icon"><Icon name={accent?.icon || "ic-flag"} size={24} /></span>
                  <div className="cw-head-text">
                    <div className="cw-eyebrow mono">{catLabel.toUpperCase()} · MISSION BRIEF</div>
                    <h2 className="cw-h disp">{meta.title}</h2>
                  </div>
                </div>
                <div className="cw-chips">
                  <span className="diff">
                    <span className="cw-diff-bars" aria-hidden="true">
                      {[1, 2, 3, 4].map((n) => <i key={n} className={n <= level ? "on" : ""} />)}
                    </span>
                    {diffLabel}
                  </span>
                  <span className="xp"><Icon name="ic-gem" size={12} />{meta.points} pts</span>
                  <span><Icon name="ic-users" size={12} />{meta.solves} solve{meta.solves === 1 ? "" : "s"}</span>
                  <span><Icon name="ic-bulb" size={12} />{meta.hints.length} hint{meta.hints.length === 1 ? "" : "s"}</span>
                </div>
              </section>

              <div className="cw-desc"><Markdown text={meta.description} /></div>

              <div className="cw-section">
                <span>Objectives</span>
                <span className="cw-section-count mono">{stepsDone}/{steps}</span>
              </div>
              <ol className="cw-steps">
                {meta.objectives.map((o, i) => (
                  <li key={o.id} className={o.done ? "done" : ""}>
                    <span className="cw-step-dot" aria-hidden="true">
                      {o.done ? <Icon name="ic-check" size={13} /> : i + 1}
                    </span>
                    <span className="cw-step-text">{o.text}</span>
                    <span className="sr-only">{o.done ? " (done)" : " (not done yet)"}</span>
                  </li>
                ))}
                <li className={`final${solved ? " done" : ""}`}>
                  <span className="cw-step-dot" aria-hidden="true">
                    <Icon name={solved ? "ic-check" : "ic-flag"} size={13} />
                  </span>
                  <span className="cw-step-text">Submit the recovered flag</span>
                  <span className="cw-step-pts mono">{replaying ? "replay" : solved ? `${progress?.score ?? 0} pts` : `+${potential}`}</span>
                </li>
              </ol>

              {solved && (
                <section className="cw-captured" role="status">
                  <span className="cw-captured-badge"><Icon name="ic-award" size={22} /></span>
                  <div className="cw-captured-text">
                    <div className="cw-captured-title disp">{replays > 0 ? "Solved again" : "Flag captured"}</div>
                    <div className="cw-captured-sub">
                      <b>+{progress?.score ?? 0} pts</b> · {progress?.attempts} attempt{progress?.attempts === 1 ? "" : "s"}
                      {progress?.hintsRevealed ? ` · ${progress.hintsRevealed} hint${progress.hintsRevealed === 1 ? "" : "s"}` : " · no hints"}
                      {progress?.solvedAt ? ` · ${new Date(progress.solvedAt).toLocaleDateString()}` : ""}
                      {replays > 0 ? ` · replayed ${replays}×` : ""}
                    </div>
                  </div>
                  {meta.replayable && !eventOver && (
                    <button type="button" className="cw-replay-btn" onClick={replay} disabled={replayBusy}>
                      <Icon name="ic-replay" size={14} />{replayBusy ? "Starting…" : "Play again"}
                    </button>
                  )}
                  {/* In an event, the certificate is claimed on the event page */}
                  {event && currentEventId && (
                    <Link href={eventHref(currentEventId)} className="cw-replay-btn">
                      Event score &amp; certificate
                    </Link>
                  )}
                </section>
              )}

              {solved && meta.cve && (
                <section className="cw-cve" aria-label="Vulnerability details">
                  <div className="cw-cve-head">
                    <span className="cw-cve-id mono">{meta.cve.id}</span>
                    {typeof meta.cve.cvss === "number" && (
                      <span className={`cw-cve-cvss${meta.cve.cvss >= 9 ? " crit" : meta.cve.cvss >= 7 ? " high" : ""}`}>
                        CVSS {meta.cve.cvss.toFixed(1)}
                      </span>
                    )}
                  </div>
                  <p className="cw-cve-sub">This is the real vulnerability you just exploited.</p>
                  <dl className="cw-cve-rows">
                    {meta.cve.affected && (<><dt>Affected</dt><dd className="mono">{meta.cve.affected}</dd></>)}
                    {meta.cve.fixed && (<><dt>Fixed in</dt><dd className="mono">{meta.cve.fixed}</dd></>)}
                  </dl>
                  {meta.cve.advisory && (
                    <a className="cw-cve-link" href={meta.cve.advisory} target="_blank" rel="noopener noreferrer">
                      Read the advisory<Icon name="ic-arrow" size={14} />
                    </a>
                  )}
                </section>
              )}

              {!solved && (
                <section className="cw-capture">
                  <div className="cw-capture-head">
                    <span><Icon name="ic-flag" size={15} />Capture the flag</span>
                    {!!progress?.attempts && (
                      <span className="cw-attempts mono">{progress.attempts} attempt{progress.attempts === 1 ? "" : "s"}</span>
                    )}
                  </div>
                  {replaying && (
                    <p className="cw-note">
                      Replay {replays}: a new machine with a new flag. Your score of {progress?.score ?? 0} pts is kept, and this replay earns no points.
                    </p>
                  )}
                  {eventOver ? (
                    <p className="cw-note">The event has ended, so flags can&apos;t be submitted any more.</p>
                  ) : (
                    <form className="cw-flag-form" onSubmit={submit}>
                      <input
                        className="mono"
                        value={answer}
                        onChange={(e) => setAnswer(e.target.value)}
                        placeholder="CTF{...}"
                        aria-label="Flag"
                        spellCheck={false}
                        autoComplete="off"
                      />
                      <button type="submit" disabled={submitting || !answer.trim()}>
                        {submitting ? "Checking…" : "Submit"}
                      </button>
                    </form>
                  )}
                  {result && !result.ok && <div className="cw-flag-msg no" role="status">{result.text}</div>}
                </section>
              )}

              {meta.hints.length > 0 && (
                <>
                  <div className="cw-section">
                    <span>Hints</span>
                    <span className="cw-section-count mono">{hintsOpen}/{meta.hints.length}</span>
                  </div>
                  <section className="cw-hints">
                    {meta.hints.map((h, i) =>
                      h.text !== null ? (
                        <div key={i} className="cw-hint">
                          <span className="cw-hint-n mono">#{i + 1}</span>
                          <p>{h.text}</p>
                        </div>
                      ) : null,
                    )}
                    <button
                      type="button"
                      className="cw-hint-btn"
                      disabled={!nextHint || revealing || eventOver}
                      onClick={() => reveal(hintsOpen)}
                    >
                      <span className="cw-hint-icon"><Icon name="ic-bulb" size={17} /></span>
                      <span className="cw-hint-label">
                        {nextHint ? (revealing ? "Revealing…" : `Reveal hint ${hintsOpen + 1}`) : "All hints revealed"}
                        <small>{nextHint ? "Stuck? Trade a few points for a nudge." : "You've seen every hint."}</small>
                      </span>
                      {nextHint && (
                        <span className={`cw-hint-cost mono${solved || replaying || nextHint.cost === 0 ? " free" : ""}`}>
                          {solved || replaying || nextHint.cost === 0 ? "FREE" : `−${nextHint.cost} PTS`}
                        </span>
                      )}
                    </button>
                  </section>
                </>
              )}

              {meta.related.length > 0 && (
                <>
                  <div className="cw-section"><span>Related missions</span></div>
                  {meta.related.map((r) => (
                    <Link
                      key={r.slug}
                      href={challengeHref(r.slug)}
                      className="cw-related"
                      style={{ "--rc": ART_ACCENT[r.category] || "#7c3aed" } as React.CSSProperties}
                    >
                      <span className="cw-related-icon"><Icon name={CATEGORY_STYLE[r.category]?.icon || "ic-flag"} size={15} /></span>
                      <span className="cw-related-text">
                        <b>{r.title}</b>
                        <small>{CATEGORY_LABEL[r.category] || r.category}</small>
                      </span>
                      <Icon name="ic-arrow" size={15} />
                    </Link>
                  ))}
                </>
              )}
            </>
          )}
        </aside>

        {/* ---------- right: the challenge itself, on the navy board ---------- */}
        <section className="cw-lab" aria-label="Challenge">
          <div className="cw-lab-bar">
            <span className="cw-dots" aria-hidden="true"><i /><i /><i /></span>
            <span className="cw-lab-slug mono">{slug}</span>
            {meta && (
              <span className="cw-lab-tag mono">
                <Icon name={accent?.icon || "ic-flag"} size={12} />
                {catLabel}
              </span>
            )}
            {meta &&
              (meta.type === "simulated" ? (
                <span className={`cw-online mono${eventOver ? " off" : ""}`}><i aria-hidden="true" />{eventOver ? "Read-only" : "Target online"}</span>
              ) : (
                <span className="cw-online files mono"><Icon name="ic-download" size={12} />Challenge files</span>
              ))}
          </div>
          {/* A new key after Play again remounts the lab, so it starts on the new machine */}
          <div className="cw-lab-main nxl" key={`lab-${labRound}`}>
            {typeof children === "function" ? (
              meta ? children(meta) : null
            ) : frame ? (
              // A simulated target's own screen: shown as an app window
              <div className="nxl-frame">{children}</div>
            ) : (
              children
            )}
          </div>
        </section>
      </div>

      {celebrate && meta && (
        <Celebration
          points={progress?.score ?? 0}
          title={meta.title}
          elapsed={elapsed}
          hints={progress?.hintsRevealed ?? 0}
          next={meta.related[0] || null}
          backHref={back.href}
          backLabel={currentEventId ? "Back to event" : "Back to the Range"}
          onClose={() => setCelebrate(false)}
        />
      )}
    </div>
  );
}

/** Top-level tab strip used inside a simulated challenge's frame. */
export function LabTabs<T extends string>({
  tabs,
  value,
  onChange,
  className,
  btnClass,
}: {
  tabs: { key: T; label: string }[];
  value: T;
  onChange: (k: T) => void;
  className: string;
  btnClass: string;
}) {
  return (
    <div className={className} role="tablist">
      {tabs.map((t) => (
        <button
          key={t.key}
          type="button"
          role="tab"
          aria-selected={value === t.key}
          className={`${btnClass}${value === t.key ? " on" : ""}`}
          onClick={() => onChange(t.key)}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}
