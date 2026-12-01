import Link from "next/link";
import { Icon } from "@/components/Icon";
import { shortDay, timeAgo, type Dashboard, type Difficulty } from "@/lib/dashboard";
import { eventHref, type ArenaEvent } from "@/lib/arena";

// Dashboard charts, limited to the Cyber Range and CTF Arena events:
// flags per week, challenges by difficulty, event scores vs the
// certificate score, and recent captures.

const DIFF: { k: Difficulty; l: string; c: string }[] = [
  { k: "easy", l: "Easy", c: "#2dd4a7" },
  { k: "medium", l: "Medium", c: "#f5a524" },
  { k: "hard", l: "Hard", c: "#fb7185" },
  { k: "insane", l: "Insane", c: "#7c3aed" },
];

/** A round axis maximum and its tick step, e.g. 137 -> { max: 150, step: 50 } */
function niceScale(value: number, ticks = 4) {
  const raw = Math.max(value, 1) / ticks;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) || 10 * mag;
  return { max: step * ticks, step };
}

/* ── flags captured per week ───────────────────────────── */
function FlagBars({ weeks }: { weeks: Dashboard["weekly"] }) {
  const W = 620, H = 220, pad = { t: 18, r: 10, b: 28, l: 30 };
  const { max, step } = niceScale(Math.max(...weeks.map((w) => w.flags), 4), 4);
  const bw = (W - pad.l - pad.r) / weeks.length;
  const y = (v: number) => pad.t + (1 - v / max) * (H - pad.t - pad.b);
  const ticks = Array.from({ length: Math.round(max / step) + 1 }, (_, i) => i * step);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="da-svg" role="img" aria-label="Flags captured per week">
      <defs>
        <linearGradient id="dx-flag" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fb7185" /><stop offset="1" stopColor="#7c3aed" />
        </linearGradient>
      </defs>
      {ticks.map((g) => (
        <g key={g}>
          <line x1={pad.l} x2={W - pad.r} y1={y(g)} y2={y(g)} stroke="rgba(124,58,237,.12)" />
          <text x={pad.l - 8} y={y(g) + 3} textAnchor="end" className="da-tick">{g}</text>
        </g>
      ))}
      {weeks.map((w, i) => {
        const x = pad.l + i * bw + bw * 0.22;
        const last = i === weeks.length - 1;
        return (
          <g key={w.week}>
            {w.flags > 0 && (
              <rect x={x} y={y(w.flags)} width={bw * 0.56} height={y(0) - y(w.flags)} rx="6" fill="url(#dx-flag)" opacity={last ? 1 : 0.75} className="dx-bar" style={{ animationDelay: `${i * 60}ms` }}>
                <title>{`Week of ${shortDay(w.week)}: ${w.flags} flag${w.flags === 1 ? "" : "s"}`}</title>
              </rect>
            )}
            {w.flags > 0 && <text x={x + bw * 0.28} y={y(w.flags) - 6} textAnchor="middle" className="da-tick" fontWeight="700">{w.flags}</text>}
            <text x={x + bw * 0.28} y={H - 8} textAnchor="middle" className="da-tick" fontWeight={last ? 700 : 400}>{last ? "This wk" : shortDay(w.week)}</text>
          </g>
        );
      })}
    </svg>
  );
}

/* ── challenges by difficulty ──────────────────────────── */
function Donut({ ctf }: { ctf: Dashboard["ctf"] }) {
  const total = ctf.solved;
  const pct = ctf.total ? Math.round((total / ctf.total) * 100) : 0;
  const R = 54, C = 2 * Math.PI * R, gap = total > 1 ? 4 : 0;
  let off = 0;
  return (
    <svg viewBox="0 0 150 150" className="da-svg da-sq" role="img" aria-label="Challenges solved by difficulty">
      <circle cx="75" cy="75" r={R} fill="none" stroke="rgba(124,58,237,.09)" strokeWidth="16" />
      {total > 0 && (
        <g transform="rotate(-90 75 75)">
          {DIFF.filter((d) => ctf.byDifficulty[d.k] > 0).map((d) => {
            const len = (ctf.byDifficulty[d.k] / total) * C;
            const el = <circle key={d.k} cx="75" cy="75" r={R} fill="none" stroke={d.c} strokeWidth="16" strokeLinecap="round" strokeDasharray={`${Math.max(len - gap, 0)} ${C - len + gap}`} strokeDashoffset={-off}><title>{`${d.l}: ${ctf.byDifficulty[d.k]}`}</title></circle>;
            off += len;
            return el;
          })}
        </g>
      )}
      <text x="75" y="69" textAnchor="middle" className="da-big">{total}</text>
      <text x="75" y="86" textAnchor="middle" className="da-tick">solved</text>
      <text x="75" y="100" textAnchor="middle" className="da-tick" style={{ fill: "#7c3aed", fontWeight: 700 }}>{pct}% of {ctf.total}</text>
    </svg>
  );
}

