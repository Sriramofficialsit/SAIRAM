"use client";

import { useState } from "react";
import Link from "next/link";
import { Icon } from "@/components/Icon";
import { eventElapsedPct, eventHref, formatWhen, timeUntil, type ArenaEvent } from "@/lib/arena";
import { downloadCertificatePdf } from "@/lib/certificates";

// The event certificate on the card: download it, or claim it on the event page
function CardCertificate({ event }: { event: ArenaEvent }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const cert = event.certificate;

  if (cert && cert.status === "revoked") {
    return <div className="ec-cert no">Your certificate for this event was revoked.</div>;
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
      <div className="ec-cert ok">
        <Icon name="ic-award" size={16} />
        <span>Certificate earned <span className="mono">{cert.serial}</span></span>
        <button type="button" className="btn btn-v btn-s" onClick={download} disabled={busy}>{busy ? "Preparing…" : "PDF"}</button>
        {error && <span role="alert" className="ec-err">{error}</span>}
      </div>
    );
  }
  if (event.reachedMinScore) {
    return (
      <div className="ec-cert ready">
        <Icon name="ic-award" size={16} />
        <span>Certificate score reached</span>
        <Link href={eventHref(event.id)} className="btn btn-v btn-s">Claim</Link>
      </div>
    );
  }
  return null;
}

export const PHASE_BADGE: Record<string, { label: string; cls: string }> = {
  live: { label: "Live now", cls: "st-no" },
  upcoming: { label: "Upcoming", cls: "st-info" },
  ended: { label: "Ended", cls: "st-v" },
};

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** One event in the CTF Arena list */
export function EventCard({ event, now, onRegister, busy, index = 0 }: { event: ArenaEvent; now: number; onRegister: (e: ArenaEvent) => void; busy: boolean; index?: number }) {
  const when =
    event.phase === "upcoming" ? `Starts in ${timeUntil(event.startsAt, now)}`
    : event.phase === "live" ? `Ends in ${timeUntil(event.endsAt, now)}`
    : `Ended ${formatWhen(event.endsAt)}`;
  const certPct = event.minScore > 0 ? Math.min(100, (event.myScore / event.minScore) * 100) : event.reachedMinScore ? 100 : 0;

  return (
    <article className={`ec ec-${event.phase}`} style={{ ["--i" as string]: Math.min(index, 8) }}>
      <div className="ec-top">
        <span className="ec-top-art" aria-hidden="true" />
        <span className={`ec-phase ${event.phase}`}>
          {event.phase === "live" ? <span className="ctf-dot" /> : <Icon name={event.phase === "upcoming" ? "ic-cal" : "ic-check"} size={12} />}
          {PHASE_BADGE[event.phase].label}
        </span>
        <span className="ec-when"><Icon name="ic-clock" size={13} />{when}</span>
        {event.phase === "live" && <span className="ec-elapsed" aria-hidden="true"><i style={{ width: `${eventElapsedPct(event, now)}%` }} /></span>}
      </div>

      <div className="ec-body">
        <h3 className="disp">{event.title}</h3>
        <div className="ec-dates">{formatWhen(event.startsAt)} → {formatWhen(event.endsAt)}</div>
        <div className="ec-stats">
          <span><Icon name="ic-flag" size={13} />{plural(event.challengeCount, "challenge")}</span>
          <span><Icon name="ic-users" size={13} />{plural(event.participants, "player")}</span>
          <span><Icon name="ic-award" size={13} />Cert at {event.minScore}</span>
          {event.collegeOnly && <span className="college"><Icon name="ic-shield" size={13} />Your college</span>}
        </div>

        {event.registered && event.phase !== "upcoming" && (
          <div className="ec-score">
            <div><b>{event.myScore} pts</b><span>{event.mySolves} solved</span></div>
            <div className="ec-bar"><i className={event.reachedMinScore ? "done" : ""} style={{ width: `${Math.max(certPct, 2)}%` }} /></div>
          </div>
        )}

        {event.registered && <CardCertificate event={event} />}

        <div className="ec-actions">
          {!event.registered && event.phase !== "ended" ? (
            <button type="button" className="btn btn-v btn-s" disabled={busy} onClick={() => onRegister(event)}>
              {busy ? "Registering…" : "Register"}
            </button>
          ) : event.registered && event.phase !== "ended" ? (
            <span className="ec-registered"><Icon name="ic-check" size={14} />Registered</span>
          ) : null}
          <Link href={eventHref(event.id)} className={`btn ${event.registered && event.phase === "live" ? "btn-v" : "btn-g"} btn-s`}>
            {event.phase === "live" && event.registered ? "Play" : event.phase === "ended" ? "Results" : "Details"}
            <Icon name="ic-arrow" size={14} />
          </Link>
        </div>
      </div>
    </article>
  );
}
