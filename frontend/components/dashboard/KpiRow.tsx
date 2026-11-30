import type { CSSProperties } from "react";
import { Icon } from "@/components/Icon";
import type { Dashboard } from "@/lib/dashboard";

type Tone = CSSProperties & Record<`--${string}`, string | number>;
const tone = (c: string, c2: string) => ({ "--c": c, "--c2": c2 }) as Tone;

const WEEK = ["M", "T", "W", "T", "F", "S", "S"];

// Today as "YYYY-MM-DD" in the browser's timezone (matches the API's day keys)
const todayKey = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);

function Ring({ pct }: { pct: number }) {
  const r = 26, len = 2 * Math.PI * r;
  return (
    <svg className="lg-ring" viewBox="0 0 64 64" aria-hidden="true">
      <defs>
        <linearGradient id="lg-ring-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#a78bfa" /><stop offset="1" stopColor="#6d28d9" />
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

export function KpiRow({ data }: { data: Dashboard }) {
  const { course, ctf, thisWeek, leaderboard } = data;
  const today = todayKey();
  const peak = Math.max(...thisWeek.days.map((d) => d.xp), 1);
  const topicsPct = course.topicsTotal ? Math.round((course.topicsDone / course.topicsTotal) * 100) : 0;
  const xpDiff = thisWeek.xp - thisWeek.lastWeekXp;
  const pips = ctf.total <= 24;

  return (
    <section className="lg-kpis" aria-label="Your stats">
      <span className="lg-orb o1" /><span className="lg-orb o2" /><span className="lg-orb o3" />

      {/* Course progress */}
      <article className="lg-tile" style={tone("#7c3aed", "#a78bfa")}>
        <header><span className="lg-ic"><Icon name="ic-chart" /></span></header>
        <div className="lg-ring-wrap">
          <Ring pct={course.pct} />
          <div><b className="lg-val">{course.pct}<small>%</small></b><span className="lg-label">Course progress</span></div>
        </div>
        <footer className="lg-foot">{course.title}</footer>
      </article>

      {/* XP this week */}
      <article className="lg-tile" style={tone("#0ea5e9", "#7dd3fc")}>
        <header>
          <span className="lg-ic"><Icon name="ic-zap" /></span>
          {thisWeek.lastWeekXp > 0 && xpDiff !== 0 && (
            <span className="lg-delta">{xpDiff > 0 ? "▲" : "▼"} {Math.abs(xpDiff)} vs last week</span>
          )}
        </header>
        <b className="lg-val">{thisWeek.xp.toLocaleString()}<small> XP</small></b>
        <span className="lg-label">Earned this week</span>
        <div className="lg-week" aria-hidden="true">
          {thisWeek.days.map((d, i) => (
            <div key={d.day} className={`lg-day${d.day === today ? " today" : ""}`} title={`${d.xp} XP`}>
              <i style={{ height: `${Math.max((d.xp / peak) * 100, 8)}%` }} />
              <span>{WEEK[i]}</span>
            </div>
          ))}
        </div>
      </article>

      {/* Topics completed */}
      <article className="lg-tile" style={tone("#10b981", "#6ee7b7")}>
        <header><span className="lg-ic"><Icon name="ic-book" /></span><Delta n={thisWeek.topics} unit="this week" /></header>
        <b className="lg-val">{course.topicsDone}<small> / {course.topicsTotal}</small></b>
        <span className="lg-label">Topics completed</span>
        <div className="lg-xp" role="progressbar" aria-valuenow={topicsPct} aria-valuemin={0} aria-valuemax={100} aria-label="Topics completed">
          <i style={{ width: `${topicsPct}%` }} />
        </div>
        <footer className="lg-foot"><span>{topicsPct}% done</span><span>{course.topicsTotal - course.topicsDone} to go</span></footer>
      </article>

      {/* Challenges solved */}
      <article className="lg-tile" style={tone("#f43f5e", "#fda4af")}>
        <header><span className="lg-ic"><Icon name="ic-flag" /></span><Delta n={thisWeek.flags} unit="this week" /></header>
        <b className="lg-val">{ctf.solved}<small> / {ctf.total}</small></b>
        <span className="lg-label">Challenges solved</span>
        {pips ? (
          <div className="lg-pips" aria-hidden="true">
            {Array.from({ length: ctf.total }, (_, i) => <span key={i} className={i < ctf.solved ? "on" : ""} />)}
          </div>
        ) : (
          <div className="lg-xp" aria-hidden="true"><i style={{ width: `${ctf.total ? (ctf.solved / ctf.total) * 100 : 0}%` }} /></div>
        )}
        <footer className="lg-foot">
          {ctf.solved === ctf.total && ctf.total > 0 ? "Every flag captured" : `${ctf.total - ctf.solved} flag${ctf.total - ctf.solved === 1 ? "" : "s"} left · ${ctf.points} pts`}
        </footer>
      </article>

      {/* XP rank */}
      <article className="lg-tile lg-rank" style={tone("#6366f1", "#a5b4fc")}>
        <header><span className="lg-ic"><Icon name="ic-award" /></span></header>
        <b className="lg-val">{leaderboard.me ? <><small>#</small>{leaderboard.me.rank}</> : "–"}</b>
        <span className="lg-label">XP rank{leaderboard.players ? ` of ${leaderboard.players}` : ""}</span>
        <footer className="lg-foot">
          {!leaderboard.me
            ? "Earn XP to join the board"
            : leaderboard.toPass
              ? `${leaderboard.toPass.gap.toLocaleString()} XP to pass ${leaderboard.toPass.name}`
              : "You lead the board"}
        </footer>
      </article>
    </section>
  );
}
