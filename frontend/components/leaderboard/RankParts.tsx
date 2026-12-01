"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/Icon";
import { UserAvatar } from "@/components/UserAvatar";
import { profileHref } from "@/lib/profile";

// Shared by the Leaderboard (/leaderboard) and CTF Arena events (/ctf,
// /ctf/event): the animated podium, the ranked list and a count-up number.
// Styles live in leaderboard.css (rk-* classes).

export type RankRow = {
  rank: number;
  name: string;
  avatar: string | null;
  value: number;
  /** small grey line under the name: "LV 4 · Operator", "3 solves" */
  detail?: string;
  me: boolean;
};

const fmt = (n: number) => n.toLocaleString();

const reducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/** Counts from the previous value up (or down) to `value` */
export function CountUp({ value, duration = 900 }: { value: number; duration?: number }) {
  const [shown, setShown] = useState(value);
  const from = useRef(0);

  useEffect(() => {
    const start = from.current;
    from.current = value;
    if (reducedMotion() || start === value) {
      setShown(value);
      return;
    }
    let raf = 0;
    const t0 = performance.now();
    const tick = (t: number) => {
      const p = Math.min(1, (t - t0) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setShown(Math.round(start + (value - start) * eased));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, duration]);

  return <>{fmt(shown)}</>;
}

const PLACES = [
  { cls: "gold", icon: "ic-crown", label: "1st" },
  { cls: "silver", icon: "ic-medal", label: "2nd" },
  { cls: "bronze", icon: "ic-medal", label: "3rd" },
];

/**
 * The top three on steps, laid out 2 · 1 · 3. `animKey` replays the entrance
 * when the board changes.
 */
export function Podium({ rows, unit, animKey, compact = false }: { rows: RankRow[]; unit: string; animKey?: string; compact?: boolean }) {
  const top = rows.slice(0, 3);
  // 2nd, 1st, 3rd (only the places that exist)
  const order = [1, 0, 2].filter((i) => top[i]);

  return (
    <div key={animKey} className={`rk-podium${compact ? " compact" : ""}`}>
      <div className="rk-podium-glow" aria-hidden="true" />
      {order.map((i) => {
        const e = top[i];
        const place = PLACES[i];
        return (
          <div key={`${e.name}-${i}`} className={`rk-pod ${place.cls}${e.me ? " me" : ""}`} style={{ ["--d" as string]: `${[1, 0, 2].indexOf(i) * 0.12}s` }}>
            <div className="rk-pod-who">
              {i === 0 && <span className="rk-crown"><Icon name="ic-crown" size={compact ? 18 : 24} /></span>}
              <span className="rk-pod-av">
                <UserAvatar avatar={e.avatar} name={e.name} fallback="mascot" className="avatar" />
                <span className="rk-pod-badge">{e.rank}</span>
              </span>
              <Link href={profileHref(e.name)} className="disp rk-pod-name" title={e.name}>
                {e.name}{e.me && <em> you</em>}
              </Link>
              <div className="rk-pod-val"><CountUp value={e.value} /> <small>{unit}</small></div>
              {e.detail && !compact && <span className="rk-detail">{e.detail}</span>}
            </div>
            <div className="rk-step">
              <span className="rk-step-shine" aria-hidden="true" />
              <Icon name={place.icon} size={compact ? 16 : 20} />
              <span className="disp">{place.label}</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** Ranked rows with a bar against the leader. `gapBeforeLast` adds "···" before a far-down own row. */
export function RankList({ rows, unit, leader, animKey, gapBeforeLast = false }: { rows: RankRow[]; unit: string; leader: number; animKey?: string; gapBeforeLast?: boolean }) {
  const max = Math.max(leader, 1);
  return (
    <ol key={animKey} className="rk-list" aria-label="Rankings">
      {rows.map((e, i) => (
        <li key={`${e.name}-${e.rank}`} style={{ ["--i" as string]: Math.min(i, 14) }}>
          {gapBeforeLast && i === rows.length - 1 && e.me && <div className="rk-gap" aria-hidden="true">···</div>}
          <div className={`rk-row${e.me ? " me" : ""}${e.rank <= 10 ? " top10" : ""}`}>
            <span className="rk-rank">{e.rank}</span>
            <span className="rk-who">
              <UserAvatar avatar={e.avatar} name={e.name} fallback="mascot" className="avatar" />
              <span className="rk-who-t">
                <Link href={profileHref(e.name)} className="rk-name">{e.name}{e.me && <em> you</em>}</Link>
                {e.detail && <span className="rk-detail">{e.detail}</span>}
              </span>
            </span>
            <span className="rk-bar"><i style={{ width: `${Math.max(Math.round((e.value / max) * 100), 2)}%` }} /></span>
            <span className="rk-val">{fmt(e.value)} <small>{unit}</small></span>
          </div>
        </li>
      ))}
    </ol>
  );
}
