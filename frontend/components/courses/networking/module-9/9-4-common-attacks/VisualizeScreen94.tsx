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
import "./visualize94.css";

/* ==========================================================================
   Networking 9.4: "Break the chain: one attack, four steps"
   Kill Chain: Recon -> Initial Access -> Lateral Movement -> Exfiltration
   Defences: MFA on VPN, Internal Segmentation, DNS Egress Filtering
   ========================================================================== */

const P: Record<string, [number, number]> = {
  a: [110, 100],
  v: [360, 100],
  f: [610, 100],
  s: [850, 100],
  e: [850, 290],
  d: [110, 290],
};

const H = 1300;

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
  h: (
    <path className="ic" d="M0-12L11-8V2C11 9 6 12 0 15C-6 12-11 9-11 2V-8z" fill="none" strokeWidth={2} />
  ),
  w: (
    <>
      <rect className="ic" x="-12" y="-10" width="24" height="20" rx="2" fill="none" strokeWidth={2} />
      <path className="ic" d="M-12-3h24M-12 4h24M-4-10v7M4-3v7M-4 4v6" fill="none" strokeWidth={2} />
    </>
  ),
  g: (
    <>
      <circle className="ic" r="11" fill="none" strokeWidth={2} />
      <path className="ic" d="M-11 0h22M0-11c-5 5-5 17 0 22M0-11c5 5 5 17 0 22" fill="none" strokeWidth={2} />
    </>
  ),
};

const DN: Record<string, string> = {
  mfa: "MFA on the VPN",
  seg: "Internal segmentation",
  egr: "Egress filtering",
};

const TIPS = [
  "Run the attack with every defence off and follow it to the stolen data.",
  "Turn on MFA on the VPN and run it again. At which step does it stop?",
  "Turn MFA off and segmentation on. The attacker gets in: how far does it get?",
  "Turn off MFA and segmentation, leave only egress filtering on. What leaves the network?",
];

