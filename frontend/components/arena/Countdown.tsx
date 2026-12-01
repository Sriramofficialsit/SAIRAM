"use client";

import { countdownParts } from "@/lib/arena";

// Big D / H / M / S countdown for CTF Arena events (ctf-events.css, cd-*).
// Each digit group re-mounts when it changes, which replays the flip.

const pad = (n: number) => String(n).padStart(2, "0");

export function Countdown({ to, now, tone = "violet", size = "lg" }: { to: string; now: number; tone?: "violet" | "soft"; size?: "lg" | "sm" }) {
  const { d, h, m, s } = countdownParts(to, now);
  const parts = [
    { v: d, label: "days" },
    { v: h, label: "hrs" },
    { v: m, label: "min" },
    { v: s, label: "sec" },
  ];
  return (
    <div className={`cd cd-${tone} cd-${size}`} role="timer" aria-label={`${d} days ${h} hours ${m} minutes ${s} seconds`}>
      {parts.map((p, i) => (
        <div key={p.label} className="cd-cell">
          <div className="cd-box">
            <span key={p.v} className="cd-num disp">{i === 0 ? p.v : pad(p.v)}</span>
          </div>
          <small>{p.label}</small>
        </div>
      ))}
    </div>
  );
}
