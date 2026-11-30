"use client";

import { SimulationLog } from "../../shared/simulationFeedback";
import { SpeedControl, usePlaybackClock } from "../../shared/playbackSpeed";
import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";
import Link from "next/link";
import { stageHref } from "@/lib/learn";
import type { TopicScreenProps } from "@/components/courses/networking/shared/topicScreen";
import { Icon } from "@/components/Icon";
import { StepTracker } from "@/components/courses/networking/shared/StepTracker";
import { StageContinue } from "@/components/courses/networking/shared/StageContinue";
import "./visualize93.css";

/* ==========================================================================
   Networking 9.3: "Alert or block? Watch the same five requests"
   IDS vs IPS, In-line vs Mirror Port, False Positives & Rule Tuning
   ========================================================================== */

const P: Record<string, [number, number]> = {
  c: [110, 90],
  a: [110, 300],
  n: [480, 190],
  i: [480, 340],
  s: [810, 190],
};

const H = 1100;
const G = 1500;
const CP = 700;

const IC_NODES: Record<string, React.ReactNode> = {
  c: (
    <>
      <rect className="ic" x="-11" y="-9" width="22" height="14" rx="2" fill="none" strokeWidth={2} />
      <path className="ic" d="M-15 8h30" fill="none" strokeWidth={2} />
    </>
  ),
  s: (
    <>
      <rect className="ic" x="-10" y="-11" width="20" height="9" rx="2" fill="none" strokeWidth={2} />
      <rect className="ic" x="-10" y="2" width="20" height="9" rx="2" fill="none" strokeWidth={2} />
      <path className="ic" d="M-5-6.5h.1M-5 6.5h.1" fill="none" strokeWidth={2} />
    </>
  ),
  w: (
    <>
      <rect className="ic" x="-12" y="-6" width="24" height="12" rx="2" fill="none" strokeWidth={2} />
      <path className="ic" d="M-7 0h.1M0 0h.1M7 0h.1" fill="none" strokeWidth={2} />
    </>
  ),
  h: (
    <path className="ic" d="M0-12L11-8V2C11 9 6 12 0 15C-6 12-11 9-11 2V-8z" fill="none" strokeWidth={2} />
  ),
};

const Q = [
  { n: "GET /products", src: "c", atk: 0, from: "Customer", pay: "GET /products?id=42" },
  { n: "GET /search", src: "a", atk: 1, from: "Attacker", pay: "GET /search?q=%27%20OR%201%3D1-- · decoded: ' OR 1=1--" },
  { n: "POST /blog", src: "c", atk: 0, from: "Staff member", pay: "POST /blog · text “use UNION SELECT to combine queries”" },
  { n: "POST /upload", src: "a", atk: 1, from: "Attacker", pay: "POST /upload · exploit for a brand-new flaw" },
  { n: "GET /products", src: "c", atk: 0, from: "Customer", pay: "GET /products?id=7" },
];

const TIPS = [
  "Run the traffic with an IDS. Watch what happens to the attacks after the alert.",
  "Switch to an IPS and run it again. Which requests never reach the server?",
  "With the IPS and the broad rule, find the real user it blocks.",
  "Change the rule scope to Tuned and run it again. Is the real user safe now?",
];

