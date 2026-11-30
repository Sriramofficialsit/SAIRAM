"use client";

// Shared building blocks for the Technical Concept screens (topic 1.1, 1.2, …):
// line icons, the captioned figure frame, numbered section headers, the
// auto-playing step player, the key-terms table and the takeaway box.
// Styles live in concept.css.

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Icon } from "@/components/Icon";

/** 24×24 stroke icon paths used inside diagrams */
export const P = {
  laptop: "M4 4h16v11H4zM2 19h20l-2-4H4z",
  desktop: "M3 4h18v12H3zM9 20h6M12 16v4",
  tv: "M3 4.5h18v12H3zM9 20.5h6M12 16.5v4",
  printer: "M7 8V3.5h10V8M4.5 8h15v8h-15zM7 15.5h10v5H7z",
  phone: "M9 4.5h6a1.5 1.5 0 0 1 1.5 1.5v12a1.5 1.5 0 0 1-1.5 1.5H9A1.5 1.5 0 0 1 7.5 18V6A1.5 1.5 0 0 1 9 4.5zM11 17.2h2",
  home: "M3 11l9-8 9 8M5 10v10h14V10M10 20v-6h4v6",
  office: "M4 21V8l8-5 8 5v13M9 21v-6h6v6M9 11h.01M15 11h.01",
  letter: "M3 6h18v12H3zM3 7l9 6 9-6",
  packet: "M21 8l-9-5-9 5v8l9 5 9-5zM3 8l9 5 9-5M12 13v8",
  wifi: "M2 9a15 15 0 0 1 20 0M5.5 12.5a10 10 0 0 1 13 0M9 16a5 5 0 0 1 6 0M12 19.5h.01",
  // flat body, antennas angled outward, status lights and Wi-Fi waves (reads as a router, not a lock)
  router: "M4 13.5h16a2 2 0 0 1 2 2v2.5a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-2.5a2 2 0 0 1 2-2zM6.5 13.5L5 7.5M17.5 13.5l1.5-6M6 16.75h.01M9 16.75h.01M12 16.75h.01M15 16.75h3M10.2 9.6a2.6 2.6 0 0 1 3.6 0M8.4 7.4a5.2 5.2 0 0 1 7.2 0",
  cable: "M6 3v6M10 3v6M4 9h8v4a4 4 0 0 1-8 0zM8 17v4M16 5v14",
  globe: "M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18zM3 12h18M12 3c2.5 2.7 3.8 5.7 3.8 9s-1.3 6.3-3.8 9c-2.5-2.7-3.8-5.7-3.8-9S9.5 5.7 12 3z",
  server: "M4 4h16v6H4zM4 14h16v6H4zM8 7h.01M8 17h.01M12 7h5M12 17h5",
  building: "M5 21V4h9v17M14 9h5v12M3 21h18M8 8h3M8 12h3M8 16h3",
  exchange: "M4 8h13l-3-3M20 16H7l3 3",
  file: "M6 3h8l5 5v13H6zM14 3v5h5M9 13h7M9 17h5",
  lock: "M6 11h12v10H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3",
  eye: "M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12zM12 9.2a2.8 2.8 0 1 0 0 5.6a2.8 2.8 0 1 0 0-5.6z",
  satellite: "M8.5 8.5l4 4M5 12l3-3 4 4-3 3zM12 5l3-3 4 4-3 3zM14.5 14.5a3 3 0 0 0 0-4M17 17a6.5 6.5 0 0 0 0-9",
  ship: "M3 16l2 4h14l2-4zM6 16V9h12v7M12 9V4M9 6h6",
  check: "M5 12.5l4.5 4.5L19 7.5",
  image: "M3 5h18v14H3zM3 16l5-5 4 4 3-3 6 6M15.5 9.5h.01",
  music: "M9 18V5l11-2v13M9 18a3 3 0 1 1-6 0a3 3 0 1 1 6 0zM20 16a3 3 0 1 1-6 0a3 3 0 1 1 6 0z",
  key: "M7.5 14.5a4 4 0 1 1 3.4-6.1L21 8.4v3.2h-2.4v2.2h-2.4v-2.2h-5.3a4 4 0 0 1-3.4 2.9zM6.5 10.5h.01",
  alert: "M12 3l10 18H2zM12 10v5M12 18h.01",
};

export const Ico = ({ d, stroke = "currentColor", size }: { d: string; stroke?: string; size?: number }) => (
  <svg viewBox="0 0 24 24" style={{ stroke, ...(size ? { width: size, height: size, flex: "none" } : {}) }}><path d={d} /></svg>
);