/* ── my CTF events: score vs certificate score ─────────── */
function EventScores({ events }: { events: ArenaEvent[] }) {
  const mine = events
    .filter((e) => e.registered && e.phase !== "upcoming")
    .sort((a, b) => b.startsAt.localeCompare(a.startsAt))
    .slice(0, 5);
  if (mine.length === 0) {
    return (
      <div className="da-empty dx-empty">
        <span>Join a CTF Arena event to see your score against its certificate score here.</span>
        <Link href="/ctf" className="btn btn-v btn-s">Browse events</Link>
      </div>
    );
  }
  const max = Math.max(...mine.map((e) => Math.max(e.myScore, e.minScore)), 1);
  return (
    <ul className="dx-ev-bars">
      {mine.map((e, i) => {
        const done = e.reachedMinScore;
        return (
          <li key={e.id} style={{ ["--i" as string]: i }}>
            <div className="dx-ev-top">
              <Link href={eventHref(e.id)} className="dx-ev-name">{e.title}</Link>
              {e.phase === "live" && <span className="dx-live"><i />Live</span>}
              <span className={`dx-ev-score${done ? " ok" : ""}`}>{e.myScore} <small>/ {e.minScore} pts</small></span>
            </div>
            <div className="dx-ev-track">
              <i className={done ? "ok" : ""} style={{ width: `${Math.max((e.myScore / max) * 100, 1.5)}%` }} />
              <b style={{ left: `${(e.minScore / max) * 100}%` }} title={`Certificate at ${e.minScore} pts`} />
            </div>
            <div className="dx-ev-sub">
              {e.mySolves} solved · {done ? (e.certificate ? "certificate claimed" : "certificate score reached") : `${Math.max(0, e.minScore - e.myScore)} pts to the certificate`}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/* ── recent captures ───────────────────────────────────── */
function RecentCaptures({ items }: { items: Dashboard["recent"] }) {
  const flags = items.filter((r) => r.kind === "flag").slice(0, 6);
  if (flags.length === 0) {
    return <p className="da-empty">No flags yet. Capture one in the Cyber Range and it shows up here.</p>;
  }
  return (
    <ul className="da-recent">
      {flags.map((r, i) => (
        <li key={`${r.at}-${i}`}>
          <span className="da-recent-ic" style={{ color: "#f43f5e", background: "#f43f5e1a" }}><Icon name="ic-flag" size={14} /></span>
          <span className="dx-rc-t">
            <span className="da-recent-label">{r.label.replace(/^Captured the flag · /, "")}</span>
            <small>{timeAgo(r.at)}</small>
          </span>
          <span className="da-recent-gain">+{r.points} pts</span>
        </li>
      ))}
    </ul>
  );
}

/* ── section ───────────────────────────────────────────── */
export function DashAnalytics({ data, events }: { data: Dashboard; events: ArenaEvent[] | null }) {
  const flags = data.weekly.reduce((s, w) => s + w.flags, 0);
  return (
    <section className="da" aria-label="Analytics">
      <div className="da-grid dx-grid">
        <div className="dq-card da-card da-w2">
          <div className="da-h"><b>Flags captured per week</b><span>{flags} in the last {data.weekly.length} weeks in the Cyber Range</span></div>
          <FlagBars weeks={data.weekly} />
        </div>
        <div className="dq-card da-card">
          <div className="da-h"><b>Challenges by difficulty</b><span>{data.ctf.solved} solved of {data.ctf.total} in the Cyber Range</span></div>
          <Donut ctf={data.ctf} />
          <div className="da-legend">
            {DIFF.filter((d) => data.ctf.totalByDifficulty[d.k] > 0).map((d) => (
              <span key={d.k}><i style={{ background: d.c }} />{d.l} · {data.ctf.byDifficulty[d.k]}/{data.ctf.totalByDifficulty[d.k]}</span>
            ))}
          </div>
        </div>
        <div className="dq-card da-card da-w2">
          <div className="da-h"><b>CTF event scores</b><span>Your points against each event&apos;s certificate score (marker)</span></div>
          {events ? <EventScores events={events} /> : <p className="da-empty">Loading events…</p>}
        </div>
        <div className="dq-card da-card">
          <div className="da-h"><b>Recent captures</b><span>Your latest flags</span></div>
          <RecentCaptures items={data.recent} />
        </div>
      </div>
    </section>
  );
}
