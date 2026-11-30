"use client";
import Link from "next/link";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Icon } from "@/components/Icon";
import { UserAvatar } from "@/components/UserAvatar";
import { getStoredUser } from "@/lib/auth";
import { fetchProfileSettings, PROFILE_SETTINGS_EVENT, type ProfileSettings } from "@/lib/profile";
import {
  DAILY_MATCHES, MODES, PREVIEW, SEASON, SEASON_START_RATING, STANDINGS, TIERS, playerDetail, tierFor, type Standing, type Tier,
} from "@/lib/redVsBlue";
import { PatternAvatar } from "@/components/red-vs-blue/PatternAvatar";
import "@/components/red-vs-blue/rvb.css";

type Board = "overall" | "red" | "blue";

const BOARDS: { id: Board; label: string; ranked: string }[] = [
  { id: "overall", label: "Overall", ranked: "Ranked by season rating" },
  { id: "red", label: "Red Team", ranked: "Ranked by points scored attacking" },
  { id: "blue", label: "Blue Team", ranked: "Ranked by points scored defending" },
];

const MEDAL = ["#e0a400", "#9aa0b4", "#c98a52"];
const DAY = 86_400_000;

const fmt = (n: number) => n.toLocaleString();
const short = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(Math.round(n)));
const pad = (n: number) => String(n).padStart(2, "0");
const winPct = (p: Standing) => Math.round((p.wins / Math.max(p.wins + p.losses, 1)) * 100);
const scoreOf = (p: Standing, board: Board) => (board === "red" ? p.redPoints : board === "blue" ? p.bluePoints : p.rating);