/** places a 24×24 path icon centred at (x, y) at the given pixel size */
export function IconAt({ x, y, d, size = 26, cls = "ico" }: { x: number; y: number; d: string; size?: number; cls?: string }) {
  const k = size / 24;
  return <g transform={`translate(${x - 12 * k},${y - 12 * k}) scale(${k})`}><path className={cls} d={d} /></g>;
}

/** a captioned figure frame for the light diagrams */
export function Figure({ n, title, children, note }: { n: number; title: string; children: ReactNode; note?: ReactNode }) {
  return (
    <figure className="tc-diagram">
      <figcaption className="tc-fig-cap">
        <span className="tc-fig-n">Fig {n}</span>
        <span>{title}</span>
      </figcaption>
      <div className="tc-fig-body">{children}</div>
      {note && <div className="tc-fig-note">{note}</div>}
    </figure>
  );
}

/** numbered section header; without a title the kicker is the heading */
export function SecHead({ n, kicker, title }: { n: string; kicker: string; title?: string }) {
  return (
    <header className={title ? "tc-sh tc-sh-titled" : "tc-sh"}>
      <span className="tc-sh-n">{n}</span>
      <div>
        <div className="tc-sh-k">{kicker}</div>
        {title && <h2 className="disp tc-h2">{title}</h2>}
      </div>
    </header>
  );
}

/** in-page section index shown under the hero */
export function SectionIndex({ items }: { items: readonly { id: string; n: string; kicker: string }[] }) {
  return (
    <nav className="tc-index" aria-label="On this page">
      {items.map((s) => (
        <a key={s.id} href={`#${s.id}`}><b>{s.n}</b>{s.kicker}</a>
      ))}
    </nav>
  );
}

export type JourneyStep = { icon?: string; d?: string; short: string; t: string; detail: string; ex: string };

const STEP_MS = 3600;

/** an auto-playing, steppable track of numbered stages */
export function Journey({ steps, kicker, title }: { steps: readonly JourneyStep[]; kicker: string; title: ReactNode }) {
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const last = steps.length - 1;
  const cur = steps[step];

  // start playing the first time the journey scrolls into view
  useEffect(() => {
    const el = rootRef.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (!("IntersectionObserver" in window)) { setPlaying(true); return; }
    const obs = new IntersectionObserver((es) => {
      if (es.some((e) => e.isIntersecting)) { setPlaying(true); obs.disconnect(); }
    }, { threshold: 0.5 });
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    if (!playing) return;
    if (step === last) { setPlaying(false); return; }
    const t = setTimeout(() => setStep((s) => s + 1), STEP_MS);
    return () => clearTimeout(t);
  }, [playing, step, last]);

  // any manual choice takes over from autoplay
  const go = (i: number) => { setPlaying(false); setStep(Math.max(0, Math.min(last, i))); };
  const togglePlay = () => {
    if (playing) { setPlaying(false); return; }
    if (step === last) setStep(0);
    setPlaying(true);
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowRight") { e.preventDefault(); go(step + 1); }
    if (e.key === "ArrowLeft") { e.preventDefault(); go(step - 1); }
  };

  const pct = (step / last) * 100;

  return (
    <div className="dj" ref={rootRef}>
      <div className="dj-head">
        <div>
          <div className="dj-kicker">{kicker}</div>
          <div className="disp dj-title">{title}</div>
        </div>
        <div className="dj-ctrl">
          <button className="dj-btn" onClick={() => go(step - 1)} disabled={step === 0} aria-label="Previous step">‹</button>
          <button className="dj-btn dj-play" onClick={togglePlay} aria-label={playing ? "Pause" : step === last ? "Replay" : "Play"}>
            <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden>
              {playing ? (
                <path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" fill="currentColor" />
              ) : step === last ? (
                <path d="M4 12a8 8 0 1 0 2.4-5.7M4 4v5h5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
              ) : (
                <path d="M8 5.5v13l10.5-6.5z" fill="currentColor" />
              )}
            </svg>
          </button>
          <button className="dj-btn" onClick={() => go(step + 1)} disabled={step === last} aria-label="Next step">›</button>
          <span className="dj-count">{step + 1}<i>/{steps.length}</i></span>
        </div>
      </div>

      <div className="dj-track" role="tablist" aria-label={kicker} onKeyDown={onKey}>
        <div className="dj-rail"><i style={{ width: `${pct}%` }} /></div>
        <div className="dj-packet" style={{ left: `${pct}%` }} aria-hidden>
          <Ico d={P.packet} stroke="#12224f" size={14} />
        </div>
        {steps.map((s, i) => (
          <button
            key={s.short}
            role="tab"
            aria-selected={i === step}
            tabIndex={i === step ? 0 : -1}
            className={`dj-stop${i < step ? " done" : ""}${i === step ? " on" : ""}`}
            style={{ left: `${(i / last) * 100}%` }}
            onClick={() => go(i)}
          >
            <span className="dj-dot">
              {s.icon ? <Icon name={s.icon} size={18} /> : <Ico d={s.d!} size={18} />}
            </span>
            <span className="dj-lbl">{s.short}</span>
          </button>
        ))}
      </div>

      <div className="dj-panel" key={step} role="tabpanel">
        <div className="dj-num">{String(step + 1).padStart(2, "0")}</div>
        <div>
          <div className="disp dj-step-title">{cur.t}</div>
          <p className="dj-detail">{cur.detail}</p>
          <p className="dj-ex"><b>Real life:</b> {cur.ex}</p>
        </div>
      </div>

      {playing && <div className="dj-timer" key={`t${step}`} style={{ animationDuration: `${STEP_MS}ms` }} />}
    </div>
  );
}

