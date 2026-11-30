"use client";

import { SpeedControl, usePlaybackClock } from "../../shared/playbackSpeed";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Icon } from "@/components/Icon";
import { StepTracker } from "@/components/courses/networking/shared/StepTracker";
import { StageContinue } from "@/components/courses/networking/shared/StageContinue";
import { stageHref } from "@/lib/learn";
import "@/components/courses/networking/shared/visualize.css";
import "./viz13.css";

// Topic 1.3 visualization: follow your data as bytes. Same console layout
// as topic 1.1 (visualize.css): the canvas in the middle with its toolbar and
// task stepper, and a side panel with the message, a byte inspector and the
// interceptor's log. The learner types a message, reads its bytes in
// decimal / binary / hex / octal, sends it past an interceptor tapping the
// cable, then turns on encryption (a simple XOR key) so the interceptor only
// gets scrambled bytes.

type Fmt = "dec" | "bin" | "hex" | "oct";
const FM: { key: Fmt; label: string; c: string }[] = [
  { key: "dec", label: "Decimal", c: "#38bdf8" },
  { key: "bin", label: "Binary", c: "#a78bfa" },
  { key: "hex", label: "Hex", c: "#f2b84b" },
  { key: "oct", label: "Octal", c: "#34d399" },
];

const TASKS = [
  { title: "Type a message", sub: "One character = one byte", icon: "ic-msg" },
  { title: "Change the view", sub: "Same byte, different notation", icon: "ic-hash" },
  { title: "Send it unprotected", sub: "The interceptor reads it all", icon: "ic-eye" },
  { title: "Turn on encryption", sub: "Only scrambled bytes leak", icon: "ic-lock" },
];

// Scene geometry (drawn on 760 x 440, shown cropped to y 92-402 so the
// devices come out as large as possible on short screens): sender → router → receiver on one
// cable, the interceptor taps the cable before the router
const Y = 160;
const SENDER = 140, ROUTER = 380, RECEIVER = 620, TAP = 262;
const NODE = 55; // half the size of a device tile (1.1 uses 44)
const HUB = 56; // router radius (1.1 uses 44)
const INTER_Y = 300; // interceptor centre
const INTER = 42; // interceptor tile is smaller: it's secondary
const X0 = SENDER + NODE, X1 = RECEIVER - NODE;
const GAP = 380, DUR = 1900; // ms between bytes, ms per byte crossing

const ICONS = {
  laptop: "M4 4h16v11H4zM2 19h20l-2-4H4z",
  desktop: "M3 4.5h18v12H3zM9 20.5h6M12 16.5v4",
  eye: "M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12zM12 9.2a2.8 2.8 0 1 0 0 5.6 2.8 2.8 0 0 0 0-5.6z",
};

const toBytes = (m: string) => Array.from(m).map((ch) => { const c = ch.charCodeAt(0); return c > 126 || c < 32 ? 63 : c; });
const fmtByte = (b: number, f: Fmt) =>
  f === "dec" ? String(b) : f === "bin" ? b.toString(2).padStart(8, "0") : f === "hex" ? b.toString(16).toUpperCase().padStart(2, "0") : b.toString(8).padStart(3, "0");
const glyph = (b: number) => (b >= 32 && b < 127 ? String.fromCharCode(b) : "·");

