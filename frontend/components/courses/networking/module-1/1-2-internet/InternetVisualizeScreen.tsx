"use client";

import Link from "next/link";
import { stageHref } from "@/lib/learn";
import { Icon } from "@/components/Icon";
import { SpeedControl, usePlaybackClock } from "../../shared/playbackSpeed";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { StepTracker } from "@/components/courses/networking/shared/StepTracker";
import { StageContinue } from "@/components/courses/networking/shared/StageContinue";
import "./viz12.css";

// Topic 1.2 visualization: follow Kevin's file across the world. The file
// travels in pieces through eight stops, crossing the sea on one of three
// undersea cables (or a slow satellite link if every cable is cut). The
// learner sends the file, cuts a cable and resends, inspects a stop, and
// turns on HTTPS to see what each stop can read.

const X = [60, 170, 280, 390, 570, 680, 790, 900];
const Y = 165;
const RR = 30;
const NP = 10; // pieces per file
const V = 150; // px per second on land
const F = [0.15, 0.3, 0.6, 1]; // sea speed factor by number of working cables
const LF = [207, 180, 207, 308]; // fallback path lengths

type Kind = "studio" | "isp" | "bb" | "land" | "client";
const T: Kind[] = ["studio", "isp", "bb", "land", "land", "bb", "isp", "client"];
const NM = [["Studio"], ["Your ISP"], ["Backbone"], ["Landing", "station"], ["Landing", "station"], ["Backbone"], ["Their ISP"], ["Client"]];
const FULL = [
  "Kevin’s studio", "Kevin’s ISP", "Backbone (Kevin’s side)", "Landing station (Kevin’s side)",
  "Landing station (client’s side)", "Backbone (client’s side)", "Client’s ISP", "Client’s network",
];
const COL: Record<Kind, [string, string]> = {
  studio: ["#e8f5ff", "#36b8f7"], isp: ["#f0eaff", "#aa8aff"], bb: ["#f0eaff", "#aa8aff"], land: ["#fff4e0", "#f0b84a"], client: ["#e5fbf4", "#4cdbb0"],
};
const IC: Record<Kind, ReactNode> = {
  studio: <><rect x="-17" y="-16" width="34" height="22" rx="3" /><path d="M-23 14h46M-8 6v8M8 6v8" /></>,
  client: <><rect x="-16" y="-20" width="32" height="12" rx="3" /><rect x="-16" y="-4" width="32" height="12" rx="3" /><rect x="-16" y="12" width="32" height="12" rx="3" /></>,
  isp: <><path d="M0 -4V18M-9 18h18" /><circle cx="0" cy="-9" r="3" /><path d="M-9 -15a13 13 0 0 1 18 0M-15 -21a21 21 0 0 1 30 0" /></>,
  bb: <><circle r="5" /><path d="M0 -8v-12M-4 -16l4 -4 4 4M0 8v12M-4 16l4 4 4 -4M-8 0h-12M-16 -4l-4 4 4 4M8 0h12M16 -4l4 4 -4 4" /></>,
  land: <path d="M-18 -6L0 -20L18 -6M-14 -6v22h28v-22M-4 16v-10h8v10" />,
};
const INFO: Record<Kind, [string, string, string]> = {
  studio: ["Where the file starts.", "Everything", "Everything"],
  isp: ["Connects a network to the internet.", "Sender, destination and the file", "Sender and destination only"],
  bb: ["Fast links between countries.", "Sender, destination and the file", "Sender and destination only"],
  land: ["Where an undersea cable comes ashore.", "Sender, destination and the file", "Sender and destination only"],
  client: ["Where the file arrives.", "Everything", "Everything"],
};
const MSG = [
  "All cables cut. Only slow satellite is left.",
  "Two cables cut. One cable carries everything.",
  "One cable cut. Traffic reroutes over the other two.",
  "All three cables work.",
];
const CD = ["M390 165Q480 75 570 165", "M390 165L570 165", "M390 165Q480 255 570 165", "M390 165L480 40L570 165"];
const TASKS = ["1. Send the file", "2. Cut a cable and resend", "3. Inspect a stop", "4. Turn on HTTPS"];

type Dot = { d: number; c: number; fin: boolean };