export function VisualizeScreen94({ topicId = "9-4", tracker, continueHref }: TopicScreenProps) {
  const clock = usePlaybackClock();
  const [defences, setDefences] = useState<{ mfa: boolean; seg: boolean; egr: boolean }>({
    mfa: false,
    seg: false,
    egr: false,
  });

  const [done, setDone] = useState<boolean[]>([false, false, false, false]);
  const [isRunning, setIsRunning] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [simTime, setSimTime] = useState(0);

  // Inspector & Scoreboard states
  const [activeInspector, setActiveInspector] = useState<any>({
    title: "READY",
    fields: [
      { label: "ATTACK", value: "Press Start to run simulation", w2: true },
      { label: "STEPS", value: "4", w2: false },
      { label: "DEFENCES", value: "0", w2: false },
    ],
  });

  const [scores, setScores] = useState({
    steps: "0 of 4",
    stoppedBy: "–",
    dataLeaked: "0 MB",
    alerts: 0,
  });

  const [slotStatus, setSlotStatus] = useState<Array<{ cls: string; sub: string }>>([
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

  // Build the kill chain simulation plan
  const simPlan = useMemo(() => {
    const moves: any[] = [];
    const evs: any[] = [];
    const stopStep = defences.mfa ? 1 : defences.seg ? 2 : defences.egr ? 3 : -1;

    const F = (p: string, f: string, h: string, d: string, w: string, bad: boolean) => ({
      p,
      f,
      h,
      d,
      w,
      bad,
    });

    const sp = ["alice", "bob", "j.smith"];
    const A1 = 1700;
    const S3 = 4400;
    let end = 0;

    // 1. Reconnaissance
    evs.push({
      t: 0,
      fn: () => {
        setSlotStatus((prev) => {
          const next = [...prev];
          next[0] = { cls: "hd", sub: "in progress" };
          return next;
        });
        setScores((s) => ({ ...s, steps: "1 of 4" }));
      },
    });

    moves.push({
      x0: P.a[0],
      y0: P.a[1],
      x1: P.v[0],
      y1: P.v[1],
      t0: 0,
      t1: H,
      lab: "scan",
      cls: "",
      fr: F(
        "Port scan",
        "SYN to ports on public addresses",
        "1 · Recon",
        "Finds the VPN login on port 443. An IDS could record this, but nothing here can block it",
        "Attacker",
        false
      ),
      k: "av",
    });

    evs.push({
      t: H,
      fn: () => {
        setSlotStatus((prev) => {
          const next = [...prev];
          next[0] = { cls: "ho", sub: "succeeded" };
          return next;
        });
      },
    });

    // 2. Initial Access
    evs.push({
      t: A1,
      fn: () => {
        setSlotStatus((prev) => {
          const next = [...prev];
          next[1] = { cls: "hd", sub: "in progress" };
          return next;
        });
        setScores((s) => ({ ...s, steps: "2 of 4" }));
      },
    });

    sp.forEach((u, k) => {
      moves.push({
        x0: P.a[0],
        y0: P.a[1],
        x1: P.v[0],
        y1: P.v[1],
        t0: A1 + k * 400,
        t1: A1 + k * 400 + H,
        lab: u,
        cls: "",
        fr: F(
          "Login try: " + u,
          "user=" + u + " · password=Summer2026",
          "2 · Access",
          u === "j.smith"
            ? defences.mfa
              ? "Password is right, but MFA asks for a second factor the attacker doesn’t have"
              : "Password is right: the attacker is in as 10.8.0.23"
            : "Wrong user or password: one failed attempt, under the lockout limit",
          "Attacker",
          u === "j.smith" && !defences.mfa
        ),
        k: "av",
      });
    });

    const e2 = A1 + 800 + H;

    if (defences.mfa) {
      evs.push({
        t: e2,
        fn: () => {
          setSlotStatus((prev) => {
            const next = [...prev];
            next[1] = { cls: "ms", sub: "stopped" };
            next[2] = { cls: "", sub: "never reached" };
            next[3] = { cls: "", sub: "never reached" };
            return next;
          });
          setScores((s) => ({
            ...s,
            alerts: s.alerts + 1,
            stoppedBy: "MFA on the VPN",
          }));
        },
      });
      end = e2 + 800;
    } else {
      evs.push({
        t: e2,
        fn: () => {
          setSlotStatus((prev) => {
            const next = [...prev];
            next[1] = { cls: "ho", sub: "succeeded" };
            return next;
          });
        },
      });

      // 3. Lateral Movement
      evs.push({
        t: S3,
        fn: () => {
          setSlotStatus((prev) => {
            const next = [...prev];
            next[2] = { cls: "hd", sub: "in progress" };
            return next;
          });
          setScores((s) => ({ ...s, steps: "3 of 4" }));
        },
      });

      moves.push({
        x0: P.v[0],
        y0: P.v[1],
        x1: P.f[0],
        y1: P.f[1],
        t0: S3,
        t1: S3 + H,
        lab: "SMB 445",
        cls: "",
        lost: defences.seg,
        fr: F(
          "SMB to the file server",
          "port 445 · login j.smith",
          "3 · Lateral",
          defences.seg
            ? "The internal firewall lets VPN users reach only the intranet on port 443, so this is denied and logged"
            : "Allowed: nothing separates VPN users from the file server",
          "Attacker (10.8.0.23)",
          !defences.seg
        ),
        k: "vf",
      });

      if (defences.seg) {
        evs.push({
          t: S3 + H,
          fn: () => {
            setSlotStatus((prev) => {
              const next = [...prev];
              next[2] = { cls: "ms", sub: "stopped" };
              next[3] = { cls: "", sub: "never reached" };
              return next;
            });
            setScores((s) => ({
              ...s,
              alerts: s.alerts + 1,
              stoppedBy: "Segmentation",
            }));
          },
        });
        end = S3 + H + 800;
      } else {
        moves.push({
          x0: P.f[0],
          y0: P.f[1],
          x1: P.s[0],
          y1: P.s[1],
          t0: S3 + H,
          t1: S3 + 2 * H,
          lab: "SMB 445",
          cls: "",
          fr: F(
            "SMB to the file server",
            "port 445 · login j.smith",
            "3 · Lateral",
            "Reaches the file server and finds an admin password in a script",
            "Attacker (10.8.0.23)",
            true
          ),
          k: "fs",
        });

        evs.push({
          t: S3 + 2 * H,
          fn: () => {
            setSlotStatus((prev) => {
              const next = [...prev];
              next[2] = { cls: "ho", sub: "succeeded" };
              return next;
            });
          },
        });

        // 4. Exfiltration
        const S4 = S3 + 2 * H + 600;
        evs.push({
          t: S4,
          fn: () => {
            setSlotStatus((prev) => {
              const next = [...prev];
              next[3] = { cls: "hd", sub: "in progress" };
              return next;
            });
            setScores((s) => ({ ...s, steps: "4 of 4" }));
          },
        });

        moves.push({
          x0: P.s[0],
          y0: P.s[1],
          x1: P.e[0],
          y1: P.e[1],
          t0: S4,
          t1: S4 + H,
          lab: "DNS",
          cls: "",
          lost: defences.egr,
          fr: F(
            "DNS query",
            "4a6f68…a3f9.exfil.example",
            "4 · Exfil",
            defences.egr
              ? "The resolver answers servers only for internal names and a short allowlist, so the attacker’s domain is never looked up"
              : "The resolver looks up any name, so it forwards the query to the attacker's DNS",
            "File server",
            !defences.egr
          ),
          k: "se",
        });

        if (defences.egr) {
          evs.push({
            t: S4 + H,
            fn: () => {
              setSlotStatus((prev) => {
                const next = [...prev];
                next[3] = { cls: "ms", sub: "stopped" };
                return next;
              });
              setScores((s) => ({
                ...s,
                alerts: s.alerts + 1,
                stoppedBy: "Egress filtering",
              }));
            },
          });
          end = S4 + H + 800;
        } else {
          ["4a6f68…", "353030…", "4a616e…"].forEach((hStr, k) => {
            moves.push({
              x0: P.e[0],
              y0: P.e[1],
              x1: P.d[0],
              y1: P.d[1],
              t0: S4 + H + k * 300,
              t1: S4 + 2 * H + k * 300,
              lab: hStr,
              cls: "",
              fr: F(
                "DNS query",
                hStr + ".a3f" + (9 + k) + ".exfil.example",
                "4 · Exfil",
                "Data arrives at the attacker’s DNS server, about a hundred bytes per query",
                "File server",
                true
              ),
              k: "ed",
            });

            evs.push({
              t: S4 + 2 * H + k * 300,
              fn: () => {
                setScores((s) => ({ ...s, dataLeaked: `${(k + 1) * 10} MB` }));
              },
            });
          });

          evs.push({
            t: S4 + 2 * H + 1200,
            fn: () => {
              setSlotStatus((prev) => {
                const next = [...prev];
                next[3] = { cls: "ho", sub: "succeeded" };
                return next;
              });
              setScores((s) => ({ ...s, dataLeaked: "40 MB" }));
            },
          });
          end = S4 + 2 * H + 2000;
        }
      }
    }

    const tEnd = end + 300;
    evs.sort((a, b) => a.t - b.t);

    return { moves, evs, tEnd, stopStep };
  }, [defences]);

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
      steps: "0 of 4",
      stoppedBy: "–",
      dataLeaked: "0 MB",
      alerts: 0,
    });
    setSlotStatus([
      { cls: "", sub: "" },
      { cls: "", sub: "" },
      { cls: "", sub: "" },
      { cls: "", sub: "" },
    ]);
    setActiveInspector({
      title: "READY",
      fields: [
        { label: "ATTACK", value: "Press Start to run simulation", w2: true },
        { label: "STEPS", value: "4", w2: false },
        {
          label: "DEFENCES",
          value: String(
            [defences.mfa, defences.seg, defences.egr].filter(Boolean).length
          ),
          w2: false,
        },
      ],
    });
  }, [defences]);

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
      steps: "0 of 4",
      stoppedBy: "–",
      dataLeaked: "0 MB",
      alerts: 0,
    });
    setSlotStatus([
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
          if (simPlan.stopStep === -1) next[0] = true;
          if (simPlan.stopStep === 1) next[1] = true;
          if (simPlan.stopStep === 2) next[2] = true;
          if (simPlan.stopStep === 3) next[3] = true;
          return next;
        });
      }
    };

    animFrameRef.current = clock.frame(loop);
  }, [simPlan]);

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
      topic: "9.4",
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

  const onDefences = Object.entries(defences)
    .filter(([_, on]) => on)
    .map(([k]) => DN[k].toUpperCase());

  return (
    <div className="vz94">
      {/* Universal StepTracker Header */}
      <StepTracker
        current="visualize"
        topicSlug={topicId}
        label={tracker?.label || "NETWORKING · MODULE 09 · TOPIC 9.4"}
        exitHref={tracker?.exitHref || "/learn/modules/networking#module-9"}
        xp={tracker?.xp || 40}
      />

      <main className="vz94-main">
        {/* Left Column: Visualizer Stage */}
        <section className="vz94-stage">
          <div className="vz94-top">
            <div className="vz94-kicker">
              <i /> VISUALIZATION · TOPIC 9.4
            </div>
            <h1>Break the chain: one attack, four steps</h1>
            <p>
              An attacker works from the internet to the file server and back out with the data.
              Switch defences on and see which step stops it.
            </p>
          </div>

          <div className="vz94-sim">
            {/* Canvas Top Bar */}
            <div className="vz94-topbar">
              <span className="network-ready">
                <i /> {isPaused ? "PAUSED" : isRunning ? "Ready" : "READY"}
              </span>

              <div className="vz94-tools">
                <button type="button" className="network-viz-secondary" onClick={startSim}>Replay</button>
                <button type="button" className="network-viz-primary" onClick={startSim}>Send</button>
              </div>

              <div className="vz94-pill">
                {onDefences.length > 0
                  ? `ON: ${onDefences.join(" · ")}`
                  : "NO DEFENCES"}
              </div>
            </div>

            {/* Defences Controlbar */}
            <div className="vz94-controlbar">
              <div className="vz94-controlgroup">
                <span className="vz94-lb">DEFENCES</span>
                <div className="vz94-chips">
                  {[
                    { k: "mfa", l: "MFA on the VPN", c: "#13c99a" },
                    { k: "seg", l: "Internal segmentation", c: "#1764ed" },
                    { k: "egr", l: "Egress filtering", c: "#f0b84a" },
                  ].map((d) => {
                    const isOn = defences[d.k as keyof typeof defences];
                    return (
                      <button
                        key={d.k}
                        type="button"
                        className={`vz94-chip ${isOn ? "on" : ""}`}
                        style={{ "--c": d.c } as React.CSSProperties}
                        onClick={() => {
                          setDefences((prev) => ({
                            ...prev,
                            [d.k]: !prev[d.k as keyof typeof defences],
                          }));
                          resetSim();
                        }}
                      >
                        <i />
                        {d.l}
                      </button>
                    );
                  })}
                </div>
              </div>
              <SpeedControl clock={clock} />
            </div>

            {/* SVG Network Map */}
            <div className="vz94-netwrap" tabIndex={0} role="region" aria-label="Attack Kill Chain Diagram">
              <svg viewBox="0 0 960 440" role="img">
                {/* Topology Links */}
                <g id="links">
                  {[
                    ["a", "v"],
                    ["v", "f"],
                    ["f", "s"],
                    ["s", "e"],
                    ["e", "d"],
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
                  {/* Attacker */}
                  <g className="nd x" transform={`translate(${P.a[0]} ${P.a[1]}) scale(1.2)`}>
                    <circle className="body" r={22} fill="#fff" />
                    <g transform="scale(0.85)">{IC_NODES.c}</g>
                    <text className="nname" y={40}>Attacker</text>
                    <text className="naddr" y={54}>203.0.113.66</text>
                  </g>

                  {/* VPN Gateway */}
                  <g
                    className={`nd ${defences.mfa ? "o" : "s"}`}
                    transform={`translate(${P.v[0]} ${P.v[1]}) scale(1.2)`}
                  >
                    <circle className="body" r={22} fill="#fff" />
                    <g transform="scale(0.85)">{IC_NODES.h}</g>
                    <text className="nname" y={40}>VPN gateway</text>
                    <text className="naddr" y={54}>
                      {defences.mfa ? "password + MFA" : "password only"}
                    </text>
                  </g>

                  {/* Internal Firewall */}
                  <g
                    className={`nd ${defences.seg ? "o" : "s"}`}
                    transform={`translate(${P.f[0]} ${P.f[1]}) scale(1.2)`}
                  >
                    <circle className="body" r={22} fill="#fff" />
                    <g transform="scale(0.85)">{IC_NODES.w}</g>
                    <text className="nname" y={40}>Internal firewall</text>
                    <text className="naddr" y={54}>
                      {defences.seg ? "VPN → :443 only" : "no internal rules"}
                    </text>
                  </g>

                  {/* File Server */}
                  <g className="nd s" transform={`translate(${P.s[0]} ${P.s[1]}) scale(1.2)`}>
                    <circle className="body" r={22} fill="#fff" />
                    <g transform="scale(0.85)">{IC_NODES.s}</g>
                    <text className="nname" y={40}>File server</text>
                    <text className="naddr" y={54}>10.20.0.30</text>
                  </g>

                  {/* DNS Resolver */}
                  <g
                    className={`nd ${defences.egr ? "o" : "s"}`}
                    transform={`translate(${P.e[0]} ${P.e[1]}) scale(1.2)`}
                  >
                    <circle className="body" r={22} fill="#fff" />
                    <g transform="scale(0.85)">{IC_NODES.g}</g>
                    <text className="nname" y={40}>DNS resolver</text>
                    <text className="naddr" y={54}>
                      {defences.egr ? "internal names only" : "resolves any name"}
                    </text>
                  </g>

                  {/* Attacker's DNS */}
                  <g className="nd x" transform={`translate(${P.d[0]} ${P.d[1]}) scale(1.2)`}>
                    <circle className="body" r={22} fill="#fff" />
                    <g transform="scale(0.85)">{IC_NODES.g}</g>
                    <text className="nname" y={40}>Attacker’s DNS</text>
                    <text className="naddr" y={54}>exfil.example</text>
                  </g>
                </g>

                {/* 4 Slots Tray: Attack Progress */}
                <g id="slots">
                  {(() => {
                    const L = ["1 Recon", "2 Access", "3 Lateral", "4 Exfil"];
                    const w = 120;
                    const gap = 12;
                    const tw = 4 * w + 3 * gap;
                    const x0 = 480 - tw / 2;
                    const y = 372;
                    return (
                      <>
                        <text className="stt" x={480} y={y - 12}>
                          ATTACK PROGRESS
                        </text>
                        {Array.from({ length: 4 }).map((_, idx) => {
                          const x = x0 + idx * (w + gap);
                          const st = slotStatus[idx];
                          return (
                            <g key={idx} className={`sl ${st.cls}`}>
                              <rect x={x} y={y} width={w} height={36} rx={8} />
                              <text x={x + w / 2} y={y + 19}>
                                {L[idx]}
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
            <div className="vz94-legend" aria-hidden="true">
              <span>
                <i style={{ background: "#fff0f0", borderColor: "#ed626b" }} />
                Attacker traffic
              </span>
              <span>
                <i style={{ background: "#e5fbf4", borderColor: "#4cdbb0" }} />
                Green device: defence on
              </span>
              <span>✕ Stopped by a defence</span>
            </div>

            {/* Task Step Cards */}
            <div className="vz94-stepsrow">
              <div className={`vz94-st ${done[0] ? "d" : ""}`}>
                <span className="vz94-step-ic">
                  <Icon name={done[0] ? "ic-check" : "ic-radar"} size={14} />
                </span>
                <div>
                  <b>1. Let it through</b>
                  <span>No defences: follow the attack to the stolen data.</span>
                </div>
              </div>

              <div className={`vz94-st ${done[1] ? "d" : ""}`}>
                <span className="vz94-step-ic">
                  <Icon name={done[1] ? "ic-check" : "ic-radar"} size={14} />
                </span>
                <div>
                  <b>2. Stop it at the door</b>
                  <span>Turn on MFA and run it again.</span>
                </div>
              </div>

              <div className={`vz94-st ${done[2] ? "d" : ""}`}>
                <span className="vz94-step-ic">
                  <Icon name={done[2] ? "ic-check" : "ic-radar"} size={14} />
                </span>
                <div>
                  <b>3. Stop it halfway</b>
                  <span>MFA off, segmentation on: where does it stop?</span>
                </div>
              </div>

              <div className={`vz94-st ${done[3] ? "d" : ""}`}>
                <span className="vz94-step-ic">
                  <Icon name={done[3] ? "ic-check" : "ic-radar"} size={14} />
                </span>
                <div>
                  <b>4. Stop it at the last gate</b>
                  <span>Only egress filtering on: what leaves?</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Right Column: Sidebar */}
        <aside className="vz94-side">
          {/* Packet Inspector Card */}
          <section className="vz94-sidecard">
            <div className="vz94-sidehead">
              <b>PACKET INSPECTOR</b>
              <span className="vz94-hop">{activeInspector.title}</span>
            </div>
            <div className="vz94-hdr">
              {activeInspector.fields.map((f: any, idx: number) => (
                <div
                  key={idx}
                  className={`vz94-hc ${f.w2 ? "w2" : ""} ${f.bad ? "bad" : ""}`}
                >
                  <span>{f.label}</span>
                  <b>{f.value}</b>
                </div>
              ))}
            </div>
          </section>

          {/* Scoreboard Card */}
          <section className="vz94-sidecard">
            <div className="vz94-sidehead">
              <b>SCOREBOARD</b>
            </div>
            <div className="vz94-hdr">
              <div className="vz94-hc">
                <span>STEPS REACHED</span>
                <b>{scores.steps}</b>
              </div>
              <div className="vz94-hc">
                <span>STOPPED BY</span>
                <b style={{ color: scores.stoppedBy !== "–" ? "#077f5d" : "inherit" }}>
                  {scores.stoppedBy}
                </b>
              </div>
              <div className="vz94-hc">
                <span>DATA LEAKED</span>
                <b style={{ color: scores.dataLeaked !== "0 MB" ? "#c83d48" : "inherit" }}>
                  {scores.dataLeaked}
                </b>
              </div>
              <div className="vz94-hc">
                <span>ALERTS RAISED</span>
                <b style={{ color: scores.alerts > 0 ? "#e69609" : "inherit" }}>
                  {scores.alerts}
                </b>
              </div>
            </div>
          </section>

          {/* Tips Card */}
          <section className="vz94-sidecard vz94-tipc">
            <div className="vz94-sidehead">
              <b>TIP</b>
            </div>
            <p>{tipText}</p>
          </section>
          <SimulationLog event={activeInspector.title} />
        </aside>
      </main>

      {/* Universal Footer with Continue Button */}
      <footer className="vz94-foot">
        <Link
          href={stageHref({ id: topicId }, "concept")}
          className="vz94-back"
        >
          <Icon name="ic-arrow-l" size={14} style={{ stroke: "currentColor" }} />
          Back to Concept
        </Link>
        <div className="vz94-foot-actions">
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

export default VisualizeScreen94;
