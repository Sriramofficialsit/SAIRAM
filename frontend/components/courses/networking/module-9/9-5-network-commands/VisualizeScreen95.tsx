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
import "./visualize95.css";

/* ==========================================================================
   Networking 9.5: "Where does the probe stop?"
   Systematic Network Troubleshooting: Link -> IP -> Gateway -> DNS -> Remote -> Port -> App
   ========================================================================== */

const P: Record<string, [number, number]> = {
  L: [100, 200],
  G: [300, 200],
  I: [480, 200],
  T: [680, 200],
  S: [870, 200],
  D: [300, 350],
  q: [100, 125],
};

const FP = ["LG", "GI", "IT", "TS"];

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
  g: (
    <>
      <circle className="ic" r="11" fill="none" strokeWidth={2} />
      <path className="ic" d="M-11 0h22M0-11c-5 5-5 17 0 22M0-11c5 5 5 17 0 22" fill="none" strokeWidth={2} />
    </>
  ),
};

const STEPS = ["Link", "IP config", "Gateway", "DNS", "Remote", "Port", "App"];
const QS = [
  "Is the interface up and connected?",
  "Do I have a real address, mask and default route?",
  "Can I reach my own router?",
  "Do names turn into addresses?",
  "Can I reach beyond my network, and where does the path stop?",
  "Is anything listening on the port I need?",
  "Does the service answer correctly?",
];
const OKT = [
  "wlan0: state UP",
  "192.168.1.10/24 · default via 192.168.1.1",
  "1.2 ms to the gateway",
  "shop.example → 203.0.113.5",
  "15 ms to 8.8.8.8 · path answers",
  "port succeeded",
  "HTTP/2 200",
];

function X(r: string, t: string, m: string, lim?: number) {
  return { r, t, m, lim };
}

const SC = [
  {
    l: "1. Nothing works",
    sym: "“Nothing works: no websites, no email, nothing.”",
    o: {
      1: X("fail", "169.254.37.112/16 · no default route", "loc"),
      2: X("fail", "Network is unreachable", "loc"),
      3: X("fail", "network unreachable", "loc"),
      4: X("fail", "network unreachable", "loc"),
      5: X("fail", "name resolution failed", "loc"),
      6: X("fail", "Could not resolve host", "loc"),
    } as Record<number, any>,
  },
  {
    l: "2. Names don’t work",
    sym: "“Websites say ‘server not found’, but a colleague says the internet is fine.”",
    o: {
      3: X("fail", "192.168.1.53 timed out", "toD"),
      5: X("fail", "name resolution failed", "loc"),
      6: X("fail", "Could not resolve host", "loc"),
    } as Record<number, any>,
  },
  {
    l: "3. One site times out",
    sym: "“shop.example never loads. Every other site is fine.”",
    o: {
      4: X("fail", "traceroute: stars after hop 4", "to", 0.875),
      5: X("fail", "timed out", "to", 0.875),
      6: X("fail", "curl: (28) timed out", "to", 0.875),
    } as Record<number, any>,
  },
  {
    l: "4. Connection refused",
    sym: "“The new app on shop.example port 8443 says it can’t connect.”",
    o: {
      5: X("fail", "Connection refused", "rst"),
      6: X("fail", "curl: (7) Failed to connect: Connection refused", "rst"),
    } as Record<number, any>,
  },
  {
    l: "5. Slow site",
    sym: "“shop.example loads, but painfully slowly.”",
    o: {
      4: X("warn", "291 ms · delay starts at hop 3 and stays", "slow"),
      5: X("ok", "succeeded (slow)", "slow"),
      6: X("ok", "HTTP/2 200 (slow)", "slow"),
    } as Record<number, any>,
  },
];

const TIPS = [
  "Run “Nothing works”. Which check is the first to fail?",
  "Run “Names don’t work”. Compare step 3 (gateway) with step 4 (DNS).",
  "Run “One site times out”, then “Connection refused”. Which one gets any answer back?",
  "Switch Checks to “Run all seven” and run a broken network. Do the later failures add anything new?",
];

