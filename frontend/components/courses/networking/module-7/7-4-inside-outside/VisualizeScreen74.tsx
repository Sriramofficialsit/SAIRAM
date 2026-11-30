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
import "./visualize74.css";

/* --------------------------------------------------------------------------
   Topology & Network Coordinates (ViewBox 960 x 420)
   -------------------------------------------------------------------------- */
const P: Record<string, [number, number]> = {
  l: [70, 110], // Laptop
  p: [70, 300], // Colleague's PC
  w: [205, 205], // Switch
  r: [365, 205], // Router
  c: [590, 205], // Internet (cloud)
  s: [840, 205], // Web server
};

const NM: Record<string, { name: string; addr: string; cls: string; ic: string }> = {
  l: { name: "Laptop", addr: "192.168.1.10", cls: "s", ic: "c" },
  p: { name: "Colleague’s PC", addr: "192.168.1.20", cls: "s", ic: "c" },
  w: { name: "Switch", addr: "", cls: "w", ic: "w" },
  r: { name: "Router", addr: "192.168.1.1 · 198.51.100.4", cls: "r", ic: "r" },
  c: { name: "Internet", addr: "many routers", cls: "w", ic: "cl" },
  s: { name: "Web server", addr: "203.0.113.5", cls: "o", ic: "s" },
};

const LAP = "00:1a:2b:3c:4d:0a";
const PCM = "00:1a:2b:3c:4d:14";
const RL = "00:1a:2b:3c:4d:01";
const RW = "00:1a:2b:5e:00:04";
const BC = "ff:ff:ff:ff:ff:ff";

const PRI = "192.168.1.10 : 51514";
const PUB = "198.51.100.4 : 40001";
const SRV = "203.0.113.5 : 443";
const PCA = "192.168.1.20 : 445";
const NOIP = "– (ARP has no IP header)";

function sh(m: string) {
  return "…" + m.slice(-5);
}

const TIPS = [
  "Connect to the colleague’s PC and follow the frames. Which devices handle them?",
  "Now connect to the web server. Watch the gateway, NAT and TTL.",
  "Set the caches to Filled and connect to the web server again. What gets skipped?",
  "Choose what the server will see as the source address, then send to the web server.",
];

/* --------------------------------------------------------------------------
   Data Structures for Simulation Plan
   -------------------------------------------------------------------------- */
type PacketHeader = [string, string, string, string, string, string]; // [srcMac, dstMac, srcIpPort, dstIpPort, ttl, carrying]

interface SimLeg {
  i: number;
  a: string;
  b: string;
  t0: number;
  t1: number;
  f: PacketHeader;
  cls: string;
  lab: string;
  pl: string;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  k: string;
}

interface SimEvent {
  t: number;
  fn: () => void;
}

interface SimTrail {
  t: number;
  txt: string;
}

interface MemoryState {
  arp: [string, string][];
  mac: [string, string][];
  nat: [string, string][];
}

interface SimPlan {
  legs: SimLeg[];
  ev: SimEvent[];
  tr: SimTrail[];
  sc: "in" | "out" | "outw" | "";
  tEnd: number;
  initMem: MemoryState;
}

