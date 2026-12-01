import type { CSSProperties } from "react";
import Link from "next/link";
import { Icon } from "@/components/Icon";
import type { Dashboard } from "@/lib/dashboard";
import { rangeRank, type ArenaEvent } from "@/lib/arena";
import type { Overview } from "@/lib/certificates";
import type { Leaderboard } from "@/lib/leaderboard";

// Dashboard KPI tiles: Cyber Range, Leaderboard, CTF Arena events, Certificates

type Tone = CSSProperties & Record<`--${string}`, string | number>;
const tone = (c: string, c2: string) => ({ "--c": c, "--c2": c2 }) as Tone;

function Ring({ pct }: { pct: number }) {
  const r = 26, len = 2 * Math.PI * r;
  return (
    <svg className="lg-ring" viewBox="0 0 64 64" aria-hidden="true">
      <defs>
        <linearGradient id="lg-ring-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fda4af" /><stop offset="1" stopColor="#e11d48" />
        </linearGradient>
      </defs>
      <circle cx="32" cy="32" r={r} className="lg-ring-track" />
      <circle cx="32" cy="32" r={r} className="lg-ring-fill" stroke="url(#lg-ring-g)"
        strokeDasharray={`${(pct / 100) * len} ${len}`} transform="rotate(-90 32 32)" />
    </svg>
  );
}

const Delta = ({ n, unit }: { n: number; unit: string }) =>
  n > 0 ? <span className="lg-delta">▲ {n} {unit}</span> : null;

export function KpiRow({ data, events, certs, board }: { data: Dashboard; events: ArenaEvent[] | null; certs: Overview | null; board: Leaderboard | null }) {
  const { ctf, thisWeek } = data;
  // Same ranking as /leaderboard (Range points board) when it has loaded
  const lbRank = board ? board.me?.rank ?? null : ctf.rank;
  const lbPlayers = board ? board.players : ctf.players;
  const solvedPct = ctf.total ? Math.round((ctf.solved / ctf.total) * 100) : 0;
  const rank = rangeRank(ctf.points);
  const registered = events?.filter((e) => e.registered).length ?? 0;
  const live = events?.filter((e) => e.phase === "live").length ?? 0;
  const upcoming = events?.filter((e) => e.phase === "upcoming").length ?? 0;
  // CTF event certificates only
  const issued = certs ? certs.events.filter((c) => c.status === "valid").length : null;
  const ready = events?.filter((e) => e.reachedMinScore && !e.certificate).length ?? 0;

  return (
    <section className="lg-kpis" aria-label="Your stats">
      <span className="lg-orb o1" /><span className="lg-orb o2" /><span className="lg-orb o3" />

      {/* Cyber Range: challenges solved */}
      <Link href="/range" className="lg-tile dx-tile" style={tone("#f43f5e", "#fda4af")}>
        <header><span className="lg-ic"><Icon name="ic-term" /></span><Delta n={thisWeek.flags} unit="this week" /></header>
        <div className="lg-ring-wrap">
          <Ring pct={solvedPct} />
          <div><b className="lg-val">{ctf.solved}<small> / {ctf.total}</small></b><span className="lg-label">Range challenges</span></div>
        </div>
        <footer className="lg-foot">{ctf.solved === ctf.total && ctf.total > 0 ? "Every flag captured" : `${ctf.total - ctf.solved} left to capture`}</footer>
      </Link>

      {/* Cyber Range: points and rank title */}
      <Link href="/range" className="lg-tile dx-tile" style={tone("#7c3aed", "#a78bfa")}>
        <header><span className="lg-ic"><Icon name="ic-zap" /></span><span className="lg-delta">{rank.title}</span></header>
        <b className="lg-val">{ctf.points.toLocaleString()}<small> pts</small></b>
        <span className="lg-label">Range points</span>
        <div className="lg-xp" role="progressbar" aria-valuenow={rank.pct} aria-valuemin={0} aria-valuemax={100} aria-label="Progress to the next rank">
          <i style={{ width: `${rank.pct}%` }} />
        </div>
        <footer className="lg-foot">{rank.next ? <><span>{rank.toNext} to {rank.next.title}</span><span>{rank.pct}%</span></> : "Top rank reached"}</footer>
      </Link>

      {/* Leaderboard */}
      <Link href="/leaderboard" className="lg-tile lg-rank dx-tile" style={tone("#6366f1", "#a5b4fc")}>
        <header><span className="lg-ic"><Icon name="ic-crown" /></span></header>
        <b className="lg-val">{lbRank ? <><small>#</small>{lbRank}</> : "–"}</b>
        <span className="lg-label">Leaderboard rank{lbPlayers ? ` of ${lbPlayers}` : ""}</span>
        <footer className="lg-foot">{lbRank ? (lbRank === 1 ? "You lead the Range board" : "By Cyber Range points") : "Capture a flag to join the board"}</footer>
      </Link>

      {/* CTF Arena events */}
      <Link href="/ctf" className="lg-tile dx-tile" style={tone("#0ea5e9", "#7dd3fc")}>
        <header>
          <span className="lg-ic"><Icon name="ic-swords" /></span>
          {live > 0 && <span className="lg-delta dx-live-chip"><i />{live} live</span>}
        </header>
        <b className="lg-val">{events ? registered : "–"}<small> joined</small></b>
        <span className="lg-label">CTF events</span>
        <footer className="lg-foot">{events ? `${live} live · ${upcoming} upcoming` : "Loading events…"}</footer>
      </Link>

      {/* Certificates */}
      <Link href="/certificates" className="lg-tile dx-tile" style={tone("#f59e0b", "#fcd34d")}>
        <header><span className="lg-ic"><Icon name="ic-award" /></span>{ready > 0 && <span className="lg-delta">{ready} ready to claim</span>}</header>
        <b className="lg-val">{issued ?? "–"}</b>
        <span className="lg-label">Certificates earned</span>
        <footer className="lg-foot">{certs ? (ready > 0 ? "Claim it on the event page" : issued ? "Verifiable and downloadable" : "Earn one in a CTF event") : "Loading…"}</footer>
      </Link>
    </section>
  );
}