export function VisualizeScreen95({ topicId = "9-5", tracker, continueHref }: TopicScreenProps) {
  const clock = usePlaybackClock();
  const [scn, setScn] = useState<number>(0);
  const [mode, setMode] = useState<"first" | "all">("first");

  const [done, setDone] = useState<boolean[]>([false, false, false, false]);
  const [runs, setRuns] = useState<{ a?: boolean; b?: boolean }>({});
  const [isRunning, setIsRunning] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [simTime, setSimTime] = useState(0);

  // Inspector & Scoreboard states
  const [activeInspector, setActiveInspector] = useState<any>({
    title: "READY",
    fields: [
      { label: "METHOD", value: "Seven checks, bottom layer first", w2: true },
      { label: "PROBLEM", value: SC[0].l, w2: true },
    ],
  });

  const [scores, setScores] = useState({
    checks: "0 of 7",
    firstFail: "–",
    lastResult: "–",
    latency: "–",
  });

  const [slotStatus, setSlotStatus] = useState<Array<{ cls: string; sub: string }>>([
    { cls: "", sub: "" },
    { cls: "", sub: "" },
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

  // Build simulation plan
  const simPlan = useMemo(() => {
    const c = SC[scn];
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

    const cmds = [
      "ip link show wlan0",
      "ip addr · ip route",
      "ping -c 3 192.168.1.1",
      "dig +short shop.example",
      "ping -c 3 8.8.8.8 · traceroute -n 203.0.113.5",
      "nc -zv -w 5 shop.example " + (scn === 3 ? 8443 : 443),
      "curl -I -m 10 https://shop.example" + (scn === 3 ? ":8443" : ""),
    ];

    const lbl = [
      "ip link",
      "ip addr",
      "ping .1",
      "dig",
      "traceroute",
      "nc :" + (scn === 3 ? 8443 : 443),
      "curl -I",
    ];

    let ts = 1200;
    let firstFailRecorded = false;

    const sched = (i: number, t: number) => {
      const sp = c.o[i] || X("ok", OKT[i], "ok");
      const slow = sp.m === "slow";
      const fw = slow ? 3600 : 2200;
      const rp = slow ? 2800 : 1500;
      const cmd = cmds[i];
      let end = t;

      const fr = (p: string, d: string, w?: string, bad?: boolean) =>
        F(p, cmd, `Step ${i + 1} · ${STEPS[i]}`, d, w || "Laptop", !!bad);

      evs.push({
        t,
        fn: () => {
          setSlotStatus((prev) => {
            const next = [...prev];
            next[i] = { cls: "dl", sub: "checking…" };
            return next;
          });
          setScores((s) => ({ ...s, checks: `${i + 1} of 7` }));
        },
      });

      if (sp.m === "loc") {
        moves.push({
          x0: P.q[0],
          y0: P.q[1],
          x1: P.q[0],
          y1: P.q[1],
          t0: t,
          t1: t + 1000,
          lab: lbl[i],
          cls: "",
          lost: true,
          fr: fr(
            lbl[i],
            scn === 1
              ? "Fails on the laptop itself: it can’t turn shop.example into an address, so nothing is sent"
              : "Fails on the laptop itself: with no usable address or route, nothing is sent",
            undefined,
            true
          ),
          k: ["Lq"],
        });
        end = t + 1000;
      } else if (i === 0) {
        moves.push({
          x0: P.q[0],
          y0: P.q[1],
          x1: P.q[0],
          y1: P.q[1],
          t0: t,
          t1: t + 1100,
          lab: lbl[i],
          cls: "",
          fr: fr(lbl[i], "The laptop checks its own interface: is it up and connected? Nothing is sent on the network"),
          k: ["Lq"],
        });
        end = t + 1100;
      } else if (i === 1) {
        moves.push({
          x0: P.q[0],
          y0: P.q[1],
          x1: P.q[0],
          y1: P.q[1],
          t0: t,
          t1: t + 1100,
          lab: lbl[i],
          cls: "",
          fr: fr(lbl[i], "The laptop reads its own address, mask and default route"),
          k: ["Lq"],
        });
        end = t + 1100;
      } else if (i === 2) {
        moves.push({
          x0: P.L[0],
          y0: P.L[1],
          x1: P.G[0],
          y1: P.G[1],
          t0: t,
          t1: t + 900,
          lab: lbl[i],
          cls: "",
          fr: fr(lbl[i], "ICMP echo request to the gateway"),
          k: ["LG"],
        });
        moves.push({
          x0: P.G[0],
          y0: P.G[1],
          x1: P.L[0],
          y1: P.L[1],
          t0: t + 900,
          t1: t + 1800,
          lab: "reply",
          cls: "ack",
          fr: fr("echo reply", "1.2 ms: the gateway answers", "Gateway"),
          k: ["LG"],
        });
        end = t + 1800;
      } else if (i === 3) {
        if (sp.m === "toD") {
          moves.push({
            x0: P.L[0],
            y0: P.L[1],
            x1: P.D[0],
            y1: P.D[1],
            t0: t,
            t1: t + 1100,
            lab: "dig",
            cls: "",
            lost: true,
            fr: fr("dig", "Sent straight to 192.168.1.53, which is on the same subnet. No answer: the query times out", undefined, true),
            k: ["LD"],
          });
          end = t + 1100;
        } else {
          moves.push({
            x0: P.L[0],
            y0: P.L[1],
            x1: P.D[0],
            y1: P.D[1],
            t0: t,
            t1: t + 1100,
            lab: "dig",
            cls: "",
            fr: fr("dig", "Sent straight to the DNS server: it is on the same subnet, so the gateway is not involved"),
            k: ["LD"],
          });
          moves.push({
            x0: P.D[0],
            y0: P.D[1],
            x1: P.L[0],
            y1: P.L[1],
            t0: t + 1100,
            t1: t + 2200,
            lab: "203.0.113.5",
            cls: "ack",
            fr: fr("answer", "shop.example is 203.0.113.5: the laptop now has an address to use", "DNS server"),
            k: ["LD"],
          });
          end = t + 2200;
        }
      } else {
        const to = sp.m === "to";
        const rst = sp.m === "rst";

        moves.push({
          x0: P.L[0],
          y0: P.L[1],
          x1: P.S[0],
          y1: P.S[1],
          t0: t,
          t1: t + fw,
          lab: lbl[i],
          cls: "",
          lost: to,
          fr: fr(
            lbl[i],
            to
              ? "Heads for the server but nothing ever answers: a firewall drops it, or the host is down"
              : slow
                ? "Crosses the path slowly: a link on the way adds about 280 ms"
                : "Travels the whole path to the server",
            undefined,
            to
          ),
          k: FP,
        });

        if (to) {
          end = t + fw * (sp.lim || 1) + 300;
        } else if (rst) {
          moves.push({
            x0: P.S[0],
            y0: P.S[1],
            x1: P.L[0],
            y1: P.L[1],
            t0: t + fw,
            t1: t + fw + 800,
            lab: "RST",
            cls: "atk",
            fr: fr("TCP reset", "The host answered at once: it is up, but nothing listens on that port", "shop.example", true),
            k: FP,
          });
          end = t + fw + 800;
        } else {
          moves.push({
            x0: P.S[0],
            y0: P.S[1],
            x1: P.L[0],
            y1: P.L[1],
            t0: t + fw,
            t1: t + fw + rp,
            lab: "reply",
            cls: "ack",
            fr: fr(
              "reply",
              i === 4
                ? "8.8.8.8 and every hop answer"
                : i === 5
                  ? "The TCP handshake completed: a program is listening"
                  : "HTTP/2 200: the application answers",
              "shop.example"
            ),
            k: FP,
          });
          end = t + fw + rp;
        }
      }

      evs.push({
        t: end,
        fn: () => {
          const ok = sp.r === "ok";
          setSlotStatus((prev) => {
            const next = [...prev];
            next[i] = {
              cls: ok ? "ok" : sp.r === "warn" ? "hd" : "ho",
              sub: ok ? "✓ passed" : sp.r === "warn" ? "! slow" : "✗ failed",
            };
            return next;
          });
          setScores((s) => ({
            ...s,
            lastResult: sp.t,
            latency:
              i === 2 && ok
                ? "1.2 ms to the gateway"
                : i === 4 && sp.r !== "fail"
                  ? slow
                    ? "291 ms"
                    : "15 ms"
                  : s.latency,
            firstFail:
              !ok && !firstFailRecorded
                ? `Step ${i + 1} · ${STEPS[i]}`
                : s.firstFail,
          }));
          if (!ok) firstFailRecorded = true;
        },
      });

      return { end, stop: mode === "first" && sp.r !== "ok" };
    };

    for (let i = 0; i < 7; i++) {
      const rr = sched(i, ts);
      ts = rr.end + 700;
      if (rr.stop) break;
    }

    const tEnd = ts + 500;
    evs.sort((a, b) => a.t - b.t);

    return { moves, evs, tEnd };
  }, [scn, mode]);

  // Reset simulation
  const resetSim = useCallback(() => {
    if (animFrameRef.current) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }
    setIsRunning(false);
    setIsPaused(false);
    setSimTime(0);
    setScores({
      checks: "0 of 7",
      firstFail: "–",
      lastResult: "–",
      latency: "–",
    });
    setSlotStatus([
      { cls: "", sub: "" },
      { cls: "", sub: "" },
      { cls: "", sub: "" },
      { cls: "", sub: "" },
      { cls: "", sub: "" },
      { cls: "", sub: "" },
      { cls: "", sub: "" },
    ]);
    setActiveInspector({
      title: "READY",
      fields: [
        { label: "METHOD", value: "Seven checks, bottom layer first", w2: true },
        { label: "PROBLEM", value: SC[scn].l, w2: true },
      ],
    });
  }, [scn]);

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
    setScores({
      checks: "0 of 7",
      firstFail: "–",
      lastResult: "–",
      latency: "–",
    });
    setSlotStatus([
      { cls: "", sub: "" },
      { cls: "", sub: "" },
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
            ev.fn();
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
          if (scn === 0) next[0] = true;
          if (scn === 1) next[1] = true;
          if (scn === 2) setRuns((r) => ({ ...r, a: true }));
          if (scn === 3) setRuns((r) => ({ ...r, b: true }));
          if (mode === "all") next[3] = true;
          return next;
        });
      }
    };

    animFrameRef.current = clock.frame(loop);
  }, [simPlan, scn, mode]);

  useEffect(() => {
    if (runs.a && runs.b) {
      setDone((prev) => {
        const next = [...prev];
        next[2] = true;
        return next;
      });
    }
  }, [runs]);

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
        title: f.h.toUpperCase(),
        fields: [
          { label: "PACKET", value: f.p, w2: true },
          { label: "STEP", value: f.h, w2: false },
          { label: "FROM", value: f.w, w2: false },
          { label: "COMMAND", value: f.f, w2: true },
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
      topic: "9.5",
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
        m.k.forEach((linkKey: string) => {
          map[linkKey] = true;
        });
      }
    });

    return map;
  }, [isRunning, simTime, simPlan]);

  const allCompleted = done.every(Boolean);
  const firstUnfinished = done.indexOf(false);
  const tipText = allCompleted
    ? "All four tasks done. Continue to the next stage."
    : TIPS[firstUnfinished >= 0 ? firstUnfinished : 0];

  return (
    <div className="vz95">
      {/* Universal StepTracker Header */}
      <StepTracker
        current="visualize"
        topicSlug={topicId}
        label={tracker?.label || "NETWORKING · MODULE 09 · TOPIC 9.5"}
        exitHref={tracker?.exitHref || "/learn/modules/networking#module-9"}
        xp={tracker?.xp || 40}
      />

      <main className="vz95-main">
        {/* Left Column: Visualizer Stage */}
        <section className="vz95-stage">
          <div className="vz95-top">
            <div className="vz95-kicker">
              <i /> VISUALIZATION · TOPIC 9.5
            </div>
            <h1>Where does the probe stop?</h1>
            <p>
              Pick a broken network and run the seven checks in order.
              Watch each probe travel toward shop.example and see where the first failure appears.
            </p>
          </div>

          <div className="vz95-sim">
            {/* Canvas Top Bar */}
            <div className="vz95-topbar">
              <span className="network-ready">
                <i /> {isPaused ? "PAUSED" : isRunning ? "Ready" : "READY"}
              </span>

              <div className="vz95-tools">
                <button type="button" className="network-viz-secondary" onClick={startSim}>Replay</button>
                <button type="button" className="network-viz-primary" onClick={startSim}>Send</button>
              </div>

              <div className="vz95-pill">
                {SC[scn].l.toUpperCase()} ·{" "}
                {mode === "first" ? "STOP AT FIRST FAILURE" : "RUN ALL SEVEN"}
              </div>
            </div>

            {/* Scenario & Mode Controlbar */}
            <div className="vz95-controlbar">
              {/* Problem Scenario */}
              <div className="vz95-controlgroup">
                <span className="vz95-lb">PROBLEM</span>
                <div className="vz95-chips">
                  {SC.map((s, idx) => (
                    <button
                      key={idx}
                      type="button"
                      className={`vz95-chip ${scn === idx ? "on" : ""}`}
                      style={
                        {
                          "--c": ["#f87171", "#f0b84a", "#1764ed", "#a855f7", "#13c99a"][idx],
                        } as React.CSSProperties
                      }
                      onClick={() => {
                        setScn(idx);
                        resetSim();
                      }}
                    >
                      <i />
                      {s.l}
                    </button>
                  ))}
                </div>
              </div>

              {/* Checks Mode */}
              <div className="vz95-controlgroup">
                <span className="vz95-lb">CHECKS</span>
                <div className="vz95-chips">
                  {[
                    { k: "first", l: "Stop at first failure", c: "#13c99a" },
                    { k: "all", l: "Run all seven", c: "#36b8f7" },
                  ].map((m) => (
                    <button
                      key={m.k}
                      type="button"
                      className={`vz95-chip ${mode === m.k ? "on" : ""}`}
                      style={{ "--c": m.c } as React.CSSProperties}
                      onClick={() => {
                        setMode(m.k as any);
                        resetSim();
                      }}
                    >
                      <i />
                      {m.l}
                    </button>
                  ))}
                </div>
              </div>
              <SpeedControl clock={clock} />
            </div>

            {/* SVG Network Map */}
            <div className="vz95-netwrap" tabIndex={0} role="region" aria-label="Network Diagnostic Sequence Diagram">
              <svg viewBox="0 0 960 440" role="img">
                {/* 7 Slots Tray: The Method, Step by Step */}
                <g id="slots">
                  {(() => {
                    const w = 112;
                    const gap = 6;
                    const tw = 7 * w + 6 * gap;
                    const x0 = 480 - tw / 2;
                    const y = 34;
                    return (
                      <>
                        <text className="stt" x={480} y={y - 12}>
                          THE METHOD, STEP BY STEP
                        </text>
                        {STEPS.map((s, idx) => {
                          const x = x0 + idx * (w + gap);
                          const st = slotStatus[idx];
                          return (
                            <g key={idx} className={`sl ${st.cls}`}>
                              <rect x={x} y={y} width={w} height={36} rx={8} />
                              <text x={x + w / 2} y={y + 19}>
                                {idx + 1} {s}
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

                {/* Topology Links */}
                <g id="links">
                  {[
                    { k: "LG", x1: P.L[0], y1: P.L[1], x2: P.G[0], y2: P.G[1] },
                    { k: "GI", x1: P.G[0], y1: P.G[1], x2: P.I[0], y2: P.I[1] },
                    { k: "IT", x1: P.I[0], y1: P.I[1], x2: P.T[0], y2: P.T[1] },
                    { k: "TS", x1: P.T[0], y1: P.T[1], x2: P.S[0], y2: P.S[1] },
                    { k: "LD", x1: P.L[0], y1: P.L[1], x2: P.D[0], y2: P.D[1] },
                  ].map((l) => {
                    const isOn = activeLinks[l.k];
                    return (
                      <line
                        key={l.k}
                        className={`lk ${isOn ? "on" : ""}`}
                        x1={l.x1}
                        y1={l.y1}
                        x2={l.x2}
                        y2={l.y2}
                      />
                    );
                  })}
                </g>

                {/* Nodes */}
                <g id="nodes">
                  {/* Laptop */}
                  <g className="nd s" transform={`translate(${P.L[0]} ${P.L[1]}) scale(1.2)`}>
                    <circle className="body" r={22} fill="#fff" />
                    <g transform="scale(0.85)">{IC_NODES.c}</g>
                    <text className="nname" y={40}>Laptop</text>
                    <text className="naddr" y={54}>192.168.1.10</text>
                  </g>

                  {/* Gateway */}
                  <g className="nd s" transform={`translate(${P.G[0]} ${P.G[1]}) scale(1.2)`}>
                    <circle className="body" r={22} fill="#fff" />
                    <g transform="scale(0.85)">{IC_NODES.w}</g>
                    <text className="nname" y={40}>Gateway</text>
                    <text className="naddr" y={54}>192.168.1.1</text>
                  </g>

                  {/* ISP */}
                  <g className="nd s" transform={`translate(${P.I[0]} ${P.I[1]}) scale(1.2)`}>
                    <circle className="body" r={22} fill="#fff" />
                    <g transform="scale(0.85)">{IC_NODES.s}</g>
                    <text className="nname" y={40}>ISP</text>
                    <text className="naddr" y={54}>10.0.0.1</text>
                  </g>

                  {/* Transit */}
                  <g className="nd s" transform={`translate(${P.T[0]} ${P.T[1]}) scale(1.2)`}>
                    <circle className="body" r={22} fill="#fff" />
                    <g transform="scale(0.85)">{IC_NODES.s}</g>
                    <text className="nname" y={40}>Transit</text>
                    <text className="naddr" y={54}>198.51.100.9–33</text>
                  </g>

                  {/* shop.example */}
                  <g className="nd o" transform={`translate(${P.S[0]} ${P.S[1]}) scale(1.2)`}>
                    <circle className="body" r={22} fill="#fff" />
                    <g transform="scale(0.85)">{IC_NODES.s}</g>
                    <text className="nname" y={40}>shop.example</text>
                    <text className="naddr" y={54}>203.0.113.5</text>
                  </g>

                  {/* DNS server */}
                  <g className="nd s" transform={`translate(${P.D[0]} ${P.D[1]}) scale(1.2)`}>
                    <circle className="body" r={22} fill="#fff" />
                    <g transform="scale(0.85)">{IC_NODES.g}</g>
                    <text className="nname" y={40}>DNS server</text>
                    <text className="naddr" y={54}>192.168.1.53</text>
                  </g>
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
                  {simPlan.moves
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
            <div className="vz95-legend" aria-hidden="true">
              <span>
                <i style={{ background: "#fff1bd", borderColor: "#f3b72e" }} />
                Probe
              </span>
              <span>
                <i
                  style={{
                    background: "#eef6ff",
                    borderColor: "#8cbaff",
                    borderStyle: "dashed",
                  }}
                />
                Reply
              </span>
              <span>
                <i style={{ background: "#fff0f0", borderColor: "#ed626b" }} />
                Reset from the host
              </span>
              <span>✕ Probe stopped or got no answer</span>
            </div>

            {/* Task Step Cards */}
            <div className="vz95-stepsrow">
              <div className={`vz95-st ${done[0] ? "d" : ""}`}>
                <span className="vz95-step-ic">
                  <Icon name={done[0] ? "ic-check" : "ic-radar"} size={14} />
                </span>
                <div>
                  <b>1. Find the broken link</b>
                  <span>Run “Nothing works” and see which check fails first.</span>
                </div>
              </div>

              <div className={`vz95-st ${done[1] ? "d" : ""}`}>
                <span className="vz95-step-ic">
                  <Icon name={done[1] ? "ic-check" : "ic-radar"} size={14} />
                </span>
                <div>
                  <b>2. Names vs the network</b>
                  <span>Run “Names don’t work”. The gateway is fine: what isn’t?</span>
                </div>
              </div>

              <div className={`vz95-st ${done[2] ? "d" : ""}`}>
                <span className="vz95-step-ic">
                  <Icon name={done[2] ? "ic-check" : "ic-radar"} size={14} />
                </span>
                <div>
                  <b>3. Timeout vs refusal</b>
                  <span>Run both “One site times out” and “Connection refused”.</span>
                </div>
              </div>

              <div className={`vz95-st ${done[3] ? "d" : ""}`}>
                <span className="vz95-step-ic">
                  <Icon name={done[3] ? "ic-check" : "ic-radar"} size={14} />
                </span>
                <div>
                  <b>4. Run all seven</b>
                  <span>Switch the checks mode and see what later steps add.</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Right Column: Sidebar */}
        <aside className="vz95-side">
          {/* Packet Inspector Card */}
          <section className="vz95-sidecard">
            <div className="vz95-sidehead">
              <b>PACKET INSPECTOR</b>
              <span className="vz95-hop">{activeInspector.title}</span>
            </div>
            <div className="vz95-hdr">
              {activeInspector.fields.map((f: any, idx: number) => (
                <div
                  key={idx}
                  className={`vz95-hc ${f.w2 ? "w2" : ""} ${f.bad ? "bad" : ""}`}
                >
                  <span>{f.label}</span>
                  <b>{f.value}</b>
                </div>
              ))}
            </div>
          </section>

          {/* Scoreboard Card */}
          <section className="vz95-sidecard">
            <div className="vz95-sidehead">
              <b>SCOREBOARD</b>
            </div>
            <div className="vz95-hdr">
              <div className="vz95-hc">
                <span>CHECKS RUN</span>
                <b>{scores.checks}</b>
              </div>
              <div className="vz95-hc">
                <span>FIRST FAILURE</span>
                <b style={{ color: scores.firstFail !== "–" ? "#c83d48" : "inherit" }}>
                  {scores.firstFail}
                </b>
              </div>
              <div className="vz95-hc w2">
                <span>LAST RESULT</span>
                <b style={{ color: scores.lastResult !== "–" ? "#174bc1" : "inherit" }}>
                  {scores.lastResult}
                </b>
              </div>
              <div className="vz95-hc w2">
                <span>LATENCY TO TARGET</span>
                <b style={{ color: scores.latency !== "–" ? "#077f5d" : "inherit" }}>
                  {scores.latency}
                </b>
              </div>
            </div>
          </section>

          {/* Tips Card */}
          <section className="vz95-sidecard vz95-tipc">
            <div className="vz95-sidehead">
              <b>TIP</b>
            </div>
            <p>{tipText}</p>
          </section>
          <SimulationLog event={activeInspector.title} />
        </aside>
      </main>

      {/* Universal Footer with Continue Button */}
      <footer className="vz95-foot">
        <Link
          href={stageHref({ id: topicId }, "concept")}
          className="vz95-back"
        >
          <Icon name="ic-arrow-l" size={14} style={{ stroke: "currentColor" }} />
          Back to Concept
        </Link>
        <div className="vz95-foot-actions">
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

export default VisualizeScreen95;
