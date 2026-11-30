"use client";

import { useState } from "react";
import Link from "next/link";
import { s } from "@/lib/style";
import { eventHref, formatWhen, timeUntil, type ArenaEvent } from "@/lib/arena";
import { downloadCertificatePdf } from "@/lib/certificates";

// The event certificate on the card: download it, or claim it on the event page
function CardCertificate({ event }: { event: ArenaEvent }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const cert = event.certificate;

  if (cert && cert.status === "revoked") {
    return <div style={s(`font-size:12px;color:#b4323a;font-weight:600`)}>Your certificate for this event was revoked.</div>;
  }
  if (cert) {
    const download = async () => {
      setBusy(true);
      setError("");
      try {
        await downloadCertificatePdf(cert.serial);
      } catch (e) {
        setError((e as Error).message);
      } finally {
        setBusy(false);
      }
    };
    return (
      <div style={s(`display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:10px 12px;border-radius:10px;background:rgba(62,201,138,.1)`)}>
        <span style={s(`flex:1;min-width:140px;font-size:12.5px;font-weight:700;color:#1f8a55`)}>Certificate earned <span className="mono" style={s(`font-weight:600;color:#4a3d6b`)}>{cert.serial}</span></span>
        <button type="button" className="btn btn-v btn-s" onClick={download} disabled={busy}>{busy ? "Preparing…" : "Download PDF"}</button>
        {error && <span role="alert" style={s(`width:100%;font-size:11.5px;color:#b4323a`)}>{error}</span>}
      </div>
    );
  }
  if (event.reachedMinScore) {
    return (
      <div style={s(`display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:10px 12px;border-radius:10px;background:rgba(124,58,237,.08)`)}>
        <span style={s(`flex:1;min-width:140px;font-size:12.5px;font-weight:700;color:#5b21b6`)}>You reached the certificate score</span>
        <Link href={eventHref(event.id)} className="btn btn-v btn-s">Claim certificate</Link>
      </div>
    );
  }
  return null;
}

export const PHASE_BADGE: Record<string, { label: string; cls: string }> = {
  live: { label: "Live now", cls: "st-ok" },
  upcoming: { label: "Upcoming", cls: "st-info" },
  ended: { label: "Ended", cls: "st-v" },
};

/** One event in the CTF Arena list */
export function EventCard({ event, now, onRegister, busy }: { event: ArenaEvent; now: number; onRegister: (e: ArenaEvent) => void; busy: boolean }) {
  const badge = PHASE_BADGE[event.phase];
  const when =
    event.phase === "upcoming" ? `Starts in ${timeUntil(event.startsAt, now)}`
    : event.phase === "live" ? `Ends in ${timeUntil(event.endsAt, now)}`
    : `Ended ${formatWhen(event.endsAt)}`;

  return (
    <div className="card lift" style={s(`padding:20px;display:flex;flex-direction:column;gap:10px`)}>
      <div style={s(`display:flex;align-items:center;justify-content:space-between;gap:8px`)}>
        <span className={`st ${badge.cls}`}>{badge.label}</span>
        <span style={s(`font-size:12px;font-weight:700;color:${event.phase === "live" ? "#1f8a55" : "#6a6480"}`)}>{when}</span>
      </div>
      <h3 className="disp" style={s(`font-size:17px;font-weight:600;line-height:1.3`)}>{event.title}</h3>
      <div style={s(`font-size:12px;color:#7a7489`)}>{formatWhen(event.startsAt)} → {formatWhen(event.endsAt)}</div>
      <div style={s(`display:flex;gap:6px;flex-wrap:wrap`)}>
        <span className="chip">{event.challengeCount} challenge{event.challengeCount === 1 ? "" : "s"}</span>
        <span className="chip">{event.participants} player{event.participants === 1 ? "" : "s"}</span>
        <span className="chip">Certificate at {event.minScore} pts</span>
        {event.collegeOnly && <span className="chip">Your college</span>}
      </div>

      {event.registered && event.phase !== "upcoming" && (
        <div style={s(`font-size:12.5px;color:${event.reachedMinScore ? "#1f8a55" : "#4a3d6b"};font-weight:600`)}>
          Your score: {event.myScore} pts · {event.mySolves} solved{event.reachedMinScore ? " · certificate score reached" : ""}
        </div>
      )}

      {event.registered && <CardCertificate event={event} />}

      <div style={s(`display:flex;gap:8px;margin-top:auto;padding-top:6px`)}>
        {!event.registered && event.phase !== "ended" ? (
          <button type="button" className="btn btn-v btn-s" style={s(`flex:1`)} disabled={busy} onClick={() => onRegister(event)}>
            {busy ? "Registering…" : "Register"}
          </button>
        ) : event.registered && event.phase !== "ended" ? (
          <span className="btn btn-g btn-s" style={s(`flex:1;text-align:center;cursor:default;color:#1f8a55`)}>Registered</span>
        ) : null}
        <Link href={eventHref(event.id)} className={`btn ${event.registered && event.phase === "live" ? "btn-v" : "btn-g"} btn-s`} style={s(`flex:1;text-align:center`)}>
          {event.phase === "live" && event.registered ? "Play" : event.phase === "ended" ? "Results" : "Details"}
        </Link>
      </div>
    </div>
  );
}
