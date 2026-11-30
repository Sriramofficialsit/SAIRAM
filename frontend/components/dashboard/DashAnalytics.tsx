import { Icon } from "@/components/Icon";
import { shortDay, timeAgo, type Dashboard, type Difficulty } from "@/lib/dashboard";

const GOAL = 100; // daily XP target drawn on the trend (the same one as today's goals)

const ACT = [
  { k: "stages", label: "Lesson stages", c: "#7c3aed" },
  { k: "topics", label: "Topics completed", c: "#38bdf8" },
  { k: "flags", label: "CTF flags", c: "#fb7185" },
] as const;

const DIFF: { k: Difficulty; l: string; c: string }[] = [
  { k: "easy", l: "Easy", c: "#2dd4a7" },
  { k: "medium", l: "Medium", c: "#f5a524" },
  { k: "hard", l: "Hard", c: "#fb7185" },
  { k: "insane", l: "Insane", c: "#7c3aed" },
];

const HEAT_COL = ["rgba(124,58,237,.08)", "#ddd0fb", "#b79cf5", "#8b5cf6", "#5b21b6"];
const heatLevel = (n: number) => (n <= 0 ? 0 : n === 1 ? 1 : n <= 3 ? 2 : n <= 6 ? 3 : 4);

/** A round axis maximum and its tick step, e.g. 137 -> { max: 150, step: 50 } */
function niceScale(value: number, ticks = 4) {
  const raw = Math.max(value, 1) / ticks;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) || 10 * mag;
  return { max: step * ticks, step };
}

/* ── helpers ───────────────────────────────────────────── */
const pt = (i: number, n: number, v: number, max: number, w: number, h: number, pad: [number, number, number, number]) => {
  const [t, r, b, l] = pad;
  return [l + (i / Math.max(n - 1, 1)) * (w - l - r), t + (1 - v / max) * (h - t - b)] as const;
};

function XpTrend({ days }: { days: Dashboard["xpDaily"] }) {
  const W = 620, H = 220, pad: [number, number, number, number] = [16, 12, 28, 38];
  const { max, step } = niceScale(Math.max(...days.map((d) => d.xp), GOAL * 1.5));
  const pts = days.map((d, i) => pt(i, days.length, d.xp, max, W, H, pad));
  const line = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");
  const area = `${line} L${pts[pts.length - 1][0]} ${H - pad[2]} L${pts[0][0]} ${H - pad[2]}Z`;
  const gy = pt(0, 2, GOAL, max, W, H, pad)[1];
  const ticks = Array.from({ length: Math.round(max / step) + 1 }, (_, i) => i * step);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="da-svg" role="img" aria-label={`XP earned per day over the last ${days.length} days`}>
      <defs><linearGradient id="da-xp" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#7c3aed" stopOpacity=".35" /><stop offset="1" stopColor="#7c3aed" stopOpacity="0" /></linearGradient></defs>
      {ticks.map((g) => {
        const y = pt(0, 2, g, max, W, H, pad)[1];
        return <g key={g}><line x1={pad[3]} x2={W - pad[1]} y1={y} y2={y} stroke="rgba(124,58,237,.12)" /><text x={pad[3] - 8} y={y + 3} textAnchor="end" className="da-tick">{g}</text></g>;
      })}
      <line x1={pad[3]} x2={W - pad[1]} y1={gy} y2={gy} stroke="#2dd4a7" strokeDasharray="5 5" strokeWidth="1.5" />
      <text x={W - pad[1]} y={gy - 5} textAnchor="end" className="da-tick" fill="#12967a">Daily goal · {GOAL} XP</text>
      <path d={area} fill="url(#da-xp)" />
      <path d={line} fill="none" stroke="#7c3aed" strokeWidth="2.6" strokeLinejoin="round" strokeLinecap="round" />
      {pts.map(([x, y], i) => (
        <g key={days[i].day}>
          <circle cx={x} cy={y} r={i === pts.length - 1 ? 5 : 3.2} fill={days[i].xp >= GOAL ? "#7c3aed" : "#fff"} stroke="#7c3aed" strokeWidth="2"><title>{`${shortDay(days[i].day)}: ${days[i].xp} XP`}</title></circle>
          {(i % 2 === 1 || i === pts.length - 1) && (
            <text x={x} y={H - 8} textAnchor="middle" className="da-tick">{i === pts.length - 1 ? "Today" : shortDay(days[i].day)}</text>
          )}
        </g>
      ))}
    </svg>
  );
}