const reducedMotion = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Counts from 0 up to `target` once after mount (straight to it with reduced motion). */
function useCountUp(target: number, ms = 1100) {
  const [value, setValue] = useState(0);
  useEffect(() => {
    if (reducedMotion()) {
      setValue(target);
      return;
    }
    let raf = 0;
    const t0 = performance.now();
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / ms);
      setValue(target * (1 - Math.pow(1 - k, 3))); // ease-out cubic
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return value;
}

/** Gradients for the tier emblems, defined once for the page. */
function EmblemDefs() {
  return (
    <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden="true">
      <defs>
        {TIERS.map((t) => (
          <linearGradient key={t.id} id={`rvb-g-${t.id}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor={t.color} stopOpacity=".9" />
            <stop offset="1" stopColor={t.color} stopOpacity=".45" />
          </linearGradient>
        ))}
      </defs>
    </svg>
  );
}

/** Hexagon badge; one to three pips so tiers differ by more than colour. */
function TierEmblem({ tier, size = 18 }: { tier: Tier; size?: number }) {
  const pips = Math.min(TIERS.indexOf(tier) + 1, 3);
  return (
    <svg className="rvb-emblem" viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <path d="M12 1.8 21 7v10l-9 5.2L3 17V7z" fill={`url(#rvb-g-${tier.id})`} stroke={tier.color} strokeWidth="1.2" />
      {Array.from({ length: pips }, (_, i) => (
        <circle key={i} cx={12 + (i - (pips - 1) / 2) * 3.2} cy="12" r="1.2" fill="#fff" />
      ))}
    </svg>
  );
}

/** Small line chart for a stat tile; draws itself in on load. */
function Sparkline({ values }: { values: number[] }) {
  const w = 96, h = 34;
  const max = Math.max(...values), min = Math.min(...values);
  const pts = values.map((v, i) => [(i / (values.length - 1)) * w, h - 3 - ((v - min) / Math.max(max - min, 1)) * (h - 6)]);
  const d = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");
  const [lx, ly] = pts[pts.length - 1];
  return (
    <svg className="rvb-viz" viewBox={`0 0 ${w} ${h}`} width={w} height={h} aria-hidden="true">
      <path className="rvb-draw" pathLength={1} d={d} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      <circle className="rvb-pop" cx={lx} cy={ly} r="3" fill="#fff" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  );
}

/** Small bar chart for a stat tile; bars rise in one after another. */
function Bars({ values, color }: { values: number[]; color: string }) {
  const max = Math.max(...values, 1);
  return (
    <span className="rvb-viz rvb-bars" aria-hidden="true">
      {values.map((v, i) => (
        <i
          key={i}
          style={{ height: `${Math.max(12, (v / max) * 100)}%`, background: i === values.length - 1 ? color : undefined, ["--i" as string]: i }}
        />
      ))}
    </span>
  );
}

/** Rating over the season, with the tier lines it passes through. */
function RatingChart({ history }: { history: number[] }) {
  const w = 300, h = 96, padL = 2, padR = 50, padT = 8, padB = 18;
  const lo = Math.min(...history, SEASON_START_RATING) - 40;
  const hi = Math.max(...history) + 40;
  const x = (i: number) => padL + (i / (history.length - 1)) * (w - padL - padR);
  const y = (v: number) => padT + (1 - (v - lo) / (hi - lo)) * (h - padT - padB);
  const line = history.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(" ");
  const area = `${line} L${x(history.length - 1).toFixed(1)} ${h - padB} L${x(0).toFixed(1)} ${h - padB} Z`;
  const lines = TIERS.filter((t) => t.min > lo && t.min < hi);
  const last = history[history.length - 1];
  return (
    <svg className="rvb-chart" viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`Rating from ${SEASON_START_RATING} at the season start to ${last} now`}>
      <defs>
        <linearGradient id="rvb-area" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#17131f" stopOpacity=".12" />
          <stop offset="1" stopColor="#17131f" stopOpacity="0" />
        </linearGradient>
      </defs>
      {lines.map((t) => (
        <g key={t.id}>
          <line x1={padL} x2={w - padR} y1={y(t.min)} y2={y(t.min)} stroke={t.color} strokeOpacity=".55" strokeDasharray="3 4" />
          <text x={w - padR + 6} y={y(t.min) + 3.5} fontSize="10" fill={t.color} fontWeight="600">{t.name}</text>
        </g>
      ))}
      <path d={area} fill="url(#rvb-area)" />
      <path className="rvb-draw" pathLength={1} d={line} fill="none" stroke="#17131f" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={x(history.length - 1)} cy={y(last)} r="4" fill="#fff" stroke="#17131f" strokeWidth="2" />
      <text x={padL} y={h - 4} fontSize="9.5" fill="#8d889b">Start · {SEASON_START_RATING}</text>
      <text x={w - padR} y={h - 4} fontSize="9.5" fill="#8d889b" textAnchor="end">Now · {last.toLocaleString()}</text>
    </svg>
  );
}

/** Profile card for a player: opens on hover, or pinned by a click / tap. */
function PlayerCard({ p, rank, pinned, onClose }: { p: Standing; rank: number; pinned: boolean; onClose: () => void }) {
  const d = useMemo(() => playerDetail(p), [p]);
  const t = tierFor(p.rating);
  const sideTotal = Math.max(p.redPoints + p.bluePoints, 1);
  const mainShare = Math.round(((p.main === "red" ? p.redPoints : p.bluePoints) / sideTotal) * 100);
  const wins = d.form.filter((r) => r === "W").length;
  return (
    <div className={`rvb-pcard ${p.main}`} role="dialog" aria-label={`${p.nickname}'s season card`} onClick={(e) => e.stopPropagation()}>
      <div className="rvb-pcard-banner" aria-hidden="true" />
      {pinned && (
        <button type="button" className="rvb-pcard-x" onClick={onClose} aria-label="Close">
          <Icon name="ic-x" size={14} />
        </button>
      )}
      <div className="rvb-pcard-avatar">
        <PatternAvatar avatar={p.avatar} name={p.nickname} size={68} radius={34} />
      </div>

      <div className="rvb-pcard-head">
        <div>
          <div className="rvb-pcard-name">{p.nickname}</div>
          <div className="rvb-pcard-sub">{t.name} · {p.main === "red" ? "Red" : "Blue"} main</div>
        </div>
        <span className="rvb-pcard-rank" title={`Rank ${rank}`}>#{rank}</span>
      </div>

      <div className="rvb-pcard-chips">
        <span><TierEmblem tier={t} size={13} />{t.name}</span>
        <span><i className={`rvb-dot ${p.main}`} />{mainShare}% {p.main === "red" ? "attacking" : "defending"}</span>
        {rank <= 10 && <span>Top 10</span>}
        <span>Peak {fmt(d.peak)}</span>
      </div>

      <div className="rvb-pcard-stats">
        <div><span className="ic-wrap violet"><Icon name="ic-star" size={16} /></span><div><b>{fmt(p.rating)}</b><small>Rating</small></div></div>
        <div><span className={`ic-wrap ${p.main}`}><Icon name="ic-flag" size={16} /></span><div><b>{winPct(p)}%</b><small>Win rate</small></div></div>
        <div><span className="ic-wrap ink"><Icon name="ic-swords" size={16} /></span><div><b>{p.wins + p.losses}</b><small>Matches</small></div></div>
      </div>

      <div className="rvb-pcard-sec">
        <div className="rvb-pcard-h"><span>Rating this season</span><span>Best streak {d.bestStreak}</span></div>
        <RatingChart history={d.history} />
      </div>

      <div className="rvb-pcard-sec">
        <div className="rvb-pcard-h"><span>Last 10</span><span>{wins}–{10 - wins}</span></div>
        <div className="rvb-form" aria-label={`Last 10 results, oldest first: ${d.form.join(" ")}`}>
          {d.form.map((r, i) => <span key={i} className={r === "W" ? "w" : "l"}>{r}</span>)}
        </div>
      </div>

      <button type="button" className="rvb-pcard-cta" disabled>
        <Icon name="ic-lock" size={14} /> Challenge to a duel · soon
      </button>
    </div>
  );
}

/** A number that counts up on load. */
function CountUp({ to, format = fmt }: { to: number; format?: (n: number) => string }) {
  const v = useCountUp(to);
  return <>{format(v >= to ? to : Math.round(v))}</>;
}

export default function RedVsBlueScreen() {
  const [board, setBoard] = useState<Board>("overall");
  // Set after mount (the static export has no clock), then ticks every second.
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  // The signed-in member, for the pinned "You" row (same source as the sidebar)
  const [me, setMe] = useState<ProfileSettings | null>(null);
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  useEffect(() => {
    const user = getStoredUser();
    setSignedIn(!!user);
    if (!user) return;
    fetchProfileSettings().then(setMe).catch(() => setMe(null));
    const onSaved = (e: Event) => setMe((e as CustomEvent<ProfileSettings>).detail);
    window.addEventListener(PROFILE_SETTINGS_EVENT, onSaved);
    return () => window.removeEventListener(PROFILE_SETTINGS_EVENT, onSaved);
  }, []);

  const ranked = useMemo(
    () => [...STANDINGS].sort((a, b) => scoreOf(b, board) - scoreOf(a, board)).map((p, i) => ({ ...p, rank: i + 1 })),
    [board],
  );
  const boardInfo = BOARDS.find((b) => b.id === board)!;
  const unit = board === "overall" ? "SR" : "pts";

  // The black pill slides under the selected tab (tabs differ in width, so measure them).
  const pillEls = useRef(new Map<Board, HTMLButtonElement>());
  const [glide, setGlide] = useState<{ left: number; width: number } | null>(null);
  useLayoutEffect(() => {
    const measure = () => {
      const el = pillEls.current.get(board);
      if (el) setGlide({ left: el.offsetLeft, width: el.offsetWidth });
    };
    measure();
    document.fonts?.ready.then(measure).catch(() => {});
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [board]);

  // Rows fade in once on load. The class comes off afterwards: React moves reordered rows
  // in the DOM, which would otherwise replay the fade (and hide them) on every tab switch.
  const [intro, setIntro] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => setIntro(false), 1600);
    return () => clearTimeout(t);
  }, []);

  // Rows glide to their new places when the board changes (FLIP). Positions are read
  // at the click, where the rows are on screen right now, then compared after re-render.
  const rowEls = useRef(new Map<string, HTMLDivElement>());
  const before = useRef<Map<string, number> | null>(null);
  // Player card: pinned by a click / tap / Enter, or shown while hovering (mouse only)
  const [open, setOpen] = useState<string | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const hoverTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toggleRow = (name: string) => {
    setHover(null);
    setOpen((o) => (o === name ? null : name));
  };
  const hoverIn = (name: string) => {
    if (!window.matchMedia("(hover: hover)").matches) return;
    if (hoverTimer.current) clearTimeout(hoverTimer.current);
    hoverTimer.current = setTimeout(() => setHover(name), 350);
  };
  const hoverOut = () => {
    if (hoverTimer.current) clearTimeout(hoverTimer.current);
    hoverTimer.current = setTimeout(() => setHover(null), 120);
  };
  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(null);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("click", close);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("click", close);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  const shown = open ?? hover;

  const pickBoard = (b: Board) => {
    if (b === board) return;
    setOpen(null);
    setHover(null);
    if (!reducedMotion()) {
      const tops = new Map<string, number>();
      rowEls.current.forEach((el, name) => tops.set(name, el.getBoundingClientRect().top));
      before.current = tops;
    }
    setBoard(b);
  };
  useLayoutEffect(() => {
    const tops = before.current;
    before.current = null;
    if (!tops) return;
    const moved: HTMLDivElement[] = [];
    rowEls.current.forEach((el, name) => {
      el.style.transition = "none";
      el.style.transform = "";
      const old = tops.get(name);
      const delta = old === undefined ? 0 : old - el.getBoundingClientRect().top;
      if (Math.abs(delta) > 0.5) {
        el.style.transform = `translateY(${delta}px)`;
        moved.push(el);
      }
    });
    if (!moved.length) return;
    const raf = requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        moved.forEach((el) => {
          el.style.transition = "transform .55s cubic-bezier(.2,.8,.2,1)";
          el.style.transform = "";
        });
      }),
    );
    return () => cancelAnimationFrame(raf);
  }, [ranked]);

  // Season clock and timeline
  const start = Date.parse(SEASON.startsAt);
  const end = Date.parse(SEASON.endsAt);
  const left = now === null ? null : Math.max(0, end - now);
  const clock =
    left === null
      ? "--d --:--:--"
      : `${Math.floor(left / DAY)}d ${pad(Math.floor((left % DAY) / 3_600_000))}:${pad(Math.floor((left % 3_600_000) / 60_000))}:${pad(Math.floor((left % 60_000) / 1000))}`;
  const seasonPct = now === null ? 0 : Math.min(1, Math.max(0, (now - start) / (end - start))) * 100;
  const weeks = Math.ceil((end - start) / (7 * DAY));
  const months = useMemo(() => {
    const out: { label: string; pct: number }[] = [];
    const d = new Date(start);
    d.setUTCDate(1);
    while (d.getTime() <= end) {
      const pct = ((Math.max(d.getTime(), start) - start) / (end - start)) * 100;
      out.push({ label: d.toLocaleDateString(undefined, { month: "short", timeZone: "UTC" }), pct });
      d.setUTCMonth(d.getUTCMonth() + 1);
    }
    return out;
  }, [start, end]);
  const endLabel = new Date(end).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

  // Season totals
  const redTotal = STANDINGS.reduce((n, p) => n + p.redPoints, 0);
  const blueTotal = STANDINGS.reduce((n, p) => n + p.bluePoints, 0);
  const redPct = Math.round((redTotal / Math.max(redTotal + blueTotal, 1)) * 100);
  const totalMatches = Math.round(STANDINGS.reduce((n, p) => n + p.wins + p.losses, 0) / 2);
  const byRed = [...STANDINGS].sort((a, b) => a.redPoints - b.redPoints).slice(-8).map((p) => p.redPoints);
  const byBlue = [...STANDINGS].sort((a, b) => a.bluePoints - b.bluePoints).slice(-8).map((p) => p.bluePoints);
  const tierCounts = TIERS.map((t) => ({ tier: t, n: STANDINGS.filter((p) => tierFor(p.rating) === t).length })).filter((x) => x.n > 0);

  const featured = MODES[0];
  const others = MODES.slice(1);

  return (
    <div data-screen className="rvb">
      <EmblemDefs />

      {/* ── Title + board tabs ── */}
      <div className="rvb-head rvb-in" style={{ ["--d" as string]: 0 }}>
        <div>
          <h1 className="disp">Red vs Blue</h1>
          <p>1v1 duels and 6v6 team battles · pick Red or Blue, answer role MCQs, then attack or defend live</p>
        </div>
        <div className={`rvb-pills${glide ? " glides" : ""}`} role="tablist" aria-label="Board">
          {glide && <span className="rvb-pill-glide" style={{ left: glide.left, width: glide.width }} aria-hidden="true" />}
          {BOARDS.map((b) => (
            <button
              key={b.id}
              ref={(el) => {
                if (el) pillEls.current.set(b.id, el);
              }}
              type="button"
              role="tab"
              aria-selected={board === b.id}
              className={board === b.id ? "on" : ""}
              onClick={() => pickBoard(b.id)}
            >
              {b.id !== "overall" && <span className={`rvb-dot ${b.id}`} />}
              {b.label}
            </button>
          ))}
        </div>
      </div>

      {/* ── Season (the one dark card) + your season ── */}
      <div className="rvb-top">
        <section className="rvb-season rvb-in" style={{ ["--d" as string]: 1 }} aria-label={`Season ${SEASON.number}`}>
          <div className="rvb-season-bar">
            <span className="rvb-live"><i />Season {SEASON.number} live</span>
            <span className="rvb-season-name">{SEASON.name}</span>
            <span className="rvb-season-end">Ends {endLabel}</span>
          </div>

          <div className="rvb-clock-row">
            <div>
              <div className="rvb-clock" aria-label="Time left in the season">{clock}</div>
              <div className="rvb-clock-sub">left in the season · <CountUp to={totalMatches} /> matches played</div>
            </div>
          </div>

          <div className="rvb-timeline" aria-hidden="true">
            <div className="rvb-track">
              {Array.from({ length: weeks - 1 }, (_, i) => (
                <span key={i} className="rvb-tick" style={{ left: `${((i + 1) / weeks) * 100}%` }} />
              ))}
              <i className="rvb-fill" style={{ width: `${seasonPct}%` }} />
              <span className={`rvb-now${now === null ? "" : " on"}`} style={{ left: `${seasonPct}%` }} />
            </div>
            <div className="rvb-months">
              {months.map((m) => <span key={m.label} style={{ left: `${m.pct}%` }}>{m.label}</span>)}
            </div>
          </div>

          <div className="rvb-war">
            <div className="rvb-war-num red"><b><CountUp to={redTotal} /></b><span>Red points · {redPct}%</span></div>
            <div className="rvb-war-bar" role="img" aria-label={`Red ${redPct}%, Blue ${100 - redPct}%`}>
              <i className="red" style={{ width: `${redPct}%` }} />
              <i className="blue" style={{ width: `${100 - redPct}%` }} />
            </div>
            <div className="rvb-war-num blue"><b><CountUp to={blueTotal} /></b><span>{100 - redPct}% · Blue points</span></div>
          </div>
        </section>

        <section className="rvb-card rvb-me rvb-in" style={{ ["--d" as string]: 2 }} aria-labelledby="rvb-me-title">
          <div className="rvb-card-head">
            <div>
              <h2 id="rvb-me-title">Your season</h2>
              <p>Unranked · {SEASON.placementMatches} placement matches</p>
            </div>
          </div>
          <div className="rvb-gauge">
            <svg viewBox="0 0 200 110" aria-hidden="true">
              {Array.from({ length: SEASON.placementMatches }, (_, i) => {
                const n = SEASON.placementMatches, gap = 4;
                const a0 = Math.PI + (i / n) * Math.PI + (gap * Math.PI) / 360;
                const a1 = Math.PI + ((i + 1) / n) * Math.PI - (gap * Math.PI) / 360;
                const p = (a: number) => `${(100 + 80 * Math.cos(a)).toFixed(2)} ${(100 + 80 * Math.sin(a)).toFixed(2)}`;
                return <path key={i} d={`M${p(a0)} A80 80 0 0 1 ${p(a1)}`} className="rvb-gauge-seg" style={{ ["--i" as string]: i }} />;
              })}
            </svg>
            <div className="rvb-gauge-val">
              <b>0<small> / {SEASON.placementMatches}</small></b>
              <span>placement matches</span>
            </div>
          </div>
          <div className="rvb-slots" aria-label={`0 of ${SEASON.placementMatches} played`}>
            {Array.from({ length: SEASON.placementMatches }, (_, i) => (
              <div key={i} style={{ ["--i" as string]: i }}><i /><span>M{i + 1}</span></div>
            ))}
          </div>
          <p className="rvb-note">Your tier is set after the fifth match, win or lose.</p>
        </section>
      </div>

      {PREVIEW && (
        <p className="rvb-preview" role="note">
          <Icon name="ic-eye" size={14} />
          Preview: matches aren&apos;t live yet, so every number on this page is sample data.
        </p>
      )}

      {/* ── Stat tiles ── */}
      <div className="rvb-stats">
        <div className="rvb-stat rvb-in" style={{ ["--d" as string]: 3 }}>
          <div className="rvb-stat-top"><span className="rvb-stat-ic"><Icon name="ic-swords" size={16} /></span></div>
          <h3>Matches played</h3>
          <p>This season · last 14 days shown</p>
          <div className="rvb-stat-foot">
            <b className="rvb-big"><CountUp to={totalMatches} /></b>
            <span className="rvb-viz-wrap ink"><Sparkline values={DAILY_MATCHES} /></span>
          </div>
        </div>
        <div className="rvb-stat rvb-in" style={{ ["--d" as string]: 4 }}>
          <div className="rvb-stat-top"><span className="rvb-stat-ic"><span className="rvb-dot red" /></span></div>
          <h3>Red points</h3>
          <p>Scored attacking · top players</p>
          <div className="rvb-stat-foot">
            <b className="rvb-big"><CountUp to={redTotal} format={short} /><small>{redPct}%</small></b>
            <Bars values={byRed} color="#e5484d" />
          </div>
        </div>
        <div className="rvb-stat rvb-in" style={{ ["--d" as string]: 5 }}>
          <div className="rvb-stat-top"><span className="rvb-stat-ic"><span className="rvb-dot blue" /></span></div>
          <h3>Blue points</h3>
          <p>Scored defending · top players</p>
          <div className="rvb-stat-foot">
            <b className="rvb-big"><CountUp to={blueTotal} format={short} /><small>{100 - redPct}%</small></b>
            <Bars values={byBlue} color="#2b64f5" />
          </div>
        </div>
        <div className="rvb-stat rvb-in" style={{ ["--d" as string]: 6 }}>
          <div className="rvb-stat-top"><span className="rvb-stat-ic"><Icon name="ic-users" size={16} /></span></div>
          <h3>Players ranked</h3>
          <p>{tierCounts.map((x) => `${x.n} ${x.tier.name}`).join(" · ")}</p>
          <div className="rvb-stat-foot">
            <b className="rvb-big"><CountUp to={STANDINGS.length} /></b>
            <span className="rvb-viz rvb-dots" aria-hidden="true">
              {tierCounts
                .flatMap((x) => Array.from({ length: x.n }, () => x.tier.color))
                .map((c, i) => <i key={i} style={{ background: c, ["--i" as string]: i }} />)}
            </span>
          </div>
        </div>
      </div>

      {/* ── Standings + play ── */}
      <div className="rvb-main">
        <section className="rvb-card rvb-standings rvb-in" style={{ ["--d" as string]: 7 }} aria-labelledby="rvb-lb-title">
          <div className="rvb-card-head">
            <div>
              <h2 id="rvb-lb-title">Standings</h2>
              <p>{boardInfo.ranked} · {ranked.length} players · hover or tap a player for their card</p>
            </div>
          </div>

          <div className="rvb-table" role="table" aria-label="Season standings">
            <div className="rvb-row rvb-row-head" role="row">
              <span role="columnheader">#</span>
              <span role="columnheader">Player</span>
              <span role="columnheader" className="c-tier">Tier</span>
              <span role="columnheader" className="c-num">{board === "overall" ? "Rating" : "Points"}</span>
              <span role="columnheader" className="c-num c-wl">W / L</span>
              <span role="columnheader" className="c-num c-win">Win</span>
              <span role="columnheader" className="c-num">24h</span>
            </div>
            {ranked.map((p, idx) => {
              const t = tierFor(p.rating);
              return (
                <div
                  key={p.nickname}
                  className={`rvb-row-wrap${shown === p.nickname ? " has-card" : ""}`}
                  onMouseLeave={hoverOut}
                  ref={(el) => {
                    if (el) rowEls.current.set(p.nickname, el);
                    else rowEls.current.delete(p.nickname);
                  }}
                >
                  <div
                    className={`rvb-row rvb-row-btn${intro ? " rvb-row-in" : ""}${p.rank <= 3 ? " podium" : ""}${open === p.nickname ? " open" : ""}`}
                    style={{ ["--i" as string]: idx }}
                    role="row"
                    tabIndex={0}
                    aria-expanded={shown === p.nickname}
                    aria-haspopup="dialog"
                    onClick={(e) => {
                      e.stopPropagation(); // the page-wide "click outside closes" listener
                      toggleRow(p.nickname);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        toggleRow(p.nickname);
                      }
                    }}
                  >
                    <span role="cell" className="rvb-rank">
                      {p.rank <= 3 ? (
                        <span className="rvb-medal" style={{ ["--m" as string]: MEDAL[p.rank - 1] }}>
                          <Icon name={p.rank === 1 ? "ic-crown" : "ic-medal"} size={13} />
                        </span>
                      ) : p.rank}
                    </span>
                    <span role="cell" className="rvb-who" onMouseEnter={() => hoverIn(p.nickname)}>
                      <PatternAvatar avatar={p.avatar} name={p.nickname} size={p.rank <= 3 ? 36 : 30} radius={p.rank <= 3 ? 12 : 10} />
                      <span className="rvb-name">{p.nickname}</span>
                      <span className={`rvb-dot ${p.main}`} title={p.main === "red" ? "Mostly plays Red" : "Mostly plays Blue"} />
                    </span>
                    <span role="cell" className="c-tier rvb-tier"><TierEmblem tier={t} size={16} />{t.name}</span>
                    <span role="cell" className="c-num rvb-score">{fmt(scoreOf(p, board))}<small> {unit}</small></span>
                    <span role="cell" className="c-num c-wl">{p.wins} / {p.losses}</span>
                    <span role="cell" className="c-num c-win">{winPct(p)}%</span>
                    <span role="cell" className={`c-num rvb-trend ${p.trend > 0 ? "up" : p.trend < 0 ? "down" : "flat"}`}>
                      {p.trend === 0 ? "–" : `${p.trend > 0 ? "+" : "−"}${Math.abs(p.trend)}`}
                    </span>
                  </div>
                  {shown === p.nickname && <PlayerCard p={p} rank={p.rank} pinned={open === p.nickname} onClose={() => setOpen(null)} />}
                  {p.rank === 10 && ranked.length > 10 && <div className="rvb-cutoff" aria-hidden="true"><span>Top 10</span></div>}
                </div>
              );
            })}

            {/* The viewer's own row, pinned to the bottom of the screen while the table scrolls */}
            {signedIn !== null && (
              <div className="rvb-you" role="row" aria-label="Your standing">
                {signedIn ? (
                  <>
                    <span role="cell" className="rvb-rank">–</span>
                    <span role="cell" className="rvb-who">
                      {me?.nickname ? (
                        <PatternAvatar avatar={me.avatar} name={me.nickname} size={30} radius={10} />
                      ) : (
                        <UserAvatar avatar={null} name="You" fallback="mascot" size={30} radius={10} />
                      )}
                      <span className="rvb-name">{me?.nickname || "You"}</span>
                      {me?.nickname && <span className="rvb-you-tag">You</span>}
                    </span>
                    <span role="cell" className="rvb-you-status">
                      <span className="rvb-you-pips" aria-hidden="true">
                        {Array.from({ length: SEASON.placementMatches }, (_, i) => <i key={i} />)}
                      </span>
                      Unranked · 0 / {SEASON.placementMatches} placements
                    </span>
                    <span role="cell" className="rvb-you-cta">Soon</span>
                  </>
                ) : (
                  <>
                    <span role="cell" className="rvb-rank">–</span>
                    <span role="cell" className="rvb-who">
                      <UserAvatar avatar={null} name="?" fallback="mascot" size={30} radius={10} />
                      <span className="rvb-name">Where would you rank?</span>
                    </span>
                    <span role="cell" className="rvb-you-status">Sign in to join the season ladder</span>
                    <Link role="cell" href="/login" className="rvb-you-cta link">Sign in</Link>
                  </>
                )}
              </div>
            )}
          </div>
        </section>

        <aside className="rvb-side">
          <section className="rvb-card rvb-play rvb-in" style={{ ["--d" as string]: 8 }} aria-labelledby="rvb-play-title">
            <div className="rvb-card-head">
              <div>
                <h2 id="rvb-play-title">Play</h2>
                <p>Ranked modes move your rating</p>
              </div>
            </div>

            <div className="rvb-duel">
              <div className="rvb-duel-top">
                <span className="rvb-duel-ic"><Icon name="ic-swords" size={18} /></span>
                <div>
                  <h3>{featured.name}</h3>
                  <p>{featured.detail} · {featured.players}</p>
                </div>
              </div>
              <ol className="rvb-steps">
                <li><b>1</b>Role MCQs · 3 min</li>
                <li><b>2</b>Live round · 10 min, same side throughout</li>
                <li><b>3</b>Rating change on your side&apos;s SR</li>
              </ol>
              <button type="button" className="rvb-cta" disabled>
                <Icon name="ic-lock" size={14} /> Matchmaking opens soon
              </button>
            </div>

            <ul className="rvb-modes">
              {others.map((m) => (
                <li key={m.id}>
                  <span className="rvb-mode-ic"><Icon name={m.icon} size={16} /></span>
                  <div>
                    <b>{m.name}</b>
                    <span>{m.detail}</span>
                  </div>
                  <span className="rvb-soon">Soon</span>
                </li>
              ))}
            </ul>
          </section>

          <section className="rvb-card rvb-in" style={{ ["--d" as string]: 9 }} aria-labelledby="rvb-tiers-title">
            <div className="rvb-card-head">
              <div>
                <h2 id="rvb-tiers-title">Tiers</h2>
                <p>Top 10 earn a season title; Gold and above a certificate</p>
              </div>
            </div>
            <ul className="rvb-tiers">
              {[...TIERS].reverse().map((t) => (
                <li key={t.id}>
                  <TierEmblem tier={t} size={22} />
                  <b>{t.name}</b>
                  <span>{fmt(t.min)}+</span>
                </li>
              ))}
            </ul>
          </section>
        </aside>
      </div>

      {/* ── The two sides ── */}
      <div className="rvb-sides">
        <div className="rvb-card rvb-team">
          <span className="rvb-team-ic red"><Icon name="ic-swords" size={18} /></span>
          <div>
            <h3>Red Team <small>Think like an attacker</small></h3>
            <p>Answer attacker MCQs, then land live exploits against interactive vulnerable apps.</p>
            <div className="rvb-tags"><span>SQLi</span><span>XSS</span><span>SSRF</span><span>IDOR</span><span>RCE</span></div>
          </div>
        </div>
        <div className="rvb-card rvb-team">
          <span className="rvb-team-ic blue"><Icon name="ic-shield" size={18} /></span>
          <div>
            <h3>Blue Team <small>Spot it before it costs you</small></h3>
            <p>Answer defender MCQs, then block incoming attacks from a streaming SOC console.</p>
            <div className="rvb-tags"><span>WAF</span><span>IDS</span><span>SIEM</span><span>Logs</span></div>
          </div>
        </div>
      </div>

      {/* ── Art ── */}
      <figure className="rvb-art">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/RED_VS_BLUE/red_vs_blue.webp"
          alt="Red team attackers launch exploits at a city while the blue team blocks them with a glowing shield"
          width={1600}
          height={893}
          loading="lazy"
        />
      </figure>
    </div>
  );
}