export default function InternetVisualizeScreen({
  topicId = "1-2",
  continueHref,
  tracker,
}: {
  topicId?: string;
  continueHref: string;
  tracker: { label: string; exitHref: string; xp: number };
}) {
  const clock = usePlaybackClock();
  const [on, setOn] = useState([true, true, true]);
  const [https, setHttps] = useState(false);
  const [sel, setSel] = useState(0);
  const [done, setDone] = useState([false, false, false, false]);
  const [ban, setBan] = useState<[string, string]>(["Ready", "Press Send to start."]);

  // animation state lives in refs so the 60fps loop never re-renders React
  const pathEls = useRef<(SVGPathElement | null)[]>([]);
  const dotEls = useRef<(SVGGElement | null)[]>([]);
  const ringEls = useRef<(SVGCircleElement | null)[]>([]);
  const lens = useRef<number[]>([...LF]);
  const dots = useRef<Dot[]>([]);
  const onRef = useRef(on);
  const httpsRef = useRef(https);
  const [packetLog, setPacketLog] = useState<string[]>([]);
  const idle = useRef(true);
  const running = useRef(false);
  const cur = useRef(0);
  const rr = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  onRef.current = on;
  httpsRef.current = https;

  const nA = () => onRef.current.filter(Boolean).length;

  const pos = (d: number, c: number): [number, number] => {
    if (d < 330) return [60 + d, Y];
    d -= 330;
    const L = lens.current[c];
    if (d < L) {
      const p = pathEls.current[c]?.getPointAtLength(d);
      if (p) return [p.x, p.y];
    }
    return [570 + Math.min(d - L, 330), Y];
  };
  const stopAt = (j: number, c: number) => (j < 4 ? 110 * j : 330 + lens.current[c] + 110 * (j - 4));

  const spawn = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    dots.current = Array.from({ length: NP }, (_, k) => ({ d: -k * 45, c: -1, fin: false }));
    dotEls.current.forEach((g) => { if (g) g.style.display = "none"; });
    rr.current = 0;
    running.current = true;
    const my = ++cur.current;
    let t0 = clock.now();
    setPacketLog(["+0.0s  " + (idle.current ? "Preview" : "Send") + ": studio sending " + NP + " packets"]);
    const sentWithCutCable = !idle.current && nA() < 3;
    let last = t0;

    const frame = (ts: number) => {
      if (!running.current || my !== cur.current) return;
      if (t0 > ts) t0 = last = ts;
      const dt = Math.min((ts - last) / 1000, 0.05 * clock.rate);
      const t = (ts - t0) / 1000;
      const f = F[nA()];
      const hot = new Set<number>();
      let arr = 0;
      last = ts;

      dots.current.forEach((o, k) => {
        const el = dotEls.current[k];
        if (o.fin) { arr++; return; }
        if (o.c < 0 && o.d >= 330) {
          const a = onRef.current.flatMap((v, q) => (v ? [q] : []));
          o.c = a.length ? a[rr.current++ % a.length] : 3;
          const route = o.c === 3 ? "satellite" : "cable " + String.fromCharCode(65 + o.c);
          const entry = "+" + t.toFixed(1) + "s  Packet " + (k + 1) + " routed via " + route;
          setPacketLog(lines => [...lines.slice(-5), entry]);
        }
        const sea = o.c >= 0 && o.d >= 330 && o.d < 330 + lens.current[o.c];
        o.d += V * (sea ? f : 1) * dt;
        const c = o.c < 0 ? 0 : o.c;
        if (o.d >= stopAt(7, c)) { o.fin = true; if (el) el.style.display = "none"; arr++; return; }
        if (!el) return;
        if (o.d < 0) { el.style.display = "none"; return; }
        const [px, py] = pos(o.d, c);
        el.setAttribute("transform", `translate(${px.toFixed(1)} ${py.toFixed(1)})`);
        el.style.display = "block";
        el.classList.toggle("sec", httpsRef.current);
        for (let j = 0; j < 8; j++) if (Math.abs(o.d - stopAt(j, c)) < 12) hot.add(j);
      });
      ringEls.current.forEach((r, j) => r?.classList.toggle("hot", hot.has(j)));

      if (arr === NP) {
        running.current = false;
        setPacketLog(lines => [...lines.slice(-5), "+" + t.toFixed(1) + "s  All " + NP + " packets reached the client"]);
        const wasIdle = idle.current;
        if (!wasIdle) {
          const n = nA();
          setDone((d) => [true, d[1] || sentWithCutCable, d[2], d[3]]);
          setBan([`Delivered in ${t.toFixed(1)} s`, n === 3 ? "No one owns the whole path." : n === 0 ? "Satellite only, so much slower." : MSG[n]]);
          idle.current = true;
        }
        // keep a quiet demo loop running between sends
        timer.current = setTimeout(() => { if (cur.current === my && idle.current) spawn(); }, wasIdle ? 1800 : 3000);
      } else {
        clock.frame(frame);
      }
    };
    clock.frame(frame);
  }, []);

  useEffect(() => {
    pathEls.current.forEach((p, i) => {
      try { lens.current[i] = p?.getTotalLength() || LF[i]; } catch { lens.current[i] = LF[i]; }
    });
    spawn();
    return () => {
      cur.current++;
      running.current = false;
      if (timer.current) clearTimeout(timer.current);
    };
  }, [spawn]);

  const send = () => {
    idle.current = false;
    setBan(["Sending", `The file travels in ${NP} pieces.`]);
    spawn();
  };

  const cut = (k: number) => {
    const next = on.map((v, i) => (i === k ? !v : v));
    setOn(next);
    const n = next.filter(Boolean).length;
    setBan([`${n} of 3 cables working`, MSG[n]]);
  };

  const pick = (j: number) => {
    setSel(j);
    setDone((d) => [d[0], d[1], true, d[3]]);
  };

  const setTls = (v: boolean) => {
    setHttps(v);
    if (v) setDone((d) => [d[0], d[1], d[2], true]);
    setBan(v ? ["HTTPS is on", "Stops can see where the file goes, not what it says."] : ["HTTPS is off", "Any stop can read the file."]);
  };

  const n = on.filter(Boolean).length;
  const all = done.every(Boolean);
  const kind = T[sel];
  const info = INFO[kind];
  const ends = kind === "studio" || kind === "client";
  const keyAct = (fn: () => void) => (e: React.KeyboardEvent) => {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); fn(); }
  };

  return (
    <div className="v12">
      <StepTracker current="visualize" progressPct={40} label={tracker.label} exitHref={tracker.exitHref} xp={all ? tracker.xp : 0} />

      <main className="v12-app">
        <section className="v12-left">
          <div className="v12-heading">
            <div className="v12-eye">VISUALIZATION</div>
            <h1>Follow Kevin&rsquo;s file across the world</h1>
            <p className="v12-sub">Send the file, cut a cable, and turn on HTTPS.</p>
          </div>

          <div className="v12-sim">
            <div className="v12-top">
              <span className="network-ready"><i />Ready</span>
              <div className="v12-pill">{n} OF 3 CABLES WORKING</div>
              <div className="module-one-actions">
                <button type="button" className="network-viz-secondary" onClick={send}>Replay</button>
                <button type="button" className="network-viz-primary" onClick={send}>Send</button>
              </div>
            </div>

            <div className="v12-controlbar">
              <div className="v12-controlgroup">
                <span className="v12-lb">UNDERSEA CABLES</span>
                <div className="v12-chips">
                  {on.map((v, k) => (
                    <button key={k} className={`v12-chip${v ? " on" : ""}`} aria-pressed={v} style={{ ["--c" as string]: "#38bdf8" }} onClick={() => cut(k)}>
                      <i />Cable {k + 1}
                    </button>
                  ))}
                </div>
              </div>
              <div className="v12-controlgroup">
                <span className="v12-lb">HTTPS</span>
                <div className="v12-chips">
                  <button className={`v12-chip${!https ? " on" : ""}`} aria-pressed={!https} style={{ ["--c" as string]: "#f87171" }} onClick={() => setTls(false)}><i />Off</button>
                  <button className={`v12-chip${https ? " on" : ""}`} aria-pressed={https} style={{ ["--c" as string]: "#34d399" }} onClick={() => setTls(true)}><i />On</button>
                </div>
              </div>
              <SpeedControl clock={clock} />
            </div>

            <div className="v12-netwrap">
              <svg className="v12-map" viewBox="0 0 960 290" role="img" aria-label="Kevin's file travels from his studio through his ISP, a backbone and a landing station, across three undersea cables, then through the client's landing station, backbone and ISP to the client">
                <rect x="425" y="70" width="130" height="170" rx="20" fill="#e6f4ff" stroke="#bfe0fb" strokeDasharray="4 5" />
                <text className="v12-rtl" x="490" y="88">SEA</text>
                <text className="v12-rtl" x="480" y="12">SATELLITE</text>

                <g>
                  {X.slice(0, 7).map((x, i) => (i === 3 ? null : <line key={i} className="v12-ln" x1={x} y1={Y} x2={X[i + 1]} y2={Y} />))}
                  {CD.map((d, i) => (
                    <path
                      key={d}
                      ref={(el) => { pathEls.current[i] = el; }}
                      d={d}
                      className={i < 3 ? "v12-cab" : "v12-cab sat"}
                      style={i < 3 ? { opacity: on[i] ? 1 : 0.15, strokeDasharray: on[i] ? undefined : "6 8" } : { opacity: n ? 0.3 : 1 }}
                    />
                  ))}
                  {[108, 153, 232].map((y, k) => <text key={y} className="v12-rtl" x="480" y={y}>CABLE {k + 1}</text>)}
                  {[0, 1, 2].map((k) => (
                    <path key={k} d={CD[k]} className="v12-hit" tabIndex={0} role="button" aria-label={`Switch cable ${k + 1} on or off`} onClick={() => cut(k)} onKeyDown={keyAct(() => cut(k))} />
                  ))}
                </g>

                <g transform="translate(480 40)" style={{ opacity: n ? 0.35 : 1 }}>
                  <g className="v12-ic" style={{ ["--s" as string]: "#9aa9c7" }}>
                    <rect x="-7" y="-7" width="14" height="14" rx="3" /><rect x="-27" y="-4" width="14" height="8" /><rect x="13" y="-4" width="14" height="8" />
                  </g>
                </g>

                <g>
                  {Array.from({ length: NP }).map((_, k) => (
                    <g key={k} ref={(el) => { dotEls.current[k] = el; }} className="v12-dot" style={{ display: "none" }}>
                      <rect x="-9" y="-7" width="18" height="14" rx="4" />
                    </g>
                  ))}
                </g>

                <g>
                  {X.map((x, j) => {
                    const [fill, stroke] = COL[T[j]];
                    return (
                      <g
                        key={j}
                        className={`v12-node${j === sel ? " sel" : ""}`}
                        transform={`translate(${x} ${Y})`}
                        tabIndex={0}
                        role="button"
                        aria-label={FULL[j]}
                        aria-pressed={j === sel}
                        style={{ ["--f" as string]: fill, ["--s" as string]: stroke }}
                        onClick={() => pick(j)}
                        onKeyDown={keyAct(() => pick(j))}
                      >
                        <circle ref={(el) => { ringEls.current[j] = el; }} className="ring" r={RR} />
                        <circle className="body" r={RR} />
                        <g className="v12-ic" transform="scale(.8)">{IC[T[j]]}</g>
                        <text className="v12-nname" y={RR + 22}>
                          {NM[j].map((s, k) => <tspan key={s} x="0" dy={k ? 15 : 0}>{s}</tspan>)}
                        </text>
                      </g>
                    );
                  })}
                </g>
              </svg>
            </div>

            {ban[0] !== "Ready" && (<div className="v12-ban" role="status" aria-live="polite">
              <i>✓</i>
              <div><b>{ban[0]}</b><span>{ban[1]}</span></div>
            </div>)}

            <div className="v12-stepsrow">
              {TASKS.map((t, k) => (
                <div key={t} className={`v12-st${done[k] ? " d" : ""}`}>
                  <div className="ck">✓</div>
                  <div><b>{t}</b></div>
                </div>
              ))}
            </div>
          </div>
        </section>

        <aside className="v12-right">
          <section className="v12-sidecard">
            <div className="v12-sidehead"><b>STOP INSPECTOR</b><span className="v12-hop">STOP {sel + 1} OF 8</span></div>
            <div className="v12-hname">{FULL[sel]}</div>
            <div className="v12-hc"><span>JOB</span><b>{info[0]}</b></div>
            <div className={`v12-hc${ends ? "" : https ? " ok" : " bad"}`}><span>CAN SEE</span><b>{info[https ? 2 : 1]}</b></div>
            <p className="v12-insnote">Click any stop on the map to inspect it.</p>
          </section>
          <section className="v12-packet-log" aria-label="Packet log">
            <header>Packet log <span>Live</span></header>
            <ol>{packetLog.map(line => <li key={line}>{line}</li>)}</ol>
          </section>
        </aside>

        <footer className="v12-bottom">
          <Link href={stageHref({ id: topicId }, "concept")} className="btn v12-btn" style={{ marginInlineEnd: "auto" }}>
            <Icon name="ic-arrow-l" size={14} /> Back to Concept
          </Link>
          <StageContinue topicId={topicId} stage="visualize" href={continueHref} disabled={!all} className="btn module-one-game">
            Continue to Game <Icon name="ic-arrow" size={15} />
          </StageContinue>
        </footer>
      </main>
    </div>
  );
}
