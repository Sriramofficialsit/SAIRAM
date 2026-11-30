"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { s } from "@/lib/style";
import { apiFetch } from "@/lib/auth";
import { CATEGORY_LABEL, challengeHref, formatWhen, timeUntil, type ArenaEventDetail, type ChallengeSummary } from "@/lib/arena";
import { claimEventCertificate, downloadCertificatePdf } from "@/lib/certificates";
import { fetchProfileSettings } from "@/lib/profile";
import { Markdown } from "./Markdown";
import { PHASE_BADGE } from "./EventCard";
import { useNow } from "./useNow";

// /ctf/event?id=<id>: one CTF Arena event. Its challenges (with the
// player's event progress) appear once it starts; the scoreboard is the
// event's own (GET /api/ctf/events/:id and /scoreboard).

type ScoreRow = { rank: number; /** public nickname */ name: string; score: number; solves: number; isMe: boolean };
type Board = { entries: ScoreRow[]; me: { rank: number; score: number; solves: number } | null };

function ChallengeTile({ c, event }: { c: ChallengeSummary; event: ArenaEventDetail }) {
  const p = c.progress;
  const solved = p?.status === "solved";
  const canPlay = event.registered && event.phase !== "upcoming";
  const status = solved ? `Solved · ${p?.score ?? 0} pts` : p ? `In progress${p.hintsRevealed ? ` · ${p.hintsRevealed} hint${p.hintsRevealed === 1 ? "" : "s"}` : ""}` : `${c.solves} solve${c.solves === 1 ? "" : "s"}`;

  return (
    <div className="card lift" style={s(`padding:18px;display:flex;flex-direction:column;gap:9px`)}>
      <div style={s(`display:flex;justify-content:space-between;align-items:center`)}>
        <span className="chip">{(CATEGORY_LABEL[c.category] || c.category).toUpperCase()}</span>
        <span className="disp" style={s(`font-size:17px;font-weight:700;color:#5b21b6`)}>{c.points}</span>
      </div>
      <h3 className="disp" style={s(`font-size:15px;font-weight:600`)}>{c.title}</h3>
      <p style={s(`font-size:12.5px;color:#7a7489;line-height:1.5;flex:1`)}>{c.summary}</p>
      <div style={s(`display:flex;align-items:center;justify-content:space-between;gap:8px`)}>
        <span style={s(`font-size:11.5px;font-weight:${solved ? 700 : 400};color:${solved ? "#1f8a55" : "#9a8fb5"}`)}>{status}</span>
        {canPlay ? (
          <Link href={challengeHref(c.slug, event.id)} className={`btn ${solved || event.phase === "ended" ? "btn-g" : "btn-v"} btn-s`}>
            {event.phase === "ended" || solved ? "View" : p ? "Resume" : "Play"}
          </Link>
        ) : (
          <span className="btn btn-g btn-s" style={s(`cursor:default;opacity:.6`)} title="Register for the event to play">Register to play</span>
        )}
      </div>
    </div>
  );
}

// The event certificate: claim it once the score is reached, then download / verify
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
      <div style={s(`margin-top:14px;padding-top:14px;border-top:1px solid rgba(124,58,237,.12)`)}>
        <div className="eyebrow" style={s(`margin-bottom:6px`)}>Your certificate</div>
        {cert.status === "revoked" ? (
          <p style={s(`font-size:12.5px;color:#b4323a`)}>This certificate was revoked.</p>
        ) : (
          <>
            <div className="mono" style={s(`font-size:13px;font-weight:700;color:#5b21b6`)}>{cert.serial}</div>
            <div style={s(`font-size:12px;color:#6a6480;margin-top:2px`)}>Issued to {cert.holderName}</div>
            <div style={s(`display:flex;gap:8px;margin-top:10px;flex-wrap:wrap`)}>
              <button type="button" className="btn btn-v btn-s" onClick={download} disabled={busy}>{busy ? "Preparing…" : "Download PDF"}</button>
              <Link className="btn btn-g btn-s" href={`/verify?serial=${encodeURIComponent(cert.serial)}`}>Verify</Link>
              <Link className="btn btn-g btn-s" href="/certificates">All certificates</Link>
            </div>
          </>
        )}
        {error && <p role="alert" style={s(`font-size:12px;color:#b4323a;margin-top:8px`)}>{error}</p>}
      </div>
    );
  }

  if (!event.reachedMinScore) return null;

  return (
    <form onSubmit={claim} style={s(`margin-top:14px;padding-top:14px;border-top:1px solid rgba(124,58,237,.12);display:flex;flex-direction:column;gap:8px`)}>
      <div className="eyebrow" style={s(`color:#1f8a55`)}>You earned the certificate</div>
      <label style={s(`font-size:12px;color:#6a6480`)}>
        Name on the certificate
        <input className="in" style={s(`margin-top:6px`)} value={name} onChange={(e) => setName(e.target.value)} maxLength={80} required placeholder="Your full name" />
      </label>
      <span style={s(`font-size:11.5px;color:#9a8fb5;line-height:1.45`)}>Printed exactly as typed and can&apos;t be changed later. Then download it as a PDF.</span>
      <button type="submit" className="btn btn-v btn-s" disabled={busy || !name.trim()}>{busy ? "Issuing…" : "Claim and get my certificate"}</button>
      {error && <p role="alert" style={s(`font-size:12px;color:#b4323a`)}>{error}</p>}
    </form>
  );
}