function ActivityBars({ weeks }: { weeks: Dashboard["weekly"] }) {
  const W = 360, H = 220, pad = { t: 16, r: 8, b: 28, l: 28 };
  const totals = weeks.map((w) => w.stages + w.topics + w.flags);
  const { max, step } = niceScale(Math.max(...totals, 4), 3);
  const bw = (W - pad.l - pad.r) / weeks.length;
  const y = (v: number) => pad.t + (1 - v / max) * (H - pad.t - pad.b);
  const ticks = Array.from({ length: Math.round(max / step) + 1 }, (_, i) => i * step);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="da-svg" role="img" aria-label="Completed items per week, by type">
      {ticks.map((g) => <g key={g}><line x1={pad.l} x2={W - pad.r} y1={y(g)} y2={y(g)} stroke="rgba(124,58,237,.12)" /><text x={pad.l - 6} y={y(g) + 3} textAnchor="end" className="da-tick">{g}</text></g>)}
      {weeks.map((w, i) => {
        let acc = 0;
        const x = pad.l + i * bw + bw * 0.2;
        const label = i === weeks.length - 1 ? "This wk" : shortDay(w.week);
        return (
          <g key={w.week}>
            {ACT.map((a) => {
              const v = w[a.k];
              const y0 = y(acc), y1 = y(acc + v);
              acc += v;
              return v ? <rect key={a.k} x={x} y={y1} width={bw * 0.6} height={y0 - y1} fill={a.c} rx="2"><title>{`Week of ${shortDay(w.week)} · ${a.label}: ${v}`}</title></rect> : null;
            })}
            {totals[i] > 0 && <text x={x + bw * 0.3} y={y(totals[i]) - 5} textAnchor="middle" className="da-tick" fontWeight="700">{totals[i]}</text>}
            <text x={x + bw * 0.3} y={H - 8} textAnchor="middle" className="da-tick">{label}</text>
          </g>
        );
      })}
    </svg>
  );
}

function Radar({ modules }: { modules: Dashboard["modules"] }) {
  const S = 260, c = S / 2, R = 84, n = modules.length;
  const p = (i: number, v: number) => {
    const a = -Math.PI / 2 + (i / n) * Math.PI * 2;
    return [c + Math.cos(a) * R * (v / 100), c + Math.sin(a) * R * (v / 100)] as const;
  };
  const poly = (k: "me" | "avg") => modules.map((m, i) => p(i, Math.max(m[k], 2)).map((x) => x.toFixed(1)).join(",")).join(" ");
  return (
    <svg viewBox={`0 0 ${S} ${S}`} className="da-svg da-sq" role="img" aria-label="Module progress: you versus the average learner">
      <defs>
        <radialGradient id="da-radar-me" cx="50%" cy="50%" r="70%">
          <stop offset="0" stopColor="#a78bfa" stopOpacity=".6" /><stop offset="1" stopColor="#7c3aed" stopOpacity=".2" />
        </radialGradient>
      </defs>
      {[25, 50, 75, 100].map((g) => <polygon key={g} points={modules.map((_, i) => p(i, g).join(",")).join(" ")} fill="none" stroke="rgba(124,58,237,.13)" />)}
      {modules.map((_, i) => { const [x, y] = p(i, 100); return <line key={i} x1={c} y1={c} x2={x} y2={y} stroke="rgba(124,58,237,.1)" />; })}
      <polygon points={poly("avg")} fill="rgba(56,189,248,.12)" stroke="#38bdf8" strokeWidth="1.6" strokeDasharray="4 4" strokeLinejoin="round" />
      <polygon points={poly("me")} fill="url(#da-radar-me)" stroke="#7c3aed" strokeWidth="2.4" strokeLinejoin="round" />
      {modules.map((m, i) => { const [x, y] = p(i, Math.max(m.me, 2)); return <circle key={m.num} cx={x} cy={y} r="3.6" fill="#7c3aed" stroke="#fff" strokeWidth="1.6"><title>{`Module ${m.num} · ${m.title}: you ${m.me}% · average ${m.avg}%`}</title></circle>; })}
      {modules.map((m, i) => { const [x, y] = p(i, 120); return <text key={m.num} x={x} y={y + 3} textAnchor="middle" className="da-tick" fontWeight="600"><title>{m.title}</title>M{m.num}</text>; })}
    </svg>
  );
}