function SceneNode({
  cx, cy, icon, color, label, sub, subColor = "#5b6789", pulse, onPick, pickLabel, hot, size = NODE,
}: {
  size?: number; cx: number; cy: number; icon: keyof typeof ICONS; color: string; label: string; sub: string; subColor?: string; pulse?: string; onPick?: () => void; pickLabel?: string; hot?: boolean;
}) {
  const h = size;
  const s = (42 / 24) * (size / NODE);
  return (
    <g
      className={`vz-dev${onPick ? " pick" : ""}${hot ? " hot" : ""}`}
      onClick={onPick}
      role={onPick ? "button" : undefined}
      tabIndex={onPick ? 0 : undefined}
      aria-label={pickLabel}
      onKeyDown={onPick ? (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onPick(); } } : undefined}
    >
      {pulse && (
        <circle cx={cx} cy={cy} r={h} fill="none" stroke={color} strokeWidth={2}>
          <animate attributeName="r" values={`${h};${h + 28}`} dur="2.4s" begin={pulse} repeatCount="indefinite" />
          <animate attributeName="opacity" values="0.55;0" dur="2.4s" begin={pulse} repeatCount="indefinite" />
        </circle>
      )}
      <rect className="tile" x={cx - h} y={cy - h} width={h * 2} height={h * 2} rx={30} fill="url(#tile)" stroke={color} strokeOpacity={0.55} strokeWidth={1.5} filter="url(#shadow)" />
      <rect x={cx - h} y={cy - h} width={h * 2} height={h} rx={30} fill="url(#sheen)" />
      <g transform={`translate(${cx - 12 * s},${cy - 12 * s}) scale(${s})`}>
        <path d={ICONS[icon]} fill="none" stroke={color} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" />
      </g>
      <g transform={`translate(${cx},${cy + h + 24})`}>
        <rect x={-66} y={-14} width={132} height={41} rx={12} fill="#fff" stroke="#dbe3f5" />
        <text y={2} textAnchor="middle" fontSize={13.5} fontWeight={700} fill="#12224f">{label}</text>
        <text y={18} textAnchor="middle" fontSize={10} fill={subColor} fontFamily="Monaco, Menlo, monospace">{sub}</text>
      </g>
    </g>
  );
}

type LogLine = { k: number; at: string; b: number; enc: boolean };

