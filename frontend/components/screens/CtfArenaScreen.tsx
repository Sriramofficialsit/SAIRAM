"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { s } from "@/lib/style";
import { apiFetch } from "@/lib/auth";
import type { ArenaEvent } from "@/lib/arena";
import { EventCard } from "@/components/arena/EventCard";
import { useNow } from "@/components/arena/useNow";

// The CTF Arena (/ctf): limited-time events that admins build from Cyber
// Range challenges, each with its own scoreboard and certificate
// (GET /api/ctf/events). The always-open library is the Cyber Range (/range).

const STEPS = [
  { icon: "ic-clock", title: "Timed events", text: "Each event opens and closes at set times. Register, then play while it's live." },
  { icon: "ic-flag", title: "Fresh challenges", text: "A mix of Range favourites and new challenges revealed when the event starts." },
  { icon: "ic-award", title: "Earn a certificate", text: "Reach the event's minimum score to claim a verifiable certificate." },
];

const SECTIONS: { phase: ArenaEvent["phase"]; title: string }[] = [
  { phase: "live", title: "Live now" },
  { phase: "upcoming", title: "Upcoming" },
  { phase: "ended", title: "Past events" },
];

export default function CtfArenaScreen() {
  const [events, setEvents] = useState<ArenaEvent[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [loadedAt, setLoadedAt] = useState(0);
  const now = useNow();

  const load = useCallback(async () => {
    setLoadedAt(Date.now());
    try {
      const r = await apiFetch("/api/ctf/events");
      const d = await r.json().catch(() => ({}));
      if (r.status === 401) throw new Error("Sign in to see the CTF Arena events.");
      if (!r.ok) throw new Error(d.message || "Could not load the events.");
      setEvents(d.events);
      setError("");
    } catch (e) {
      setError(e instanceof TypeError ? "Could not reach the server." : (e as Error).message);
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

  return (
    <div data-screen>
      <div style={s(`display:flex;align-items:flex-start;justify-content:space-between;gap:24px;margin-bottom:24px`)}>
        <div>
          <div className="eyebrow" style={s(`margin-bottom:8px`)}>Capture the flag</div>
          <h1 className="disp" style={s(`font-size:30px;font-weight:600`)}>CTF <span className="grad">Arena</span></h1>
          <p className="lead" style={s(`margin-top:8px`)}>Limited-time events with their own scoreboard and certificate</p>
        </div>
        <img src="/bird-head.jpg" alt="mascot" className="float" style={s(`width:66px;height:66px;border-radius:18px;object-fit:cover;border:1px solid rgba(124,58,237,.2)`)} />
      </div>

      <div style={s(`display:grid;grid-template-columns:minmax(0,1fr) 320px;gap:20px;align-items:start`)}>
        <div style={s(`display:flex;flex-direction:column;gap:22px`)}>
          {error && <div className="card" style={s(`padding:16px;color:#b4323a;font-size:13px`)}>{error}</div>}
          {!events && !error && <p style={s(`font-size:13px;color:#9a8fb5`)}>Loading events…</p>}

          {events && events.length === 0 && (
            <div>
              <div className="eyebrow" style={s(`margin-bottom:12px`)}>Events</div>
              <div className="card" style={s(`padding:28px;text-align:center`)}>
                <svg className="ic" viewBox="0 0 24 24" style={s(`width:34px;height:34px;stroke:#7c3aed;display:block;margin:0 auto`)}><use href="#ic-clock" /></svg>
                <h3 className="disp" style={s(`font-size:17px;font-weight:600;margin-top:10px`)}>No events scheduled yet</h3>
                <p style={s(`font-size:13px;color:#6a6480;margin:8px auto 0;max-width:420px;line-height:1.55`)}>
                  Upcoming and live events will appear here. Until then, sharpen your skills on the challenges in the Cyber Range.
                </p>
                <Link href="/range" className="btn btn-v btn-s" style={s(`margin-top:16px;display:inline-block`)}>Open the Cyber Range</Link>
              </div>
            </div>
          )}

          {events && SECTIONS.map(({ phase, title }) => {
            const list = events.filter((e) => e.phase === phase);
            if (list.length === 0) return null;
            return (
              <section key={phase}>
                <div className="eyebrow" style={s(`margin-bottom:12px`)}>{title}</div>
                <div style={s(`display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:16px`)}>
                  {list.map((e) => <EventCard key={e.id} event={e} now={now} busy={busy === e.id} onRegister={register} />)}
                </div>
              </section>
            );
          })}
        </div>

        <div className="card" style={s(`padding:20px`)}>
          <div className="eyebrow" style={s(`margin-bottom:12px`)}>How events work</div>
          <div style={s(`display:flex;flex-direction:column;gap:14px`)}>
            {STEPS.map((step) => (
              <div key={step.title} style={s(`display:flex;gap:12px;align-items:flex-start`)}>
                <svg className="ic" viewBox="0 0 24 24" style={s(`width:18px;height:18px;stroke:#7c3aed;flex:none;margin-top:2px`)}><use href={`#${step.icon}`} /></svg>
                <div>
                  <div style={s(`font-size:13px;font-weight:600`)}>{step.title}</div>
                  <div style={s(`font-size:12px;color:#6a6480;line-height:1.5;margin-top:2px`)}>{step.text}</div>
                </div>
              </div>
            ))}
          </div>
          <Link href="/range" style={s(`display:block;margin-top:16px;font-size:12.5px;font-weight:600;color:#6d28d9`)}>Practise in the Cyber Range →</Link>
        </div>
      </div>
    </div>
  );
}