export default function EventScreen() {
  const id = useSearchParams().get("id") || "";
  const [event, setEvent] = useState<ArenaEventDetail | null>(null);
  const [board, setBoard] = useState<Board | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [loadedAt, setLoadedAt] = useState(0);
  const now = useNow();

  const load = useCallback(async () => {
    if (!id) return setError("No event selected.");
    setLoadedAt(Date.now());
    try {
      const [er, br] = await Promise.all([apiFetch(`/api/ctf/events/${id}`), apiFetch(`/api/ctf/events/${id}/scoreboard`)]);
      const ed = await er.json().catch(() => ({}));
      if (er.status === 401) throw new Error("Sign in to see this event.");
      if (er.status === 404) throw new Error("This event doesn't exist, or isn't open to you.");
      if (!er.ok) throw new Error(ed.message || "Could not load the event.");
      setEvent(ed);
      if (br.ok) setBoard(await br.json());
      setError("");
    } catch (e) {
      setError(e instanceof TypeError ? "Could not reach the server." : (e as Error).message);
    }
  }, [id]);

  useEffect(() => { load(); }, [load]);

  // Reload when the event starts or ends while open, and refresh the
  // scoreboard every 30 seconds while it's live
  const boundary = event ? [event.startsAt, event.endsAt].map((iso) => new Date(iso).getTime()).filter((t) => t > loadedAt).sort((a, b) => a - b)[0] : undefined;
  useEffect(() => {
    if (boundary && boundary <= now) load();
  }, [boundary, now, load]);
  useEffect(() => {
    if (event?.phase !== "live") return;
    const t = setInterval(() => {
      apiFetch(`/api/ctf/events/${id}/scoreboard`).then((r) => (r.ok ? r.json() : null)).then((b) => b && setBoard(b)).catch(() => {});
    }, 30000);
    return () => clearInterval(t);
  }, [event?.phase, id]);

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

  const badge = event ? PHASE_BADGE[event.phase] : null;
  const countdown = event
    ? event.phase === "upcoming" ? `Starts in ${timeUntil(event.startsAt, now)}`
      : event.phase === "live" ? `Ends in ${timeUntil(event.endsAt, now)}`
      : "Ended"
    : "";
  const pct = event && event.minScore > 0 ? Math.min(100, Math.round((event.myScore / event.minScore) * 100)) : event?.reachedMinScore ? 100 : 0;

  return (
    <AppShell>
      <div data-screen>
        <div className="nxl-crumb" style={s(`display:flex;gap:8px;font-size:12px;color:#9a8fb5;margin-bottom:14px`)}>
          <Link href="/ctf" style={s(`color:#6d28d9;font-weight:600`)}>CTF Arena</Link> <span>/</span>
          <span style={s(`color:#3d3653;font-weight:600`)}>{event?.title || "Event"}</span>
        </div>

        {error && <div className="card" style={s(`padding:16px;margin-bottom:16px;color:#b4323a;font-size:13px`)}>{error}</div>}

        {event && badge && (
          <>
            <div style={s(`display:flex;align-items:flex-start;justify-content:space-between;gap:20px;flex-wrap:wrap;margin-bottom:20px`)}>
              <div style={s(`max-width:720px`)}>
                <div style={s(`display:flex;align-items:center;gap:10px;margin-bottom:8px`)}>
                  <span className={`st ${badge.cls}`}>{badge.label}</span>
                  {event.collegeOnly && <span className="chip">Your college</span>}
                </div>
                <h1 className="disp" style={s(`font-size:28px;font-weight:600;line-height:1.2`)}>{event.title}</h1>
                <p style={s(`font-size:13px;color:#7a7489;margin-top:6px`)}>
                  {formatWhen(event.startsAt)} → {formatWhen(event.endsAt)} · {event.challengeCount} challenge{event.challengeCount === 1 ? "" : "s"} · {event.participants} player{event.participants === 1 ? "" : "s"}
                </p>
                {event.description && (
                  <div style={s(`font-size:13.5px;color:#4a3d6b;line-height:1.6;margin-top:10px`)}><Markdown text={event.description} /></div>
                )}
              </div>
              <div className="card" style={s(`padding:16px 20px;text-align:center;min-width:180px`)}>
                <div className="eyebrow">{event.phase === "ended" ? "Status" : event.phase === "live" ? "Time left" : "Starts in"}</div>
                <div className="disp" style={s(`font-size:24px;font-weight:700;color:${event.phase === "live" ? "#1f8a55" : "#5b21b6"};margin-top:4px`)}>
                  {event.phase === "ended" ? "Ended" : countdown.replace(/^(Starts|Ends) in /, "")}
                </div>
              </div>
            </div>

            <div style={s(`display:grid;grid-template-columns:minmax(0,1fr) 320px;gap:20px;align-items:start`)}>
              <div>
                <div className="eyebrow" style={s(`margin-bottom:12px`)}>Challenges</div>
                {event.challenges === null ? (
                  <div className="card" style={s(`padding:24px;text-align:center`)}>
                    <h3 className="disp" style={s(`font-size:16px;font-weight:600`)}>Revealed when the event starts</h3>
                    <p style={s(`font-size:13px;color:#6a6480;margin-top:6px`)}>
                      {event.challengeCount} challenge{event.challengeCount === 1 ? "" : "s"} worth {event.totalPoints} points. {event.registered ? "You're registered: come back when it starts." : "Register now so you're ready."}
                    </p>
                  </div>
                ) : (
                  <div style={s(`display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:14px`)}>
                    {event.challenges.map((c) => <ChallengeTile key={c.slug} c={c} event={event} />)}
                  </div>
                )}
              </div>

              <div style={s(`display:flex;flex-direction:column;gap:16px`)}>
                <div className="card" style={s(`padding:20px`)}>
                  <div className="eyebrow" style={s(`margin-bottom:10px`)}>Your progress</div>
                  {!event.registered ? (
                    event.phase === "ended" ? (
                      <p style={s(`font-size:12.5px;color:#6a6480`)}>You didn&apos;t take part in this event.</p>
                    ) : (
                      <>
                        <p style={s(`font-size:12.5px;color:#6a6480;line-height:1.5`)}>Register to play the challenges and appear on the scoreboard.</p>
                        <button type="button" className="btn btn-v btn-s" style={s(`width:100%;margin-top:12px`)} disabled={busy} onClick={register}>
                          {busy ? "Registering…" : "Register"}
                        </button>
                      </>
                    )
                  ) : (
                    <>
                      <div style={s(`display:flex;justify-content:space-between;font-size:13px;font-weight:600`)}>
                        <span>{event.myScore} pts</span>
                        <span style={s(`color:#9a8fb5`)}>certificate at {event.minScore}</span>
                      </div>
                      <div style={s(`height:8px;border-radius:99px;background:rgba(124,58,237,.12);margin-top:8px;overflow:hidden`)}>
                        <div style={s(`height:100%;width:${pct}%;background:${event.reachedMinScore ? "#3ec98a" : "#7c3aed"};border-radius:99px`)} />
                      </div>
                      <p style={s(`font-size:12px;color:${event.reachedMinScore ? "#1f8a55" : "#6a6480"};margin-top:8px;font-weight:${event.reachedMinScore ? 700 : 400}`)}>
                        {event.reachedMinScore
                          ? "Certificate score reached."
                          : event.phase === "ended"
                            ? "The event has ended below the certificate score."
                            : `${Math.max(0, event.minScore - event.myScore)} more points for the certificate.`}
                        {" "}{event.mySolves} solved.
                      </p>
                      <EventCertificate event={event} onClaimed={load} />
                    </>
                  )}
                </div>

                <div className="card" style={s(`padding:20px`)}>
                  <div className="eyebrow" style={s(`margin-bottom:12px`)}>Scoreboard</div>
                  {!board || board.entries.length === 0 ? (
                    <p style={s(`font-size:12.5px;color:#9a8fb5`)}>{event.phase === "upcoming" ? "Opens when the event starts." : "No solves yet."}</p>
                  ) : (
                    <div style={s(`display:flex;flex-direction:column;gap:10px;font-size:12.5px`)}>
                      {board.entries.slice(0, 10).map((e) => (
                        <div key={e.rank} style={s(e.isMe ? `display:flex;gap:10px;background:rgba(124,58,237,.1);border-radius:7px;padding:6px;margin:-3px` : `display:flex;gap:10px`)}>
                          <span style={s(`width:18px;color:${e.isMe ? "#5b21b6" : "#9a8fb5"};font-weight:700`)}>{e.rank}</span>
                          <span style={s(`flex:1;font-weight:${e.isMe ? 700 : 600};${e.isMe ? "color:#5b21b6" : ""}`)}>{e.isMe ? `${e.name} (you)` : e.name}</span>
                          <span style={s(`color:${e.isMe ? "#5b21b6" : "#9a8fb5"};font-weight:${e.isMe ? 700 : 400}`)}>{e.score}</span>
                        </div>
                      ))}
                      {board.me && board.me.rank > 10 && (
                        <div style={s(`display:flex;gap:10px;background:rgba(124,58,237,.1);border-radius:7px;padding:6px;margin:-3px`)}>
                          <span style={s(`width:18px;color:#5b21b6;font-weight:700`)}>{board.me.rank}</span>
                          <span style={s(`flex:1;font-weight:700;color:#5b21b6`)}>you</span>
                          <span style={s(`color:#5b21b6;font-weight:700`)}>{board.me.score}</span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </AppShell>
  );
}