export function VisualizeScreen74({ topicId, tracker }: TopicScreenProps) {
  const clock = usePlaybackClock();
  /* Interactive selections */
  const [dest, setDest] = useState<"in" | "out">("in");
  const [cache, setCache] = useState<"empty" | "full">("empty");
  const [pred, setPred] = useState<"priv" | "pub" | "gw" | null>(null);

  /* Playback & Loop states */
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [, setIsDemo] = useState<boolean>(true);
  const [currentSimTime, setCurrentSimTime] = useState<number>(0);

  /* Dynamic visual display states */
  const [activePacketToken, setActivePacketToken] = useState<{
    x: number;
    y: number;
    label: string;
    cls: string;
    w: number;
  } | null>(null);

  const [activeLinks, setActiveLinks] = useState<Set<string>>(new Set());
  const [nodeStatuses, setNodeStatuses] = useState<Record<string, string>>({});
  const [trail, setTrail] = useState<SimTrail[]>([]);

  const [memState, setMemState] = useState<MemoryState>({
    arp: [],
    mac: [],
    nat: [],
  });

  const [activeInspector, setActiveInspector] = useState<{
    f: PacketHeader | null;
    prev: PacketHeader | null;
    label: string;
  }>({ f: null, prev: null, label: "READY" });

  /* 4 Milestone Tasks Completion */
  const [done, setDone] = useState<[boolean, boolean, boolean, boolean]>([false, false, false, false]);
  const [fin, setFin] = useState<boolean>(false);

  /* Animation and Execution Refs */
  const animFrameRef = useRef<number | null>(null);
  const isDemoRef = useRef<boolean>(true);
  const isPausedRef = useRef<boolean>(false);
  const planRef = useRef<SimPlan | null>(null);
  const firedEventsRef = useRef<Set<number>>(new Set());
  const simStartTimeRef = useRef<number>(0);
  const pausedTimeRef = useRef<number>(0);

  /* Helper to emit parent window message */
  const emitMessage = useCallback((type: "complete" | "next" | "close") => {
    const payload = {
      source: "cyberthulir-viz",
      topic: "7.4",
      type,
      tasks: done.slice(),
      xp: done.every(Boolean) ? 40 : 0,
    };
    try {
      if (typeof window !== "undefined" && window.parent !== window) {
        const origin =
          (location.ancestorOrigins && location.ancestorOrigins[0]) ||
          (document.referrer ? new URL(document.referrer).origin : "*");
        window.parent.postMessage(payload, origin);
      }
    } catch {
      // Ignored cross-origin restriction
    }
    if (typeof document !== "undefined") {
      document.dispatchEvent(new CustomEvent("viz:" + type, { detail: payload }));
    }
  }, [done]);

  /* Award task milestone helper */
  const award = useCallback(
    (idx: number) => {
      if (isDemoRef.current) return;
      setDone((prev) => {
        if (prev[idx]) return prev;
        const next: [boolean, boolean, boolean, boolean] = [...prev];
        next[idx] = true;
        if (next.every(Boolean) && !fin) {
          setFin(true);
          emitMessage("complete");
        }
        return next;
      });
    },
    [fin, emitMessage]
  );

  /* Build deterministic simulation plan */
  const buildPlan = useCallback(
    (targetDest: "in" | "out", targetCache: "empty" | "full", userPred: "priv" | "pub" | "gw" | null): SimPlan => {
      const out = targetDest === "out";
      const warm = targetCache === "full";
      let t = 0;
      const tip = out ? "192.168.1.1" : "192.168.1.20";
      const rm = out ? RL : PCM;
      const rn = out ? "r" : "p";
      const ig = out ? "p" : "r";

      const initMem: MemoryState = {
        arp: warm
          ? [
            ["192.168.1.20", sh(PCM)],
            ["192.168.1.1", sh(RL)],
          ]
          : [],
        mac: warm
          ? [
            [sh(LAP), "port 1"],
            [sh(PCM), "port 2"],
            [sh(RL), "port 3"],
          ]
          : [],
        nat: [],
      };

      const plan: SimPlan = {
        legs: [],
        ev: [],
        tr: [],
        sc: "",
        tEnd: 0,
        initMem,
      };

      function addMemRow(key: "arp" | "mac" | "nat", row: [string, string]) {
        setMemState((prev) => {
          if (prev[key].some((r) => r[0] === row[0])) return prev;
          return {
            ...prev,
            [key]: [...prev[key], row],
          };
        });
      }

      function leg(x: string, y: string, fl: PacketHeader, cls: string, lab: string, ts?: number) {
        const A = P[x];
        const B = P[y];
        const dx = B[0] - A[0];
        const dy = B[1] - A[1];
        const dd = Math.hypot(dx, dy);
        const du = Math.max(480, dd * 3.6);
        const t0 = ts === undefined ? t : ts;

        const n = Math.hypot(dx, dy);
        const ox = (-dy / n) * 9;
        const oy = (dx / n) * 9;

        const newLeg: SimLeg = {
          i: plan.legs.length,
          a: x,
          b: y,
          t0,
          t1: t0 + du,
          f: fl,
          cls: cls || "",
          lab: NM[x].name + " → " + NM[y].name,
          pl: lab,
          x0: A[0] + ox,
          y0: A[1] + oy,
          x1: B[0] + ox,
          y1: B[1] + oy,
          k: `${x}|${y}`,
        };

        plan.legs.push(newLeg);
        if (ts === undefined) t += du;
        return t0 + du;
      }

      function hop(x: string, y: string, fl: PacketHeader, lab: string, cls?: string) {
        leg(x, "w", fl, cls || "", lab);
        t += 60;
        leg("w", y, fl, cls || "", lab);
      }

      function ev(fn: () => void) {
        plan.ev.push({ t, fn });
      }

      function stage(txt: string) {
        plan.tr.push({ t, txt });
      }

      /* 1. Subnet check */
      stage("Subnet check");
      t += 2200;

      /* 2. ARP Exchange (if cold) */
      if (!warm) {
        stage("ARP");
        const fArp: PacketHeader = [LAP, BC, NOIP, "–", "–", "ARP: who has " + tip + "?"];
        leg("l", "w", fArp, "ack", "ARP?");
        ev(() => addMemRow("mac", [sh(LAP), "port 1"]));

        const sTime = t;
        const aEnd = leg("w", "p", fArp, "ack", "ARP?", sTime);
        const bEnd = leg("w", "r", fArp, "ack", "ARP?", sTime);
        t = Math.max(aEnd, bEnd);

        ev(() => setNodeStatuses((prev) => ({ ...prev, [ig]: "ignores it" })));
        t += 300;

        const fRep: PacketHeader = [rm, LAP, NOIP, "–", "–", "ARP: " + tip + " is at " + sh(rm)];
        leg(rn, "w", fRep, "ack", "ARP");
        ev(() => addMemRow("mac", [sh(rm), out ? "port 3" : "port 2"]));
        leg("w", "l", fRep, "ack", "ARP");

        ev(() => {
          addMemRow("arp", [tip, sh(rm)]);
          setNodeStatuses((prev) => ({ ...prev, l: "knows the MAC" }));
        });
        t += 300;
      }

      /* 3. Handshake and Connection Delivery */
      if (!out) {
        /* Local inside traffic */
        stage("SYN");
        hop("l", "p", [LAP, PCM, PRI, PCA, "64", "TCP SYN"], "SYN");
        t += 500;

        stage("SYN-ACK");
        hop("p", "l", [PCM, LAP, PCA, PRI, "128", "TCP SYN-ACK"], "SYN-ACK");
        t += 500;

        stage("ACK");
        hop("l", "p", [LAP, PCM, PRI, PCA, "64", "TCP ACK"], "ACK");
        ev(() => {
          setNodeStatuses((prev) => ({ ...prev, l: "connected", p: "connected" }));
        });

        plan.sc = "in";
      } else {
        /* Remote outside traffic */
        stage("SYN");
        hop("l", "r", [LAP, RL, PRI, SRV, "64", "TCP SYN"], "SYN");

        stage("NAT · TTL 63");
        ev(() => {
          addMemRow("nat", ["192.168.1.10:51514", "198.51.100.4:40001"]);
          setNodeStatuses((prev) => ({ ...prev, r: "NAT applied" }));
        });
        t += 1500;

        leg("r", "c", [RW, "ISP router’s MAC", PUB, SRV, "63", "TCP SYN"], "", "SYN");

        stage("8 more hops · TTL 55");
        t += 1000;
        leg("c", "s", ["last router’s MAC", "server’s MAC", PUB, SRV, "55", "TCP SYN"], "", "SYN");

        plan.tr.push({ t, txt: "Server sees 198.51.100.4:40001" });
        ev(() => {
          setNodeStatuses((prev) => ({ ...prev, s: "sees the router" }));
          if (userPred === "pub") {
            award(3);
          }
        });
        t += 1800;

        stage("SYN-ACK");
        leg("s", "c", ["server’s MAC", "last router’s MAC", SRV, PUB, "64", "TCP SYN-ACK"], "", "SYN-ACK");
        leg("c", "r", ["ISP router’s MAC", RW, SRV, PUB, "56", "TCP SYN-ACK"], "", "SYN-ACK");
        ev(() => setNodeStatuses((prev) => ({ ...prev, r: "NAT reversed" })));
        t += 1300;

        hop("r", "l", [RL, LAP, SRV, PRI, "55", "TCP SYN-ACK"], "SYN-ACK");
        t += 400;

        stage("ACK");
        hop("l", "r", [LAP, RL, PRI, SRV, "64", "TCP ACK"], "ACK");
        t += 600;
        leg("r", "c", [RW, "ISP router’s MAC", PUB, SRV, "63", "TCP ACK"], "", "ACK");
        leg("c", "s", ["last router’s MAC", "server’s MAC", PUB, SRV, "55", "TCP ACK"], "", "ACK");

        ev(() => {
          setNodeStatuses((prev) => ({
            ...prev,
            l: "connected",
            s: "connected to 198.51.100.4",
          }));
        });

        plan.sc = warm ? "outw" : "out";
      }

      plan.tEnd = t + 700;
      return plan;
    },
    [award]
  );

  /* Start or re-start simulation loop */
  const startSimulation = useCallback(
    (demoMode: boolean) => {
      if (animFrameRef.current) {
        cancelAnimationFrame(animFrameRef.current);
      }

      setIsDemo(demoMode);
      isDemoRef.current = demoMode;
      isPausedRef.current = false;
      setIsPaused(false);
      setIsPlaying(true);
      firedEventsRef.current.clear();
      setNodeStatuses({});
      setActivePacketToken(null);
      setActiveLinks(new Set());
      setActiveInspector({ f: null, prev: null, label: "READY" });

      const plan = buildPlan(dest, cache, pred);
      planRef.current = plan;
      setMemState(plan.initMem);

      const startTime = clock.now();
      simStartTimeRef.current = startTime;
      pausedTimeRef.current = 0;

      const SPEED = 0.8;

      const frameLoop = () => {
        if (!planRef.current) return;
        const nowMs = clock.now();
        const effectiveElapsed = (nowMs - simStartTimeRef.current - pausedTimeRef.current) * SPEED;
        setCurrentSimTime(effectiveElapsed);

        /* Trigger timed events */
        plan.ev.forEach((evItem, idx) => {
          if (effectiveElapsed >= evItem.t && !firedEventsRef.current.has(idx)) {
            firedEventsRef.current.add(idx);
            evItem.fn();
          }
        });

        /* Active Packet Animation & Links */
        let currentLeg: SimLeg | null = null;
        const liveSet = new Set<string>();

        for (const leg of plan.legs) {
          if (effectiveElapsed >= leg.t0 && effectiveElapsed < leg.t1) {
            currentLeg = leg;
            const progress = (effectiveElapsed - leg.t0) / (leg.t1 - leg.t0);
            const curX = leg.x0 + (leg.x1 - leg.x0) * progress;
            const curY = leg.y0 + (leg.y1 - leg.y0) * progress;
            const width = Math.max(34, leg.pl.length * 7.2 + 16);

            setActivePacketToken({
              x: curX,
              y: curY,
              label: leg.pl,
              cls: leg.cls,
              w: width,
            });

            liveSet.add(leg.k);
            liveSet.add(`${leg.b}|${leg.a}`);
            break;
          }
        }

        if (!currentLeg) setActivePacketToken(null);
        setActiveLinks(liveSet);

        /* Update inspector from active leg */
        if (currentLeg) {
          const prevLeg = currentLeg.i > 0 ? plan.legs[currentLeg.i - 1] : null;
          setActiveInspector({
            f: currentLeg.f,
            prev: prevLeg ? prevLeg.f : null,
            label: currentLeg.lab.toUpperCase(),
          });
        }

        /* Update connection trail */
        const visibleTrail = plan.tr.filter((x) => effectiveElapsed >= x.t);
        setTrail(visibleTrail);

        /* End check */
        if (effectiveElapsed >= plan.tEnd) {
          if (!isDemoRef.current) {
            const s = plan.sc;
            if (s === "in") award(0);
            if (s === "out" || s === "outw") award(1);
            if (s === "outw") award(2);

            setIsPlaying(false);
            setIsPaused(false);
            isPausedRef.current = false;
          }

          if (isDemoRef.current) {
            setTimeout(() => {
              if (isDemoRef.current && planRef.current === plan) startSimulation(true);
            }, 600);
            return;
          }
          return;
        }

        if (!isPausedRef.current) {
          animFrameRef.current = clock.frame(frameLoop);
        }
      };

      animFrameRef.current = clock.frame(frameLoop);
    },
    [dest, cache, pred, buildPlan, award]
  );

  /* Play / Pause toggle */
  const togglePlayPause = () => {
    if (isPlaying) {
      isPausedRef.current = true;
      setIsPaused(true);
      setIsPlaying(false);
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    } else if (isPaused && planRef.current) {
      isPausedRef.current = false;
      setIsPaused(false);
      setIsPlaying(true);

      const resumeStart = clock.now();
      const SPEED = 0.8;
      const plan = planRef.current;
      if (!plan) return;

      const resumeLoop = () => {
        const nowMs = clock.now();
        const effectiveElapsed = currentSimTime + (nowMs - resumeStart) * SPEED;
        setCurrentSimTime(effectiveElapsed);

        plan.ev.forEach((evItem, idx) => {
          if (effectiveElapsed >= evItem.t && !firedEventsRef.current.has(idx)) {
            firedEventsRef.current.add(idx);
            evItem.fn();
          }
        });

        let currentLeg: SimLeg | null = null;
        const liveSet = new Set<string>();

        for (const leg of plan.legs) {
          if (effectiveElapsed >= leg.t0 && effectiveElapsed < leg.t1) {
            currentLeg = leg;
            const progress = (effectiveElapsed - leg.t0) / (leg.t1 - leg.t0);
            const curX = leg.x0 + (leg.x1 - leg.x0) * progress;
            const curY = leg.y0 + (leg.y1 - leg.y0) * progress;
            const width = Math.max(34, leg.pl.length * 7.2 + 16);

            setActivePacketToken({
              x: curX,
              y: curY,
              label: leg.pl,
              cls: leg.cls,
              w: width,
            });

            liveSet.add(leg.k);
            liveSet.add(`${leg.b}|${leg.a}`);
            break;
          }
        }

        if (!currentLeg) setActivePacketToken(null);
        setActiveLinks(liveSet);

        if (currentLeg) {
          const prevLeg = currentLeg.i > 0 ? plan.legs[currentLeg.i - 1] : null;
          setActiveInspector({
            f: currentLeg.f,
            prev: prevLeg ? prevLeg.f : null,
            label: currentLeg.lab.toUpperCase(),
          });
        }

        const visibleTrail = plan.tr.filter((x) => effectiveElapsed >= x.t);
        setTrail(visibleTrail);

        if (effectiveElapsed >= plan.tEnd) {
          if (!isDemoRef.current) {
            const s = plan.sc;
            if (s === "in") award(0);
            if (s === "out" || s === "outw") award(1);
            if (s === "outw") award(2);

            setIsPlaying(false);
            setIsPaused(false);
            isPausedRef.current = false;
          }
          return;
        }

        if (!isPausedRef.current) {
          animFrameRef.current = clock.frame(resumeLoop);
        }
      };

      animFrameRef.current = clock.frame(resumeLoop);
    } else {
      setIsPaused(false);
      isPausedRef.current = false;
      startSimulation(false);
    }
  };

  /* Initialize auto-preview on parameter changes */
  const latestRun = useRef(startSimulation);
  useEffect(() => { latestRun.current = startSimulation; }, [startSimulation]);
  const initialOptions = useRef([dest, cache, pred].join("|"));
  const hasInteracted = useRef(false);
  useEffect(() => {
    if ([dest, cache, pred].join("|") !== initialOptions.current) hasInteracted.current = true;
    latestRun.current(!hasInteracted.current);
    return () => {
      isDemoRef.current = false;
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    };
  }, [dest, cache, pred]);

  /* Derived states */
  const allTasksDone = done.every(Boolean);
  const firstUnfinished = done.findIndex((d) => !d);
  const currentTip = allTasksDone ? "All four tasks done. Continue to the game." : TIPS[firstUnfinished];

  const continueHref = stageHref({ id: topicId }, "game");

  /* Static link pairs */
  const linksList = useMemo(
    () => [
      ["l", "w"],
      ["p", "w"],
      ["w", "r"],
      ["r", "c"],
      ["c", "s"],
    ],
    []
  );

  return (
    <div className="vz74">
      {/* 1. Header with StepTracker (Master 1.1 / 2.1 Pattern) */}
      <StepTracker
        current="visualize"
        topicSlug={topicId}
        progressPct={40}
        label={tracker.label}
        exitHref={tracker.exitHref}
        xp={tracker.xp}
      />

      {/* 2. Main Two-Column Stage Layout */}
      <main className="vz74-main">
        {/* Left Column: Visualizer Stage */}
        <section className="vz74-stage">
          <div className="vz74-top">
            <div className="vz74-kicker">
              <i />
              Visualization · Topic 7.4
            </div>
            <h1>Inside or outside? Follow the connection</h1>
            <p>
              Choose where the laptop connects. Follow the subnet check, the ARP lookup, the switch, the router’s NAT
              and the TCP handshake, and watch what each device learns along the way.
            </p>
          </div>

          <div className="vz74-sim">
            {/* Top Toolbar Bar */}
            <div className="vz74-canvas-bar">
              <span className="network-ready">
                <i />
                {isPlaying ? "Ready" : isPaused ? "PAUSED" : "READY"}
              </span>

              <div className="vz74-tools">
                <button type="button" className="network-viz-secondary" onClick={() => startSimulation(false)}>Replay</button>
                <button type="button" className="network-viz-primary" onClick={() => startSimulation(false)}>Send</button>
              </div>

              <div className="vz74-pill mono">
                {dest === "out" ? "WEB SERVER · OUTSIDE" : "COLLEAGUE’S PC · INSIDE"} · CACHES{" "}
                {cache === "full" ? "FILLED" : "EMPTY"}
              </div>
            </div>

            {/* Interactive Control Bar */}
            <div className="vz74-controlbar">
              <div className="vz74-controlgroup">
                <span className="vz74-lb">CONNECT TO</span>
                <div className="vz74-chips">
                  <button
                    type="button"
                    className={`vz74-chip ${dest === "in" ? "on" : ""}`}
                    style={{ "--c": "#13c99a" } as React.CSSProperties}
                    onClick={() => setDest("in")}
                  >
                    <i />
                    Colleague’s PC · inside
                  </button>
                  <button
                    type="button"
                    className={`vz74-chip ${dest === "out" ? "on" : ""}`}
                    style={{ "--c": "#1764ed" } as React.CSSProperties}
                    onClick={() => setDest("out")}
                  >
                    <i />
                    Web server · outside
                  </button>
                </div>
              </div>

              <div className="vz74-controlgroup">
                <span className="vz74-lb">ARP CACHE AND SWITCH TABLE</span>
                <div className="vz74-chips">
                  <button
                    type="button"
                    className={`vz74-chip ${cache === "empty" ? "on" : ""}`}
                    style={{ "--c": "#94a3b8" } as React.CSSProperties}
                    onClick={() => setCache("empty")}
                  >
                    <i />
                    Empty
                  </button>
                  <button
                    type="button"
                    className={`vz74-chip ${cache === "full" ? "on" : ""}`}
                    style={{ "--c": "#f0b84a" } as React.CSSProperties}
                    onClick={() => setCache("full")}
                  >
                    <i />
                    Filled
                  </button>
                </div>
              </div>

              {dest === "out" && (
                <div className="vz74-controlgroup">
                  <span className="vz74-lb">PREDICT: THE SERVER SEES THE SOURCE AS</span>
                  <div className="vz74-chips">
                    <button
                      type="button"
                      className={`vz74-chip ${pred === "priv" ? "on" : ""}`}
                      onClick={() => setPred(pred === "priv" ? null : "priv")}
                    >
                      192.168.1.10 : 51514
                    </button>
                    <button
                      type="button"
                      className={`vz74-chip ${pred === "pub" ? "on" : ""}`}
                      onClick={() => setPred(pred === "pub" ? null : "pub")}
                    >
                      198.51.100.4 : 40001
                    </button>
                    <button
                      type="button"
                      className={`vz74-chip ${pred === "gw" ? "on" : ""}`}
                      onClick={() => setPred(pred === "gw" ? null : "gw")}
                    >
                      192.168.1.1 : 443
                    </button>
                  </div>
                </div>
              )}
              <SpeedControl clock={clock} />
            </div>

            {/* Network SVG Topology Map */}
            <div className="vz74-netwrap">
              <svg
                id="vz74-map"
                viewBox="0 0 960 420"
                role="img"
                aria-label="A laptop and a colleague’s PC on an office network, joined by a switch to a router, the internet and a web server"
              >
                {/* LAN Boundary */}
                <rect className="lan" x={8} y={18} width={277} height={394} rx={16} />
                <text className="lanl" x={22} y={38}>
                  OFFICE LAN · 192.168.1.0/24
                </text>

                {/* Connection Links */}
                <g id="vz74-links">
                  {linksList.map(([a, b]) => {
                    const isLive = activeLinks.has(`${a}|${b}`);
                    return (
                      <line
                        key={`${a}|${b}`}
                        className={`lk ${isLive ? "on" : ""}`}
                        x1={P[a][0]}
                        y1={P[a][1]}
                        x2={P[b][0]}
                        y2={P[b][1]}
                      />
                    );
                  })}
                </g>

                {/* Nodes */}
                <g id="vz74-nodes">
                  {Object.keys(NM).map((id) => {
                    const n = NM[id];
                    const pos = P[id];
                    const out = dest === "out";
                    const isIdle = !out && (id === "c" || id === "s");
                    const st = nodeStatuses[id] || "";

                    return (
                      <g
                        key={id}
                        className={`nd ${n.cls} ${isIdle ? "idle" : ""}`}
                        transform={`translate(${pos[0]} ${pos[1]}) scale(1.05)`}
                      >
                        <circle className="body" r={22} />
                        <g transform="scale(0.85)">{n.ic === "c" && (
                          <>
                            <rect className="ic" x="-11" y="-9" width="22" height="14" rx="2" />
                            <path className="ic" d="M-15 8h30" />
                          </>
                        )}
                        {n.ic === "s" && (
                          <>
                            <rect className="ic" x="-10" y="-11" width="20" height="9" rx="2" />
                            <rect className="ic" x="-10" y="2" width="20" height="9" rx="2" />
                            <path className="ic" d="M-5-6.5h.1M-5 6.5h.1" />
                          </>
                        )}
                        {n.ic === "r" && (
                          <>
                            <rect className="ic" x="-11" y="-4" width="22" height="9" rx="2" />
                            <path className="ic" d="M-6-8l-3 4M6 9l3-4M-6-8l3 0M6 9l-3 0" />
                          </>
                        )}
                        {n.ic === "w" && (
                          <>
                            <rect className="ic" x="-12" y="-5" width="24" height="10" rx="2" />
                            <path className="ic" d="M-7 0h.1M-2 0h.1M3 0h.1M8 0h.1" />
                          </>
                        )}
                        {n.ic === "cl" && (
                          <path
                            className="ic"
                            d="M-12 7h22a6 6 0 0 0 0-12 8 8 0 0 0-15-2 6 6 0 0 0-7 14z"
                          />
                        )}</g>
                        <text className="nname" y={40}>
                          {n.name}
                        </text>
                        <text className="naddr" y={54}>
                          {n.addr}
                        </text>
                        <text className="nst" y={68}>
                          {st}
                        </text>
                      </g>
                    );
                  })}
                </g>

                {/* Animated Flying Packet Token */}
                {activePacketToken && (
                  <g
                    id="vz74-token"
                    className={`pk ${activePacketToken.cls}`}
                    transform={`translate(${activePacketToken.x.toFixed(1)}, ${activePacketToken.y.toFixed(1)})`}
                  >
                    <rect
                      x={-activePacketToken.w / 2}
                      y={-11}
                      width={activePacketToken.w}
                      height={22}
                      rx={6}
                    />
                    <text y={1}>{activePacketToken.label}</text>
                  </g>
                )}
              </svg>
            </div>

            {/* Protocol Legend */}
            <div className="vz74-legend" aria-hidden="true">
              <span>
                <i style={{ background: "#eef6ff", borderColor: "#8cbaff", borderStyle: "dashed" }} />
                ARP message
              </span>
              <span>
                <i style={{ background: "#fff1bd", borderColor: "#f3b72e" }} />
                TCP segment
              </span>
            </div>

            {/* Connection Trail */}
            <div className="vz74-cap">THE CONNECTION, STEP BY STEP</div>
            <div className="vz74-trail">
              {trail.length > 0 ? (
                trail.map((step, idx) => (
                  <React.Fragment key={idx}>
                    {idx > 0 && <span className="vz74-arw">→</span>}
                    <span className="vz74-tc ok">{step.txt}</span>
                  </React.Fragment>
                ))
              ) : (
                <span className="vz74-tc">Press Send to follow the connection.</span>
              )}
            </div>

            {/* 4 Step Tasks Cards with Standard step-ic Icons */}
            <div className="vz74-stepsrow">
              <div className={`vz74-st ${done[0] ? "d" : ""}`}>
                <span className="vz74-step-ic">
                  <Icon name={done[0] ? "ic-check" : "ic-radar"} size={14} />
                </span>
                <div>
                  <b>1. Stay inside</b>
                  <span>Connect to the colleague’s PC. See which devices are used.</span>
                </div>
              </div>
              <div className={`vz74-st ${done[1] ? "d" : ""}`}>
                <span className="vz74-step-ic">
                  <Icon name={done[1] ? "ic-check" : "ic-radar"} size={14} />
                </span>
                <div>
                  <b>2. Go outside</b>
                  <span>Connect to the web server. Watch the gateway, NAT and TTL.</span>
                </div>
              </div>
              <div className={`vz74-st ${done[2] ? "d" : ""}`}>
                <span className="vz74-step-ic">
                  <Icon name={done[2] ? "ic-check" : "ic-radar"} size={14} />
                </span>
                <div>
                  <b>3. Reuse what was learned</b>
                  <span>Fill the caches, then connect outside. ARP is skipped.</span>
                </div>
              </div>
              <div className={`vz74-st ${done[3] ? "d" : ""}`}>
                <span className="vz74-step-ic">
                  <Icon name={done[3] ? "ic-check" : "ic-radar"} size={14} />
                </span>
                <div>
                  <b>4. Predict the server’s view</b>
                  <span>Pick the source address the server sees, then send.</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Right Column: Sidebar */}
        <aside className="vz74-side">
          {/* Packet Inspector Card */}
          <section className="vz74-sidecard">
            <div className="vz74-sidehead">
              <b>PACKET INSPECTOR</b>
              <span className="vz74-hop">{activeInspector.label}</span>
            </div>
            <div className="vz74-hdr">
              {[
                { label: "SOURCE MAC", idx: 0, w2: false },
                { label: "DESTINATION MAC", idx: 1, w2: false },
                { label: "SOURCE IP : PORT", idx: 2, w2: false },
                { label: "DESTINATION IP : PORT", idx: 3, w2: false },
                { label: "TTL", idx: 4, w2: false },
                { label: "CARRYING", idx: 5, w2: false },
              ].map((item) => {
                const val = activeInspector.f ? activeInspector.f[item.idx] : "–";
                const prevVal = activeInspector.prev ? activeInspector.prev[item.idx] : null;
                const isChanged = activeInspector.f && prevVal !== null && prevVal !== val;
                return (
                  <div
                    key={item.label}
                    className={`vz74-hc ${item.w2 ? "w2" : ""} ${isChanged ? "chg" : ""}`}
                  >
                    <span>{item.label}</span>
                    <b>{val}</b>
                  </div>
                );
              })}
            </div>
          </section>

          {/* What Each Device Learned Card */}
          <section className="vz74-sidecard">
            <div className="vz74-sidehead">
              <b>WHAT EACH DEVICE LEARNED</b>
            </div>
            <div className="vz74-mt">
              <b>LAPTOP · ARP CACHE</b>
              {memState.arp.length > 0 ? (
                memState.arp.map((row, idx) => (
                  <div key={idx} className="vz74-mr">
                    <span>{row[0]}</span>
                    <i>→</i>
                    <span>{row[1]}</span>
                  </div>
                ))
              ) : (
                <div className="vz74-mr em">empty</div>
              )}
            </div>

            <div className="vz74-mt">
              <b>SWITCH · MAC TABLE</b>
              {memState.mac.length > 0 ? (
                memState.mac.map((row, idx) => (
                  <div key={idx} className="vz74-mr">
                    <span>{row[0]}</span>
                    <i>→</i>
                    <span>{row[1]}</span>
                  </div>
                ))
              ) : (
                <div className="vz74-mr em">empty</div>
              )}
            </div>

            <div className="vz74-mt">
              <b>ROUTER · NAT TABLE</b>
              {memState.nat.length > 0 ? (
                memState.nat.map((row, idx) => (
                  <div key={idx} className="vz74-mr">
                    <span>{row[0]}</span>
                    <i>↔</i>
                    <span>{row[1]}</span>
                  </div>
                ))
              ) : (
                <div className="vz74-mr em">empty</div>
              )}
            </div>
          </section>

          {/* Tip Card */}
          <section className="vz74-sidecard vz74-tipc">
            <div className="vz74-sidehead">
              <b>TIP</b>
              <Icon name="ic-bulb" size={15} style={{ stroke: "#078fca" }} />
            </div>
            <p>{currentTip}</p>
          </section>
          <SimulationLog event={activeInspector.label} stableVisibility />
        </aside>
      </main>

      {/* 3. Footer Bar with Back and StageContinue (Exact Match to 1.1 / 2.1 Standard) */}
      <footer className="vz74-foot">
        <Link href={stageHref({ id: topicId }, "concept")} className="vz74-back">
          <Icon name="ic-arrow-l" size={14} style={{ stroke: "currentColor" }} />
          Back to Concept
        </Link>
        <StageContinue
          topicId={topicId}
          stage="visualize"
          href={continueHref}
          style={{
            background: "linear-gradient(120deg,#1d4ed8,#38bdf8)",
            color: "#fff",
            cursor: "pointer",
          }}
          disabled={!allTasksDone}
        >
          Continue to Game
          <Icon name="ic-arrow" size={15} style={{ stroke: "#fff" }} />
        </StageContinue>
      </footer>
    </div>
  );
}

export default VisualizeScreen74;