export default function DataVisualizeScreen({
  topicId = "1-3",
  continueHref,
  tracker,
}: {
  topicId?: string;
  continueHref: string;
  tracker: { label: string; exitHref: string; xp: number };
}) {
  const clock = usePlaybackClock();
  const [msg, setMsg] = useState("HELLO");
  const [fmt, setFmt] = useState<Fmt>("dec");
  const [enc, setEnc] = useState(false);
  const [key, setKey] = useState(170);
  const [done, setDone] = useState([false, false, false, false]);
  const [ban, setBan] = useState<[string, string]>(["Ready", "Press Send, or click the sender, to start."]);
  const [paused, setPaused] = useState(false);
  const [shown, setShown] = useState(0); // bytes past the interceptor
  const [got, setGot] = useState(0); // bytes at the receiver
  const [cur, setCur] = useState(0); // byte shown in the inspector
  const [log, setLog] = useState<LogLine[]>([]);

  const msgRef = useRef(msg), encRef = useRef(enc), keyRef = useRef(key), fmtRef = useRef(fmt);
  msgRef.current = msg; encRef.current = enc; keyRef.current = key; fmtRef.current = fmt;
  const pausedRef = useRef(false);
  const pkEls = useRef<(SVGGElement | null)[]>([]);
  const rtRef = useRef<SVGGElement>(null);
  const tapRef = useRef<SVGGElement>(null);
  const logRef = useRef<HTMLDivElement>(null);
  const logK = useRef(0);
  const tok = useRef(0);
  const raf = useRef(0);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const keyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const later = (fn: () => void, ms: number) => { timers.current.push(setTimeout(fn, ms / clock.rate)); };
  const wireOf = () => toBytes(msgRef.current).map((b) => (encRef.current ? b ^ keyRef.current : b));

  const send = useCallback((auto: boolean) => {
    const t = ++tok.current;
    cancelAnimationFrame(raf.current);
    rtRef.current?.classList.remove("on");
    tapRef.current?.classList.remove("on");
    const n = toBytes(msgRef.current).length;
    if (n && !auto) setDone((d) => [true, d[1], d[2], d[3]]);
    setShown(0);
    setGot(0);
    setCur(0);
    pkEls.current.forEach((g) => g?.setAttribute("opacity", "0"));
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (auto && reduce) return;
    if (!n) { if (!auto) setBan(["Type a message", "Add at least one character."]); return; }
    if (!auto) setBan(["Sending", "The bytes travel one at a time."]);

    const tot = (n - 1) * GAP + DUR;
    const TQ = (TAP - X0) / (X1 - X0);
    let el = 0, last = 0, lastS = 0, lastG = 0, lastC = 0;

    const end = () => {
      if (auto) { later(() => { if (t === tok.current) send(true); }, 1800); return; }
      if (encRef.current) {
        setDone((d) => [d[0], d[1], d[2], true]);
        setBan(["Encrypted", "The interceptor sees only scrambled bytes."]);
      } else {
        setDone((d) => [d[0], d[1], true, d[3]]);
        setBan(["Intercepted", `The interceptor can read “${msgRef.current}”.`]);
      }
      later(() => { if (t === tok.current) send(true); }, 3000);
    };

    const frame = (ts: number) => {
      if (t !== tok.current) return;
      // A clock that stands still while paused
      if (last && !pausedRef.current) el += ts - last;
      last = ts;
      if (reduce) el = tot;
      const W = wireOf();
      let ns = 0, ng = 0, nc = lastC, inR = false, nt = false;
      for (let i = 0; i < n; i++) {
        const g = pkEls.current[i];
        const q = Math.max(0, Math.min(1, (el - i * GAP) / DUR));
        const x = X0 + (X1 - X0) * q;
        if (q >= TQ) ns++;
        if (q >= 1) ng++;
        if (q > 0 && q < 1) { nc = i; if (Math.abs(x - ROUTER) < HUB + 2) inR = true; if (Math.abs(x - TAP) < 36) nt = true; }
        let o = q <= 0 || q >= 1 ? 0 : Math.min(q / 0.06, (1 - q) / 0.08, 1);
        if (Math.abs(x - ROUTER) < HUB - 10) o *= 0.18; // inside the router
        if (!g) continue;
        g.setAttribute("transform", `translate(${x.toFixed(1)},${Y})`);
        g.setAttribute("opacity", String(o));
        g.classList.toggle("enc", encRef.current);
        const [pv, pc] = g.querySelectorAll("text");
        if (pv) pv.textContent = fmtByte(W[i], fmtRef.current);
        if (pc) pc.textContent = glyph(W[i]);
      }
      rtRef.current?.classList.toggle("on", inR);
      tapRef.current?.classList.toggle("on", nt);
      if (ns !== lastS) {
        // Each byte that passes the tap is a line in the interceptor's log
        const at = `+${(el / 1000).toFixed(1).padStart(4, "0")}s`;
        const fresh = W.slice(lastS, ns).map((b) => ({ k: logK.current++, at, b, enc: encRef.current }));
        setLog((l) => [...l, ...fresh].slice(-60)); // keep a scrollable history
        lastS = ns;
        setShown(ns);
      }
      if (ng !== lastG) { lastG = ng; setGot(ng); }
      if (nc !== lastC) { lastC = nc; setCur(nc); }
      if (el < tot) raf.current = clock.frame(frame);
      else end();
    };
    raf.current = clock.frame(frame);
  }, []);

  useEffect(() => {
    send(true);
    const ts = timers.current;
    return () => {
      tok.current++;
      cancelAnimationFrame(raf.current);
      ts.forEach(clearTimeout);
      if (keyTimer.current) clearTimeout(keyTimer.current);
    };
  }, [send]);

  // Follow new lines only while the learner is at the bottom of the log,
  // so scrolling up to read older bytes isn't interrupted
  const followLog = useRef(true);
  useEffect(() => {
    const el = logRef.current;
    if (el && followLog.current) el.scrollTop = el.scrollHeight;
  }, [log]);


  const onMsg = (raw: string) => {
    const clean = raw.replace(/[^ -~]/g, "?").slice(0, 8);
    msgRef.current = clean;
    setMsg(clean);
    setDone((d) => [true, d[1], d[2], d[3]]);
    setBan(["New message", clean !== raw ? "Only keyboard characters work here." : "Each character is one byte."]);
    send(true);
  };

  const onFmt = (f: Fmt, label: string) => {
    fmtRef.current = f;
    setFmt(f);
    setDone((d) => [d[0], true, d[2], d[3]]);
    setBan([label, "Same data, different way of writing it."]);
  };

  const onEnc = (v: boolean) => {
    encRef.current = v;
    setEnc(v);
    send(false);
  };

  const onKey = (v: number) => {
    keyRef.current = v;
    setKey(v);
    if (keyTimer.current) clearTimeout(keyTimer.current);
    keyTimer.current = setTimeout(() => send(false), 250);
  };

  const B = toBytes(msg);
  const W = B.map((b) => (enc ? b ^ key : b));
  const n = B.length;
  const all = done.every(Boolean);
  const recv = B.map((b, i) => (i < got ? String.fromCharCode(b) : "_")).join("");
  const seen = W.slice(0, shown).map(glyph).join("");
  const fm = FM.find((f) => f.key === fmt)!;
  const ci = Math.min(cur, Math.max(n - 1, 0));
  const cb = B[ci];

  // The byte on the wire right now, written every way
  const fields: { k: string; f?: Fmt; v: string; note?: string }[] = n
    ? [
        { k: "Character", v: `'${glyph(cb)}'`, note: `byte ${ci + 1} of ${n}` },
        { k: "Decimal", f: "dec", v: fmtByte(cb, "dec") },
        { k: "Binary", f: "bin", v: fmtByte(cb, "bin") },
        { k: "Hex", f: "hex", v: fmtByte(cb, "hex") },
        { k: "Octal", f: "oct", v: fmtByte(cb, "oct") },
        { k: "On the wire", v: enc ? fmtByte(W[ci], fmt) : "same", note: enc ? `scrambled with key ${key}` : "not encrypted" },
      ]
    : [];

  return (
    <div className="vz vz13">
      <StepTracker current="visualize" progressPct={40} label={tracker.label} exitHref={tracker.exitHref} xp={all ? tracker.xp : 0} />

      <div className="vz-main">
        {/* ---- canvas column ---- */}
        <section className="vz-stage">
          <header className="vz-top">
            <div className="vz-title">
              <div className="vz-kicker"><i />Visualization · Topic 1.3</div>
              <h1 className="disp">Follow your data as bytes</h1>
              <p>Everything you send is just bytes on a cable. Send a message past the interceptor, then turn on encryption and send it again.</p>
            </div>
          </header>

          <div className={`vz-canvas${paused ? " paused" : ""}`}>
            <div className="vz-canvas-bar">
              <span className="network-ready"><i />{paused ? "Paused" : "Ready"}</span>
              <span className="vz-count mono">{n} {n === 1 ? "byte" : "bytes"} · {n * 8} bits</span>
              <div className="module-one-actions">
                <button type="button" className="network-viz-secondary" onClick={() => send(false)}>Replay</button>
                <button type="button" className="network-viz-primary" onClick={() => send(false)}>Send</button>
              </div>
            </div>
            <div className="module-one-options">
                <div className="vz-seg" role="radiogroup" aria-label="Read bytes as">
                  {FM.map((f) => (
                    <button key={f.key} type="button" role="radio" aria-checked={f.key === fmt} className={f.key === fmt ? "on" : undefined} style={{ ["--c" as string]: f.c }} onClick={() => onFmt(f.key, f.label)}>
                      <i />{f.label}
                    </button>
                  ))}
                </div>
                <div className="vz-seg" role="radiogroup" aria-label="Encryption">
                  <button type="button" role="radio" aria-checked={!enc} className={!enc ? "on" : undefined} style={{ ["--c" as string]: "#f87171" }} onClick={() => onEnc(false)}><i />Unencrypted</button>
                  <button type="button" role="radio" aria-checked={enc} className={enc ? "on" : undefined} style={{ ["--c" as string]: "#34d399" }} onClick={() => onEnc(true)}><i />Encrypted</button>
                </div>
              <SpeedControl clock={clock} />
            </div>

            {/* the message, byte by byte */}
            <div className="vz13-bytes" aria-label="Message as bytes">
              <span className="vz13-lab" style={{ ["--c" as string]: fm.c }}><i />Message as bytes</span>
              <div className="vz13-tiles">
                {B.map((b, i) => (
                  <div key={i} className={`vz13-tl${i === ci && n ? " cur" : ""}`} style={{ ["--c" as string]: fm.c }}>
                    <b className="mono">{fmtByte(b, fmt)}</b><span className="mono">{glyph(b)}</span>
                  </div>
                ))}
                {!n && <div className="vz13-empty">Type a message in the side panel</div>}
              </div>
            </div>

            <div className="vz-svg-wrap">
              <svg viewBox="0 92 760 310" className="vz-svg" role="img" aria-label="A message travels as bytes from the sender, through the router, to the receiver. An interceptor taps the cable before the router.">
                <defs>
                  <radialGradient id="hubg" cx="35%" cy="30%" r="80%"><stop offset="0" stopColor="#7dd3fc" /><stop offset=".5" stopColor="#3b82f6" /><stop offset="1" stopColor="#1d4ed8" /></radialGradient>
                  <radialGradient id="aura" cx="50%" cy="50%" r="50%"><stop offset="0" stopColor="#38bdf8" stopOpacity=".22" /><stop offset="1" stopColor="#38bdf8" stopOpacity="0" /></radialGradient>
                  <linearGradient id="tile" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ffffff" /><stop offset="1" stopColor="#f1f5ff" /></linearGradient>
                  <linearGradient id="sheen" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff" stopOpacity=".13" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></linearGradient>
                  <filter id="shadow" x="-40%" y="-40%" width="180%" height="180%"><feDropShadow dx="0" dy="10" stdDeviation="9" floodColor="#1e3a8a" floodOpacity=".16" /></filter>
                  <filter id="glow" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="3" result="b" /><feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
                </defs>

                <circle cx={ROUTER} cy={Y} r={170} fill="url(#aura)" />
                <circle cx={ROUTER} cy={Y} r={118} fill="none" stroke="rgba(29,78,216,.16)" strokeDasharray="3 9" className="vz-spin" />

                {/* the cable */}
                <path d={`M${SENDER},${Y} L${RECEIVER},${Y}`} stroke="#e4eaf8" strokeWidth={8} strokeLinecap="round" fill="none" />
                <path d={`M${SENDER},${Y} L${RECEIVER},${Y}`} stroke={enc ? "#34d399" : "#38bdf8"} strokeOpacity={0.9} strokeWidth={2.5} strokeLinecap="round" strokeDasharray="2 12" fill="none" className="vz-flow" />

                {/* the interceptor's tap */}
                <g ref={tapRef} className="vz13-tap">
                  <path d={`M${TAP},${Y} L${TAP},${INTER_Y - INTER}`} stroke="#f87171" strokeWidth={2} strokeDasharray="3 6" fill="none" className="tapl" />
                  <circle cx={TAP} cy={Y} r={6} fill="#f87171" className="tapd" />
                </g>
                <SceneNode cx={TAP} cy={INTER_Y} size={INTER} icon="eye" color="#f87171" label="Interceptor" sub={seen ? `reads: ${seen}` : "taps the cable"} subColor={enc && seen ? "#7c5cd6" : "#c2414b"} />

                <SceneNode cx={SENDER} cy={Y} icon="laptop" color="#38bdf8" label="Sender" sub={n ? `"${msg}"` : "no message"} pulse="0s" onPick={() => send(false)} pickLabel="Send the message" />
                <SceneNode cx={RECEIVER} cy={Y} icon="desktop" color="#34d399" label="Receiver" sub={got ? recv : "waiting…"} subColor="#0b7a55" />

                {/* the router */}
                <g ref={rtRef} className="vz13-rt">
                  <circle cx={ROUTER} cy={Y} r={HUB + 8} fill="none" stroke="#38bdf8" strokeWidth={2}>
                    <animate attributeName="r" values={`${HUB + 8};${HUB + 44}`} dur="2.6s" repeatCount="indefinite" />
                    <animate attributeName="opacity" values="0.6;0" dur="2.6s" repeatCount="indefinite" />
                  </circle>
                  <circle cx={ROUTER} cy={Y} r={HUB + 6} fill="none" stroke="rgba(125,211,252,.4)" strokeWidth={1.5} />
                  <circle cx={ROUTER} cy={Y} r={HUB} fill="url(#hubg)" filter="url(#shadow)" className="core" />
                  <g transform={`translate(${ROUTER - 30},${Y - 30}) scale(2.5)`}><path d="M4 14h16v6H4zM8 17h.01M12 17h.01M7 14V9M17 14V9" fill="none" stroke="#fff" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" /></g>
                  <g transform={`translate(${ROUTER},${Y + HUB + 24})`}>
                    <rect x={-66} y={-14} width={132} height={41} rx={12} fill="#eaf6fe" stroke="rgba(14,116,190,.35)" />
                    <text y={2} textAnchor="middle" fontSize={13.5} fontWeight={700} fill="#12224f">Router</text>
                    <text y={18} textAnchor="middle" fontSize={10} fill="#0e74be" fontFamily="Monaco, Menlo, monospace">forwards the bytes</text>
                  </g>
                </g>

                {/* the bytes on the cable */}
                <g>
                  {B.map((_, i) => (
                    <g key={`${msg}-${i}`} ref={(el) => { pkEls.current[i] = el; }} className="vz13-pk" opacity="0" filter="url(#glow)">
                      <rect x={-33} y={-17} width={66} height={34} rx={10} />
                      <text className="pv" y={-1} />
                      <text className="pc" y={12} />
                    </g>
                  ))}
                </g>
              </svg>
            </div>

            {/* the four tasks */}
            <ol className="vz-steps vz13-steps">
              {TASKS.map((s, k) => {
                const state = done[k] ? "done" : "todo";
                return (
                  <li key={s.title} className={state}>
                    <span className="vz-step-ic"><Icon name={state === "done" ? "ic-check" : s.icon} size={15} /></span>
                    <div>
                      <b>{k + 1}. {s.title}</b>
                      <span>{s.sub}</span>
                    </div>
                    <div className="vz-step-bar"><i style={{ width: state === "done" ? "100%" : "0%" }} /></div>
                  </li>
                );
              })}
            </ol>
          </div>
        </section>

        {/* ---- side panel ---- */}
        <aside className="vz-side">
          <div className="vz-panel">
            <div className="vz-ph">
              Your message
              <span className="vz-tag" style={{ ["--c" as string]: enc ? "#34d399" : "#f87171" }}>{enc ? "encrypted" : "not encrypted"}</span>
            </div>
            <div className="vz13-form">
              <label>
                <span>Message</span>
                <input className="mono" value={msg} maxLength={8} autoComplete="off" spellCheck={false} onChange={(e) => onMsg(e.target.value)} />
              </label>
              <label className={enc ? undefined : "off"}>
                <span>Key <b className="mono">{key}</b></span>
                <input type="range" min={128} max={255} value={key} disabled={!enc} aria-label="Encryption key" onChange={(e) => onKey(Number(e.target.value))} />
              </label>
            </div>
          </div>

          <div className="vz-panel">
            <div className="vz-ph">
              Byte inspector
              <span className="vz-tag" style={{ ["--c" as string]: fm.c }}>{n ? `byte ${ci + 1}/${n}` : "empty"}</span>
            </div>
            <dl className="vz-fields">
              {fields.map((x) => (
                <div key={x.k} className={x.f === fmt ? "hl" : undefined} style={x.f === fmt ? { ["--c" as string]: fm.c } : undefined}>
                  <dt>{x.k}</dt>
                  <dd><span className="mono">{x.v}</span>{x.note && <em>{x.note}</em>}</dd>
                </div>
              ))}
            </dl>
          </div>

          <div className={`vz-panel vz-term${paused ? " paused" : ""}`}>
            <div className="vz-ph">
              Interceptor log
              <span className="vz-live sm"><i />{paused ? "paused" : "live"}</span>
            </div>
            <div className="vz-log mono" ref={logRef} aria-live="off" tabIndex={0} aria-label="Interceptor log" onScroll={(e) => { const el = e.currentTarget; followLog.current = el.scrollHeight - el.scrollTop - el.clientHeight < 24; }}>
              {log.map((l) => (
                <div key={l.k}>
                  <span className="at">{l.at}</span>
                  <span style={{ color: l.enc ? "#c4b5fd" : "#ffc15a" }}>tap ← {fmtByte(l.b, fmt)}  &apos;{glyph(l.b)}&apos;</span>
                </div>
              ))}
            </div>
            <div className="vz-stats">
              <span>Reads <b className="mono" style={{ color: enc ? "#c4b5fd" : "#ffc15a" }}>{seen || "—"}</b></span>
              <span>Bytes <b className="mono">{shown}/{n}</b></span>
            </div>
          </div>

          <div className="vz-note" role="status" aria-live="polite">
            <Icon name="ic-bulb" size={16} />
            <p>
              <b>{ban[0]}.</b> {ban[1]}{" "}
              {enc ? "Each byte is scrambled with the key before it leaves; only the receiver, who has the key, can turn it back." : "Without encryption, the bytes on the cable are the message itself."}
            </p>
          </div>
        </aside>
      </div>

      <footer className="vz-foot">
        <Link href={stageHref({ id: topicId }, "concept")} className="btn vz-back">
          <Icon name="ic-arrow-l" size={14} style={{ stroke: "currentColor" }} />Back to Concept
        </Link>
        <StageContinue topicId={topicId} stage="visualize" href={continueHref} style={{ background: "linear-gradient(120deg,#1d4ed8,#38bdf8)", color: "#fff" }}>
          Continue to Game<Icon name="ic-arrow" size={15} style={{ stroke: "#fff" }} />
        </StageContinue>
      </footer>
    </div>
  );
}