function Donut({ ctf }: { ctf: Dashboard["ctf"] }) {
  const total = ctf.solved;
  const pct = ctf.total ? Math.round((total / ctf.total) * 100) : 0;
  const R = 54, C = 2 * Math.PI * R, gap = total > 1 ? 4 : 0;
  let off = 0;
  return (
    <svg viewBox="0 0 150 150" className="da-svg da-sq" role="img" aria-label="Challenges solved by difficulty">
      <defs>
        <filter id="da-donut-glow" x="-40%" y="-40%" width="180%" height="180%">
          <feDropShadow dx="0" dy="2" stdDeviation="2.5" floodColor="#150f23" floodOpacity=".18" />
        </filter>
      </defs>
      <circle cx="75" cy="75" r={R} fill="none" stroke="rgba(124,58,237,.09)" strokeWidth="16" />
      {total > 0 && (
        <g transform="rotate(-90 75 75)" style={{ filter: "url(#da-donut-glow)" }}>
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

const RECENT_ICON = { stage: "ic-book", topic: "ic-check", chest: "ic-chest", flag: "ic-flag" } as const;
const RECENT_COLOR = { stage: "#7c3aed", topic: "#10b981", chest: "#f5a524", flag: "#f43f5e" } as const;

function RecentActivity({ items }: { items: Dashboard["recent"] }) {
  if (items.length === 0) {
    return <p className="da-empty">Nothing yet. Finish a lesson stage or capture a flag and it shows up here.</p>;
  }
  return (
    <ul className="da-recent">
      {items.map((r, i) => (
        <li key={`${r.at}-${i}`}>
          <span className="da-recent-ic" style={{ color: RECENT_COLOR[r.kind], background: `${RECENT_COLOR[r.kind]}1a` }}>
            <Icon name={RECENT_ICON[r.kind]} size={14} />
          </span>
          <span className="da-recent-label">{r.label}</span>
          <span className="da-recent-gain">{r.kind === "flag" ? `+${r.points} pts` : `+${r.xp} XP`}</span>
          <span className="da-recent-when">{timeAgo(r.at)}</span>
        </li>
      ))}
    </ul>
  );
}

function Heatmap({ days }: { days: Dashboard["heat"] }) {
  return (
    <div>
      <div className="da-heat" role="img" aria-label={`Activity per day, last ${days.length / 7} weeks`}>
        {days.map((d) =>
          d.count === null ? (
            <i key={d.day} className="future" />
          ) : (
            <i key={d.day} style={{ background: HEAT_COL[heatLevel(d.count)] }} title={`${shortDay(d.day)}: ${d.count} ${d.count === 1 ? "activity" : "activities"}`} />
          ),
        )}
      </div>
      <div className="da-heat-legend"><span>Less</span>{HEAT_COL.map((c) => <i key={c} style={{ background: c }} />)}<span>More</span></div>
    </div>
  );
}

/* ── section ───────────────────────────────────────────── */
export function DashAnalytics({ data }: { data: Dashboard }) {
  const xp14 = data.xpDaily.reduce((s, d) => s + d.xp, 0);
  const activeDays = data.heat.filter((d) => (d.count || 0) > 0).length;
  return (
    <section className="da" aria-label="Analytics">
      <div className="da-grid">
        <div className="dq-card da-card da-w3">
          <div className="da-h"><b>XP per day</b><span>{xp14.toLocaleString()} XP in the last {data.xpDaily.length} days · filled dots hit the goal</span></div>
          <XpTrend days={data.xpDaily} />
        </div>
        <div className="dq-card da-card">
          <div className="da-h"><b>Module progress</b><span>You vs the average learner</span></div>
          <Radar modules={data.modules} />
          <div className="da-legend"><span><i style={{ background: "#7c3aed" }} />You</span><span><i style={{ background: "#38bdf8" }} />Average</span></div>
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
        <div className="dq-card da-card">
          <div className="da-h"><b>Weekly activity</b><span>Completed items per week</span></div>
          <ActivityBars weeks={data.weekly} />
          <div className="da-legend">{ACT.map((a) => <span key={a.k}><i style={{ background: a.c }} />{a.label}</span>)}</div>
        </div>
        <div className="dq-card da-card da-w2">
          <div className="da-h"><b>Recent activity</b><span>Your latest rewards</span></div>
          <RecentActivity items={data.recent} />
        </div>
        <div className="dq-card da-card">
          <div className="da-h"><b>Consistency</b><span>{activeDays} active day{activeDays === 1 ? "" : "s"} · last 5 weeks, Mon → Sun</span></div>
          <Heatmap days={data.heat} />
        </div>
      </div>
    </section>
  );
}