/** term / meaning / example table */
export function TermsTable({ rows }: { rows: readonly (readonly [string, string, string])[] }) {
  return (
    <div className="tc-table-wrap">
      <table className="tc-table">
        <thead><tr><th>Term</th><th>One-line meaning</th><th>Real-life example</th></tr></thead>
        <tbody>
          {rows.map(([t, m, e]) => (
            <tr key={t}><td className="tc-table-t">{t}</td><td>{m}</td><td className="tc-table-e">{e}</td></tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** a plain data table; mono columns are rendered in the code font */
export function DataTable({ head, rows, mono = [] }: { head: readonly string[]; rows: readonly (readonly string[])[]; mono?: readonly number[] }) {
  return (
    <div className="tc-table-wrap">
      <table className="tc-table tc-table-data">
        <thead><tr>{head.map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>{r.map((c, k) => <td key={k} className={mono.includes(k) ? "tc-mono" : undefined}>{c}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** a list of short headline + body points, each with an icon */
export function PointList({ items }: { items: readonly { icon: string; h: string; b: ReactNode }[] }) {
  return (
    <ul className="tc-points">
      {items.map((it) => (
        <li key={it.h}>
          <span className="tc-points-ic"><Icon name={it.icon} size={18} /></span>
          <div><div className="tc-points-h">{it.h}</div><p>{it.b}</p></div>
        </li>
      ))}
    </ul>
  );
}

export function Takeaway({ children }: { children: ReactNode }) {
  return (
    <section className="tc-take">
      <span className="tc-take-ic"><Icon name="ic-check" size={20} /></span>
      <div>
        <div className="tc-take-h">Key takeaway</div>
        <p>{children}</p>
      </div>
    </section>
  );
}

/** horizontal arrow for the light diagrams (x2 is the tip) */
export function Arrow({ x1, x2, y, cls = "arrow" }: { x1: number; x2: number; y: number; cls?: string }) {
  const dir = x2 > x1 ? 1 : -1;
  return (
    <g className={cls}>
      <line x1={x1} y1={y} x2={x2 - dir * 2} y2={y} />
      <path d={`M${x2 - dir * 8},${y - 5} L${x2},${y} L${x2 - dir * 8},${y + 5}`} />
    </g>
  );
}

/** vertical arrow for the light diagrams (y2 is the tip) */
export function DownArrow({ x, y1, y2 }: { x: number; y1: number; y2: number }) {
  const dir = y2 > y1 ? 1 : -1;
  return (
    <g className="arrow">
      <line x1={x} y1={y1} x2={x} y2={y2 - dir * 2} />
      <path d={`M${x - 5},${y2 - dir * 8} L${x},${y2} L${x + 5},${y2 - dir * 8}`} />
    </g>
  );
}

/** dark "Try it" lab frame used by the interactive exercises */
export function Lab({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <div className="tc-dark tc-lab">
      <div className="tc-dark-bar">
        <span className="tc-live"><i />Try it · {title}</span>
        {hint && <span className="tc-lab-hint">{hint}</span>}
      </div>
      {children}
    </div>
  );
}

/** a tone-coloured term card (blue, violet, teal, amber) */
export function TermCard({ tone, icon, t, b, ex }: { tone: "blue" | "violet" | "teal" | "amber"; icon: string; t: string; b: ReactNode; ex?: ReactNode }) {
  return (
    <div className={`tc-term ${tone}`}>
      <span className="tc-ico"><Icon name={icon} /></span>
      <div className="disp tc-term-t">{t}</div>
      <p className="tc-term-b">{b}</p>
      {ex && <p className="tc-term-ex">{ex}</p>}
    </div>
  );
}

/** shuffle a copy, never returning the original order */
export function shuffled<T>(a: readonly T[]): T[] {
  const o = a.slice();
  for (let i = o.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [o[i], o[j]] = [o[j], o[i]];
  }
  if (o.length > 1 && o.every((v, i) => v === a[i])) o.reverse();
  return o;
}