export function VisualizeScreen93({ topicId = "9-3", tracker, continueHref }: TopicScreenProps) {
  const clock = usePlaybackClock();
  const [sensor, setSensor] = useState<"ids" | "ips">("ids");
  const [scope, setScope] = useState<"broad" | "tuned">("broad");

  const [done, setDone] = useState<boolean[]>([false, false, false, false]);
  const [isRunning, setIsRunning] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [simTime, setSimTime] = useState(0);

  // Inspector & Scoreboard states
  const [activeInspector, setActiveInspector] = useState<any>({
    title: "READY",
    fields: [
      { label: "TRAFFIC", value: "Press Start to run simulation", w2: true },
      { label: "IDS", value: "Watches a copy", w2: false },
      { label: "IPS", value: "Sits inline", w2: false },
    ],
  });

  const [scores, setScores] = useState({
    reached: 0,
    blocked: 0,
    realBlocked: 0,
    alerts: 0,
  });

  const [slotStatus, setSlotStatus] = useState<Array<{ cls: string; sub: string }>>([
    { cls: "", sub: "" },
    { cls: "", sub: "" },
    { cls: "", sub: "" },
    { cls: "", sub: "" },
    { cls: "", sub: "" },
  ]);

  const animFrameRef = useRef<number | null>(null);
  const lastWallTimeRef = useRef<number>(0);
  const simTimeRef = useRef<number>(0);
  const isPausedRef = useRef<boolean>(false);
  const isRunningRef = useRef<boolean>(false);

  isPausedRef.current = isPaused;
  isRunningRef.current = isRunning;
  simTimeRef.current = simTime;

  function hit(i: number) {
    return i === 1 ? "1000001" : i === 2 && scope === "broad" ? "1000002" : "";
  }

  // Precompute simulation plan
  const simPlan = useMemo(() => {
    const ips = sensor === "ips";
    const moves: any[] = [];
    const evs: any[] = [];

    const F = (p: string, f: string, h: string, d: string, w: string, bad: boolean) => ({
      p,
      f,
      h,
      d,
      w,
      bad,
    });

    for (let i = 0; i < 5; i++) {
      const q = Q[i];
      const t = i * G;
      const ta = t + H;
      const lab = `${i + 1} · ${q.n}`;
      const hMatch = hit(i);
      const cls = q.atk ? "atk" : "";
      const vd = hMatch ? `Rule ${hMatch}` : q.atk ? "No signature" : "No match";
      const pass = !hMatch || !ips;

      const fr = (d: string, bad: boolean, tag?: string) =>
        F(lab + (tag || ""), q.pay, vd, d, q.from, bad);

      if (!ips) {
        // Leg 1: client -> switch
        moves.push({
          x0: P[q.src][0],
          y0: P[q.src][1],
          x1: P.n[0],
          y1: P.n[1],
          t0: t,
          t1: ta,
          lab,
          cls,
          fr: fr("Heading to the switch, which forwards it and also copies it", false),
          k: q.src + "n",
        });

        // Leg 2: switch -> server
        moves.push({
          x0: P.n[0],
          y0: P.n[1],
          x1: P.s[0],
          y1: P.s[1],
          t0: ta,
          t1: ta + H,
          lab,
          cls,
          fr: fr(q.atk ? "Forwarded to the server. Nothing stops it" : "Forwarded to the server", !!q.atk),
          k: "ns",
        });

        // Mirror copy: switch -> IDS
        moves.push({
          x0: P.n[0],
          y0: P.n[1],
          x1: P.i[0],
          y1: P.i[1],
          t0: ta,
          t1: ta + CP,
          lab: "copy",
          cls: "ack",
          fr: fr(
            hMatch ? "The IDS matches a rule on the copy and raises an alert" : "The IDS inspects the copy and finds nothing",
            false,
            " (copy)"
          ),
          k: "ni",
        });

        if (hMatch) {
          evs.push({
            t: ta + CP,
            fn: "alert",
          });
        }
      } else if (hMatch) {
        // Inline IPS: Drops
        moves.push({
          x0: P[q.src][0],
          y0: P[q.src][1],
          x1: P.n[0],
          y1: P.n[1],
          t0: t,
          t1: ta,
          lab,
          cls,
          lost: true,
          fr: fr(
            q.atk ? "Matches the rule, so the IPS drops it before the server" : "Matches the broad rule, so the IPS drops a real user’s request",
            !q.atk
          ),
          k: q.src + "n",
        });
      } else {
        // Inline IPS: Passes
        moves.push({
          x0: P[q.src][0],
          y0: P[q.src][1],
          x1: P.n[0],
          y1: P.n[1],
          t0: t,
          t1: ta,
          lab,
          cls,
          fr: fr("Heading to the IPS, which inspects it", false),
          k: q.src + "n",
        });
        moves.push({
          x0: P.n[0],
          y0: P.n[1],
          x1: P.s[0],
          y1: P.s[1],
          t0: ta,
          t1: ta + H,
          lab,
          cls,
          fr: fr(q.atk ? "No rule matches, so the IPS lets it through" : "Passed to the server", !!q.atk),
          k: "ns",
        });
      }

      // Slot and Score Events
      evs.push({
        t: ta,
        fn: () => {
          if (!pass) {
            setScores((s) => ({
              ...s,
              alerts: s.alerts + 1,
              blocked: q.atk ? s.blocked + 1 : s.blocked,
              realBlocked: !q.atk ? s.realBlocked + 1 : s.realBlocked,
            }));
            setSlotStatus((prev) => {
              const next = [...prev];
              next[i] = { cls: "ms", sub: q.atk ? "blocked" : "real user" };
              return next;
            });
          }
        },
      });

      if (pass) {
        evs.push({
          t: ta + H,
          fn: () => {
            if (q.atk) {
              setScores((s) => ({ ...s, reached: s.reached + 1 }));
              setSlotStatus((prev) => {
                const next = [...prev];
                next[i] = { cls: "ho", sub: "attack in" };
                return next;
              });
            } else {
              setSlotStatus((prev) => {
                const next = [...prev];
                next[i] = { cls: "dl", sub: "delivered" };
                return next;
              });
            }
          },
        });
      }
    }

    const tEnd = 4 * G + 2 * H + 500;
    evs.sort((a, b) => a.t - b.t);

    return { moves, evs, tEnd };
  }, [sensor, scope]);

  // Reset simulation
  const resetSim = useCallback(() => {
    if (animFrameRef.current) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }
    setIsRunning(false);
    setIsPaused(false);
    setSimTime(0);
    setScores({ reached: 0, blocked: 0, realBlocked: 0, alerts: 0 });
    setSlotStatus([
      { cls: "", sub: "" },
      { cls: "", sub: "" },
      { cls: "", sub: "" },
      { cls: "", sub: "" },
      { cls: "", sub: "" },
    ]);
    setActiveInspector({
      title: "READY",
      fields: [
        { label: "TRAFFIC", value: "Press Start to run simulation", w2: true },
        { label: "IDS", value: "Watches a copy", w2: false },
        { label: "IPS", value: "Sits inline", w2: false },
      ],
    });
  }, []);

  // Play / Pause
  const togglePlayPause = useCallback(() => {
    if (!isRunningRef.current) {
      startSim();
      return;
    }
    setIsPaused((p) => {
      const next = !p;
      if (!next) {
        lastWallTimeRef.current = clock.now();
      }
      return next;
    });
  }, []);

  // Start simulation
  const startSim = useCallback(() => {
    if (animFrameRef.current) {
      cancelAnimationFrame(animFrameRef.current);
    }
    setIsRunning(true);
    setIsPaused(false);
    setSimTime(0);
    setScores({ reached: 0, blocked: 0, realBlocked: 0, alerts: 0 });
    setSlotStatus([
      { cls: "", sub: "" },
      { cls: "", sub: "" },
      { cls: "", sub: "" },
      { cls: "", sub: "" },
      { cls: "", sub: "" },
    ]);
    lastWallTimeRef.current = clock.now();

    const executedEvs = new Set<number>();

    const loop = (wallNow: number) => {
      const delta = wallNow - lastWallTimeRef.current;
      lastWallTimeRef.current = wallNow;

      if (!isPausedRef.current) {
        simTimeRef.current += delta;
        setSimTime(simTimeRef.current);

        // Execute scheduled events
        simPlan.evs.forEach((ev, idx) => {
          if (!executedEvs.has(idx) && simTimeRef.current >= ev.t) {
            executedEvs.add(idx);
            if (typeof ev.fn === "function") {
              ev.fn();
            } else if (ev.fn === "alert") {
              setScores((s) => ({ ...s, alerts: s.alerts + 1 }));
            }
          }
        });
      }

      if (simTimeRef.current < simPlan.tEnd + 1200) {
        animFrameRef.current = clock.frame(loop);
      } else {
        // Complete run & credit tasks
        setIsRunning(false);
        setIsPaused(false);
        setDone((prev) => {
          const next = [...prev];
          if (sensor === "ids") next[0] = true;
          if (sensor === "ips") {
            next[1] = true;
            if (scope === "broad") next[2] = true;
            if (scope === "tuned") next[3] = true;
          }
          return next;
        });
      }
    };

    animFrameRef.current = clock.frame(loop);
  }, [simPlan, sensor, scope]);

  // Update active inspector frame
  useEffect(() => {
    if (!isRunning) return;

    let activeMove: any = null;
    simPlan.moves.forEach((m) => {
      if (simTime >= m.t0 && simTime < m.t1) {
        activeMove = m;
      }
    });

    if (activeMove && activeMove.fr) {
      const f = activeMove.fr;
      setActiveInspector({
        title: `REQUEST ${f.p.split(" · ")[0]}${/\(copy\)$/.test(f.p) ? " · COPY" : ""}`,
        fields: [
          { label: "PACKET", value: f.p, w2: true },
          { label: "FROM", value: f.w, w2: false },
          { label: "RULE MATCH", value: f.h, w2: false },
          { label: "PAYLOAD", value: f.f, w2: true },
          { label: "WHAT HAPPENS", value: f.d, w2: true, bad: f.bad },
        ],
      });
    }
  }, [simTime, isRunning, simPlan]);

  // Parent page event emission
  useEffect(() => {
    const allDone = done.every(Boolean);
    const m = {
      source: "cyberthulir-viz",
      topic: "9.3",
      type: allDone ? "complete" : "progress",
      tasks: done.slice(),
      xp: allDone ? 40 : done.filter(Boolean).length * 10,
    };
    try {
      if (typeof window !== "undefined" && window.parent !== window) {
        const o =
          (location.ancestorOrigins && location.ancestorOrigins[0]) ||
          (document.referrer ? new URL(document.referrer).origin : null);
        if (o) window.parent.postMessage(m, o);
      }
    } catch { }
    if (typeof document !== "undefined") {
      document.dispatchEvent(new CustomEvent("viz:progress", { detail: m }));
    }
  }, [done]);

  // Compute moving packets
  const activePackets = useMemo(() => {
    if (!isRunning) return [];
    const pkts: Array<{
      key: string;
      x: number;
      y: number;
      lab: string;
      cls: string;
      lost?: boolean;
    }> = [];

    simPlan.moves.forEach((m, idx) => {
      const f = (simTime - m.t0) / (m.t1 - m.t0);
      if (f >= 0 && f <= 1) {
        const x = m.x0 + (m.x1 - m.x0) * f;
        const y = m.y0 + (m.y1 - m.y0) * f;
        pkts.push({
          key: `mv-${idx}`,
          x,
          y,
          lab: m.lab,
          cls: m.cls,
          lost: m.lost && f >= 0.98,
        });
      }
    });

    return pkts;
  }, [isRunning, simTime, simPlan]);

  // Active highlighted links
  const activeLinks = useMemo(() => {
    if (!isRunning) return {};
    const map: Record<string, boolean> = {};

    simPlan.moves.forEach((m) => {
      const f = (simTime - m.t0) / (m.t1 - m.t0);
      if (f >= 0 && f <= 1) {
        map[m.k] = true;
      }
    });

    return map;
  }, [isRunning, simTime, simPlan]);

  const allCompleted = done.every(Boolean);
  const firstUnfinished = done.indexOf(false);
  const tipText = allCompleted
    ? "All four tasks done. Continue to the next stage."
    : TIPS[firstUnfinished >= 0 ? firstUnfinished : 0];

  const ips = sensor === "ips";
  const act = ips ? "drop" : "alert";
  const r1Text = `${act} http any any -> $HOME_NET any (msg:"SQL injection OR 1=1 in URL"; http.uri; content:"OR 1=1"; nocase; sid:1000001; rev:1;)`;
  const r2Text = `${act} http any any -> $HOME_NET any (msg:"SQL keyword UNION SELECT"; ${scope === "tuned" ? "http.uri; " : ""
    }content:"UNION SELECT"; nocase; sid:1000002; rev:${scope === "tuned" ? "2" : "1"
    };)${scope === "tuned" ? "  ← URL only" : "  ← whole request"}`;

  return (
    <div className="vz93">
      {/* Universal StepTracker Header */}
      <StepTracker
        current="visualize"
        topicSlug={topicId}
        label={tracker?.label || "NETWORKING · MODULE 09 · TOPIC 9.3"}
        exitHref={tracker?.exitHref || "/learn/modules/networking#module-9"}
        xp={tracker?.xp || 40}
      />

      <main className="vz93-main">
        {/* Left Column: Visualizer Stage */}
        <section className="vz93-stage">
          <div className="vz93-top">
            <div className="vz93-kicker">
              <i /> VISUALIZATION · TOPIC 9.3
            </div>
            <h1>Alert or block? Watch the same five requests</h1>
            <p>
              Place a sensor beside the traffic (IDS) or in front of it (IPS), choose how broad its rule is,
              and see which requests reach the web server.
            </p>
          </div>

          <div className="vz93-sim">
            {/* Canvas Top Bar */}
            <div className="vz93-topbar">
              <span className="network-ready">
                <i /> {isPaused ? "PAUSED" : isRunning ? "Ready" : "READY"}
              </span>

              <div className="vz93-tools">
                <button type="button" className="network-viz-secondary" onClick={startSim}>Replay</button>
                <button type="button" className="network-viz-primary" onClick={startSim}>Send</button>
              </div>

              <div className="vz93-pill">
                {sensor.toUpperCase()} · {scope === "broad" ? "BROAD RULE" : "TUNED RULE"}
              </div>
            </div>

            {/* Scenario Controlbar */}
            <div className="vz93-controlbar">
              {/* Sensor Selection */}
              <div className="vz93-controlgroup">
                <span className="vz93-lb">SENSOR</span>
                <div className="vz93-chips">
                  {[
                    { k: "ids", l: "IDS · watches a copy", c: "#36b8f7" },
                    { k: "ips", l: "IPS · inline, can block", c: "#13c99a" },
                  ].map((s) => (
                    <button
                      key={s.k}
                      type="button"
                      className={`vz93-chip ${sensor === s.k ? "on" : ""}`}
                      style={{ "--c": s.c } as React.CSSProperties}
                      onClick={() => {
                        setSensor(s.k as any);
                        resetSim();
                      }}
                    >
                      <i />
                      {s.l}
                    </button>
                  ))}
                </div>
              </div>

              {/* Rule Scope */}
              <div className="vz93-controlgroup">
                <span className="vz93-lb">RULE SCOPE</span>
                <div className="vz93-chips">
                  {[
                    { k: "broad", l: "Broad · whole request", c: "#f0b84a" },
                    { k: "tuned", l: "Tuned · URL only", c: "#1764ed" },
                  ].map((r) => (
                    <button
                      key={r.k}
                      type="button"
                      className={`vz93-chip ${scope === r.k ? "on" : ""}`}
                      style={{ "--c": r.c } as React.CSSProperties}
                      onClick={() => {
                        setScope(r.k as any);
                        resetSim();
                      }}
                    >
                      <i />
                      {r.l}
                    </button>
                  ))}
                </div>
              </div>
              <SpeedControl clock={clock} />
            </div>

            {/* SVG Network Map */}
            <div className="vz93-netwrap" tabIndex={0} role="region" aria-label="IDS and IPS Sensor Network Diagram">
              <svg viewBox="0 0 960 440" role="img">
                {/* Topology Links */}
                <g id="links">
                  {[
                    ["c", "n"],
                    ["a", "n"],
                    ["n", "s"],
                    ...(ips ? [] : [["n", "i"]]),
                  ].map(([a, b]) => {
                    const k = a + b;
                    const isOn = activeLinks[k];
                    return (
                      <line
                        key={k}
                        className={`lk ${isOn ? "on" : ""}`}
                        x1={P[a][0]}
                        y1={P[a][1]}
                        x2={P[b][0]}
                        y2={P[b][1]}
                      />
                    );
                  })}
                </g>

                {/* Nodes */}
                <g id="nodes">
                  {/* Customers & Staff */}
                  <g className="nd s" transform={`translate(${P.c[0]} ${P.c[1]}) scale(1.2)`}>
                    <circle className="body" r={22} fill="#fff" />
                    <g transform="scale(0.85)">{IC_NODES.c}</g>
                    <text className="nname" y={40}>Customers & staff</text>
                    <text className="naddr" y={54}>198.51.100.20</text>
                  </g>

                  {/* Attacker */}
                  <g className="nd x" transform={`translate(${P.a[0]} ${P.a[1]}) scale(1.2)`}>
                    <circle className="body" r={22} fill="#fff" />
                    <g transform="scale(0.85)">{IC_NODES.c}</g>
                    <text className="nname" y={40}>Attacker</text>
                    <text className="naddr" y={54}>203.0.113.66</text>
                  </g>

                  {/* Switch or IPS */}
                  {ips ? (
                    <g className="nd o" transform={`translate(${P.n[0]} ${P.n[1]}) scale(1.2)`}>
                      <circle className="body" r={22} fill="#fff" />
                      <g transform="scale(0.85)">{IC_NODES.h}</g>
                      <text className="nname" y={40}>IPS</text>
                      <text className="naddr" y={54}>inline</text>
                    </g>
                  ) : (
                    <>
                      <g className="nd s" transform={`translate(${P.n[0]} ${P.n[1]}) scale(1.2)`}>
                        <circle className="body" r={22} fill="#fff" />
                        <g transform="scale(0.85)">{IC_NODES.w}</g>
                        <text className="nname" y={40}>Switch</text>
                        <text className="naddr" y={54}>mirror port ↓</text>
                      </g>
                      <g className="nd o" transform={`translate(${P.i[0]} ${P.i[1]}) scale(1.2)`}>
                        <circle className="body" r={22} fill="#fff" />
                        <g transform="scale(0.85)">{IC_NODES.h}</g>
                        <text className="nname" y={40}>IDS</text>
                        <text className="naddr" y={54}>watches a copy</text>
                        {scores.alerts > 0 && (
                          <text className="nst" y={68} fill="#e5484f">
                            ⚠ ALERT #{scores.alerts}
                          </text>
                        )}
                      </g>
                    </>
                  )}

                  {/* Web Server */}
                  <g className="nd o" transform={`translate(${P.s[0]} ${P.s[1]}) scale(1.2)`}>
                    <circle className="body" r={22} fill="#fff" />
                    <g transform="scale(0.85)">{IC_NODES.s}</g>
                    <text className="nname" y={40}>Web server</text>
                    <text className="naddr" y={54}>172.16.10.10</text>
                  </g>
                </g>

                {/* 5 Slots Tray: Web Server Received */}
                <g id="slots">
                  {(() => {
                    const n = 5;
                    const w = 60;
                    const gap = 8;
                    const tw = n * (w + gap) - gap;
                    const x0 = Math.min(P.s[0] - tw / 2, 952 - tw);
                    const y = 322;
                    return (
                      <>
                        <text className="stt" x={x0 + tw / 2} y={y - 12}>
                          WEB SERVER RECEIVED
                        </text>
                        {Array.from({ length: 5 }).map((_, idx) => {
                          const x = x0 + idx * (w + gap);
                          const st = slotStatus[idx];
                          return (
                            <g key={idx} className={`sl ${st.cls}`}>
                              <rect x={x} y={y} width={w} height={36} rx={8} />
                              <text x={x + w / 2} y={y + 19}>
                                {idx + 1}
                              </text>
                              <text className="sb" x={x + w / 2} y={y + 52}>
                                {st.sub}
                              </text>
                            </g>
                          );
                        })}
                      </>
                    );
                  })()}
                </g>

                {/* Traveling Packets and Dropped Marks */}
                <g id="pks">
                  {activePackets.map((pk) => {
                    const w = Math.max(34, pk.lab.length * 7.2 + 16);
                    return (
                      <g
                        key={pk.key}
                        className={`pk ${pk.cls}`}
                        transform={`translate(${pk.x.toFixed(1)} ${pk.y.toFixed(1)})`}
                      >
                        <rect x={-w / 2} y={-11} width={w} height={22} rx={6} />
                        <text y={1}>{pk.lab}</text>
                      </g>
                    );
                  })}
                  {ips &&
                    simPlan.moves
                      .filter((m) => m.lost)
                      .map((m, idx) => {
                        const show = simTime >= m.t1;
                        if (!show) return null;
                        return (
                          <text key={`x-${idx}`} className="xm" x={m.x1} y={m.y1}>
                            ✕
                          </text>
                        );
                      })}
                </g>
              </svg>
            </div>

            {/* Legend */}
            <div className="vz93-legend" aria-hidden="true">
              <span>
                <i style={{ background: "#fff1bd", borderColor: "#f3b72e" }} />
                Request
              </span>
              <span>
                <i style={{ background: "#fff0f0", borderColor: "#ed626b" }} />
                Attack request
              </span>
              <span>
                <i
                  style={{
                    background: "#eef6ff",
                    borderColor: "#8cbaff",
                    borderStyle: "dashed",
                  }}
                />
                Mirror copy for the IDS
              </span>
              <span>✕ Dropped by the IPS</span>
            </div>

            {/* Task Step Cards */}
            <div className="vz93-stepsrow">
              <div className={`vz93-st ${done[0] ? "d" : ""}`}>
                <span className="vz93-step-ic">
                  <Icon name={done[0] ? "ic-check" : "ic-radar"} size={14} />
                </span>
                <div>
                  <b>1. Watch with an IDS</b>
                  <span>It alerts on a copy. Do the attacks still arrive?</span>
                </div>
              </div>

              <div className={`vz93-st ${done[1] ? "d" : ""}`}>
                <span className="vz93-step-ic">
                  <Icon name={done[1] ? "ic-check" : "ic-radar"} size={14} />
                </span>
                <div>
                  <b>2. Block with an IPS</b>
                  <span>Inline, it can drop attacks before the server.</span>
                </div>
              </div>

              <div className={`vz93-st ${done[2] ? "d" : ""}`}>
                <span className="vz93-step-ic">
                  <Icon name={done[2] ? "ic-check" : "ic-radar"} size={14} />
                </span>
                <div>
                  <b>3. Find the false positive</b>
                  <span>IPS with the broad rule: who else is blocked?</span>
                </div>
              </div>

              <div className={`vz93-st ${done[3] ? "d" : ""}`}>
                <span className="vz93-step-ic">
                  <Icon name={done[3] ? "ic-check" : "ic-radar"} size={14} />
                </span>
                <div>
                  <b>4. Tune the rule</b>
                  <span>Scope it to the URL and run it again.</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Right Column: Sidebar */}
        <aside className="vz93-side">
          {/* Packet Inspector Card */}
          <section className="vz93-sidecard">
            <div className="vz93-sidehead">
              <b>PACKET INSPECTOR</b>
              <span className="vz93-hop">{activeInspector.title}</span>
            </div>
            <div className="vz93-hdr">
              {activeInspector.fields.map((f: any, idx: number) => (
                <div
                  key={idx}
                  className={`vz93-hc ${f.w2 ? "w2" : ""} ${f.bad ? "bad" : ""}`}
                >
                  <span>{f.label}</span>
                  <b>{f.value}</b>
                </div>
              ))}
            </div>
          </section>

          {/* Scoreboard Card */}
          <section className="vz93-sidecard">
            <div className="vz93-sidehead">
              <b>SCOREBOARD</b>
            </div>
            <div className="vz93-hdr">
              <div className="vz93-hc">
                <span>ATTACKS REACHED SERVER</span>
                <b style={{ color: scores.reached > 0 ? "#c83d48" : "inherit" }}>
                  {scores.reached}
                </b>
              </div>
              <div className="vz93-hc">
                <span>ATTACKS BLOCKED</span>
                <b style={{ color: scores.blocked > 0 ? "#077f5d" : "inherit" }}>
                  {scores.blocked}
                </b>
              </div>
              <div className="vz93-hc">
                <span>REAL USERS BLOCKED</span>
                <b style={{ color: scores.realBlocked > 0 ? "#c83d48" : "inherit" }}>
                  {scores.realBlocked}
                </b>
              </div>
              <div className="vz93-hc">
                <span>ALERTS RAISED</span>
                <b style={{ color: scores.alerts > 0 ? "#e69609" : "inherit" }}>
                  {scores.alerts}
                </b>
              </div>
            </div>
          </section>

          {/* Active Rules Card */}
          <section className="vz93-sidecard">
            <div className="vz93-sidehead">
              <b>ACTIVE RULES</b>
            </div>
            <div className="vz93-hdr">
              <div className="vz93-hc w2 rule">
                <span>RULE 1</span>
                <b>{r1Text}</b>
              </div>
              <div className="vz93-hc w2 rule">
                <span>RULE 2</span>
                <b>{r2Text}</b>
              </div>
            </div>
          </section>

          {/* Tips Card */}
          <section className="vz93-sidecard vz93-tipc">
            <div className="vz93-sidehead">
              <b>TIP</b>
            </div>
            <p>{tipText}</p>
          </section>
          <SimulationLog event={activeInspector.title} />
        </aside>
      </main>

      {/* Universal Footer with Continue Button */}
      <footer className="vz93-foot">
        <Link
          href={stageHref({ id: topicId }, "concept")}
          className="vz93-back"
        >
          <Icon name="ic-arrow-l" size={14} style={{ stroke: "currentColor" }} />
          Back to Concept
        </Link>
        <div className="vz93-foot-actions">
          <StageContinue
            topicId={topicId}
            stage="visualize"
            href={continueHref || stageHref({ id: topicId }, "game")}
            style={{
              background: allCompleted
                ? "linear-gradient(120deg,#1d4ed8,#38bdf8)"
                : "#b9cae8",
              color: "#fff",
              cursor: allCompleted ? "pointer" : "not-allowed",
            }}
            disabled={!allCompleted}
          >
            Continue to Game
            <Icon name="ic-arrow" size={15} style={{ stroke: "#fff" }} />
          </StageContinue>
        </div>
      </footer>
    </div>
  );
}

export default VisualizeScreen93;
