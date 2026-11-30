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
import "./visualize92.css";

/* ==========================================================================
   Networking 9.2: "Who can read this packet?"
   VPNs, Full vs Split Tunnel, Packet Wrapping & Encryption
   ========================================================================== */

const SPEED = 0.9;
const LEG = 800;

const P: Record<string, [number, number]> = {
  l: [110, 210],
  c: [290, 210],
  v: [540, 120],
  w: [720, 320],
  i: [840, 120],
};

const IC_NODES: Record<string, React.ReactNode> = {
  c: (
    <>
      <rect className="ic" x="-11" y="-9" width="22" height="14" rx="2" fill="none" strokeWidth={2} />
      <path className="ic" d="M-15 8h30" fill="none" strokeWidth={2} />
    </>
  ),
  w: (
    <>
      <path className="ic" d="M-12-2q12-12 24 0M-7 3q7-7 14 0" fill="none" strokeWidth={2} />
      <circle className="ic" cx="0" cy="8" r="1" fill="none" strokeWidth={2} />
    </>
  ),
  s: (
    <>
      <rect className="ic" x="-11" y="-11" width="22" height="9" rx="2" fill="none" strokeWidth={2} />
      <rect className="ic" x="-11" y="2" width="22" height="9" rx="2" fill="none" strokeWidth={2} />
      <path className="ic" d="M-6-6.5h.01M-6 6.5h.01" fill="none" strokeWidth={2} />
    </>
  ),
  k: (
    <>
      <rect className="ic" x="-9" y="-2" width="18" height="12" rx="2" fill="none" strokeWidth={2} />
      <path className="ic" d="M-5-2v-4a5 5 0 0 1 10 0v4" fill="none" strokeWidth={2} />
    </>
  ),
};

const NM: Record<string, [string, string, string, string]> = {
  l: ["Laptop", "192.168.50.23", "s", "c"],
  c: ["Café Wi-Fi", "router", "w", "w"],
  v: ["VPN server", "203.0.113.10 · edge", "r", "k"],
  w: ["Old website", "192.0.2.80", "w", "s"],
  i: ["Intranet", "10.20.0.15", "r", "s"],
};

const DD = {
  web: { ip: "192.0.2.80", p: 80, app: "POST /login  user=alex  pass=Summer2026" },
  intr: { ip: "10.20.0.15", p: 443, app: "TLS data (encrypted by HTTPS)" },
};

const VN = {
  off: "VPN OFF",
  full: "FULL TUNNEL",
  split: "SPLIT TUNNEL",
};

const TIPS = [
  "Choose Old website, switch the VPN Off and press Start. Watch what the café can read.",
  "Choose Company intranet, switch the VPN Off and press Start.",
  "Choose Old website, pick Full tunnel and press Start.",
  "Choose Old website, pick Split tunnel, predict where the request goes, then press Start.",
  "Choose Company intranet, pick any tunnel and press Start.",
];

export function VisualizeScreen92({ topicId = "9-2", tracker, continueHref }: TopicScreenProps) {
  const clock = usePlaybackClock();
  const [dest, setDest] = useState<"web" | "intr">("web");
  const [vpn, setVpn] = useState<"off" | "full" | "split">("off");
  const [pred, setPred] = useState<"y" | "n" | null>(null);

  const [done, setDone] = useState<boolean[]>([false, false, false, false, false]);
  const [isRunning, setIsRunning] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [simTime, setSimTime] = useState(0);

  // Active inspector / simulation display
  const [activeHop, setActiveHop] = useState("READY");
  const [capHtml, setCapHtml] = useState('<span class="c"># waiting for traffic…</span>');
  const [trailSteps, setTrailSteps] = useState<string[]>([]);
  const [knowledge, setKnowledge] = useState<Record<string, [string, number | string]>>({});

  const animFrameRef = useRef<number | null>(null);
  const lastWallTimeRef = useRef<number>(0);
  const simTimeRef = useRef<number>(0);
  const isPausedRef = useRef<boolean>(false);
  const isRunningRef = useRef<boolean>(false);

  isPausedRef.current = isPaused;
  isRunningRef.current = isRunning;
  simTimeRef.current = simTime;

  const usesTun = useCallback(() => {
    return vpn === "full" || (vpn === "split" && dest === "intr");
  }, [vpn, dest]);

  // Build simulation steps
  const simPlan = useMemo(() => {
    const Dd = DD[dest];
    const web = dest === "web";
    const tun = vpn === "full" || (vpn === "split" && dest === "intr");
    let t = 0;
    const S: any[] = [];
    const cr: number[] = [];
    let outMsg: [string, string, string] = ["", "", ""];

    function add(o: any) {
      o.t0 = t;
      o.len = o.chk ? 1700 : LEG + 250 + (o.ext || 0);
      t += o.len;
      S.push(o);
      return o;
    }

    const leak = `<b class="r">${Dd.app}</b>`;

    if (vpn !== "off") {
      const RT =
        vpn === "split"
          ? "10.20.0.0/16 via 10.8.0.1 dev tun0\n0.0.0.0/0 via 192.168.50.1 dev wlan0"
          : "203.0.113.10/32 via 192.168.50.1 dev wlan0\n0.0.0.0/0 via 10.8.0.1 dev tun0";
      const MT = tun
        ? vpn === "split"
          ? "10.20.0.0/16, into the tunnel"
          : "0.0.0.0/0, into the tunnel"
        : "0.0.0.0/0, straight to the café";

      const pl =
        vpn === "split" && web && pred
          ? `You predicted the request goes ${pred === "y" ? "through the tunnel" : "straight to the café router"
          }: ${pred === "n" ? "correct. " : "not quite. "}`
          : "";

      add({
        n: "ROUTE",
        t: "The routing table picks the path",
        b:
          pl +
          (tun
            ? vpn === "full"
              ? "In a full tunnel the default route points into the tunnel, so everything goes through it. One more specific route sends the tunnel’s own wrapped packets to the café router, or they would loop back into the tunnel."
              : "Both routes match 10.20.0.15, and the most specific one wins: 10.20.0.0/16 points into the tunnel."
            : "In a split tunnel only company networks use the tunnel. This website matches only the default route, which still points at the café router, so the most specific match sends it straight out."),
        chk: 1,
        st: ["l", tun ? "tunnel · 10.8.0.6" : "café Wi-Fi only"],
        c:
          `<span class="c"># routing table on the laptop</span>\n` +
          RT +
          `\n<span class="c">← most specific match for ${Dd.ip}: ${MT}</span>` +
          (vpn === "full" ? `\n<span class="c"># line 1 keeps the wrapped packets out of the tunnel</span>` : ""),
      });
    }

    if (!tun) {
      add({
        n: "SEND",
        t: web ? "The laptop sends the request" : "The laptop sends the request over HTTPS",
        b: web
          ? "The request leaves the laptop as it is. Anyone running the café network can read each packet, and on open Wi-Fi so can other customers nearby."
          : "The request is encrypted by HTTPS, but the café network can still see where it is going, and usually the site’s name too, from DNS lookups and the start of the TLS handshake.",
        legs: [["l", "c", web ? "HTTP POST" : "HTTPS", web ? "" : "enc"]],
        fw: 0,
        c:
          `<span class="c"># what the café network sees</span>\n` +
          `IP 192.168.50.23 → ${Dd.ip}\n` +
          `TCP 51514 → ${Dd.p}\n` +
          (web ? leak : "TLS data 17 03 03 … (encrypted)"),
        k: {
          cafe: web ? ["can read the password", 1] : ["sees the address and name, not the content", ""],
        },
      });

      if (web) {
        add({
          n: "FORWARD",
          t: "The café passes it on",
          b: "The café router swaps the laptop’s private address for the café’s public one and forwards the request. The website receives the login.",
          legs: [["c", "w", "HTTP POST", ""]],
          c: `<span class="c"># after the café router</span>\nIP 198.51.100.77 → 192.0.2.80\n${leak}`,
          k: { dst: ["receives the login, as intended", ""] },
          st: ["w", "received"],
        });

        outMsg =
          vpn === "off"
            ? [
              "The café can read the password",
              "Without a VPN, whoever runs the café network can see where the request goes and, because this site uses plain HTTP, the password too. HTTPS would hide the content.",
              "warn",
            ]
            : [
              "Split tunnel: straight to the café",
              "Only company networks use the tunnel, so this request left directly and the café can read the password again, and its DNS lookups also go through the café. A split tunnel also lets this traffic bypass company monitoring.",
              "warn",
            ];

        if (vpn === "off") cr.push(0);
        else if (pred) cr.push(3);
      } else {
        add({
          n: "DEAD END",
          t: "The request goes nowhere",
          b: "The café router has a default route, so it forwards the packet toward its internet provider. No router on the internet carries traffic for private addresses, so it is dropped there and the request times out. (In practice the intranet’s name would usually not even resolve outside the company.)",
          chk: 1,
          st: ["c", "forwarded, then dropped"],
          c:
            `<span class="c"># café router</span>\n0.0.0.0/0 → internet provider: forwarded\n` +
            `<span class="c"># first router on the internet</span>\n<b class="r">dropped: 10.20.0.15 is a private address</b>\n` +
            `<span class="c"># laptop</span>\nrequest timed out`,
          k: { dst: ["never reached", 1] },
        });

        outMsg = [
          "Intranet unreachable",
          "10.20.0.15 is a private address on the company network, so nothing on the internet routes to it, and its name resolves only through the company’s DNS. A VPN is how staff outside the office reach it.",
          "warn",
        ];
        cr.push(1);
      }
    } else {
      add({
        n: "WRAP",
        t: "The VPN client wraps the packet",
        b: "The client encrypts the whole packet and makes it the contents of a new outer packet addressed to the VPN server.",
        chk: 1,
        c:
          `<span class="c"># inner packet, before wrapping</span>\n10.8.0.6 → ${Dd.ip} : ${Dd.p}\n` +
          (web ? leak : Dd.app) +
          `\n<span class="c"># becomes the contents of</span>\nouter 192.168.50.23 → 203.0.113.10 · UDP 1194`,
      });

      add({
        n: "TUNNEL",
        t: "The wrapped packet crosses the café",
        b: "The café network sees only a packet from the laptop to a VPN server. The real destination, port and content are inside the wrapper, and so are DNS lookups. The café can still see that a VPN is in use, when, and how much data moves.",
        legs: [
          ["l", "c", "Wrapped packet", "enc"],
          ["c", "v", "Wrapped packet", "enc", LEG],
        ],
        ext: LEG,
        c:
          `<span class="c"># what the café network sees</span>\nouter IP 192.168.50.23 → 203.0.113.10\nouter UDP 51000 → 1194\n` +
          `🔒 inner packet: unreadable here\n<span class="c"># still visible: VPN in use, timing, size</span>`,
        k: { cafe: ["sees only the tunnel", ""] },
      });

      add({
        n: "UNWRAP",
        t: "The VPN server unwraps it",
        b: web
          ? "The VPN server removes the outer packet and decrypts the inner one. Because this site uses plain HTTP, the VPN server can now read the password."
          : "The VPN server removes the outer packet and decrypts the inner one. It sees the destination, but HTTPS still protects the content from end to end.",
        chk: 1,
        c: `<span class="c"># at the VPN server</span>\n10.8.0.6 → ${Dd.ip} : ${Dd.p}\n` + (web ? leak : "TLS data (encrypted)"),
        k: {
          vpn: web ? ["can read the password", 1] : ["sees the address, not the content", ""],
        },
      });

      add({
        n: "DELIVER",
        t: web ? "The VPN server sends it to the website" : "The VPN server delivers it to the intranet",
        b: web
          ? "The VPN server swaps the tunnel address for its own public one (NAT) and sends the packet on, so the website sees 203.0.113.10, not the café. But from here on, plain HTTP is readable by every network on the way."
          : "The VPN server routes the packet onto the company network, so the intranet treats the laptop as if it were in the office.",
        legs: [["v", web ? "w" : "i", web ? "HTTP POST" : "HTTPS", web ? "" : "enc"]],
        c: web
          ? `<span class="c"># leaving the VPN server</span>\nIP 203.0.113.10 → 192.0.2.80\n${leak}`
          : `<span class="c"># company network</span>\nIP 10.8.0.6 → 10.20.0.15 : 443\nTLS data (encrypted)`,
        k: {
          dst: web ? ["gets the login from 203.0.113.10", ""] : ["reads the request, as intended", ""],
        },
        st: [web ? "w" : "i", "received"],
      });

      outMsg = web
        ? [
          "The café sees only the tunnel, the VPN server sees all",
          "The tunnel hid the destination and content from the café. But the site uses plain HTTP, so the VPN server can read the password, and so can every network after it. A VPN moves the point where traffic can be read. It does not remove it.",
          "warn",
        ]
        : [
          "Intranet reached",
          "The tunnel hid the destination from the café, and the VPN server carried the packet onto the company network. HTTPS still protects the content from end to end.",
          "",
        ];
      cr.push(web ? 2 : 4);
    }

    return { steps: S, tEnd: t, out: outMsg, credits: cr };
  }, [dest, vpn, pred]);

  // Reset simulation
  const resetSim = useCallback(() => {
    if (animFrameRef.current) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }
    setIsRunning(false);
    setIsPaused(false);
    setSimTime(0);
    setActiveHop("READY");
    setCapHtml('<span class="c"># waiting for traffic…</span>');
    setTrailSteps([]);
    setKnowledge({});
  }, []);

  // Play / Pause toggle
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
    setTrailSteps([]);
    setKnowledge({});
    lastWallTimeRef.current = clock.now();

    const loop = (wallNow: number) => {
      const delta = (wallNow - lastWallTimeRef.current) * SPEED;
      lastWallTimeRef.current = wallNow;

      if (!isPausedRef.current) {
        simTimeRef.current += delta;
        setSimTime(simTimeRef.current);
      }

      if (simTimeRef.current < simPlan.tEnd + 1500) {
        animFrameRef.current = clock.frame(loop);
      } else {
        // Complete run
        setIsRunning(false);
        setIsPaused(false);
        setDone((prev) => {
          const next = [...prev];
          simPlan.credits.forEach((c) => {
            next[c] = true;
          });
          return next;
        });
      }
    };

    animFrameRef.current = clock.frame(loop);
  }, [simPlan]);

  // Update visual state as simTime advances
  useEffect(() => {
    if (!isRunning && simTime === 0) return;

    let curStepIdx = 0;
    while (
      curStepIdx + 1 < simPlan.steps.length &&
      simTime >= simPlan.steps[curStepIdx + 1].t0
    ) {
      curStepIdx++;
    }

    const cur = simPlan.steps[curStepIdx];
    if (cur) {
      setActiveHop(cur.n);
      setCapHtml(cur.c);
      if (cur.k) {
        setKnowledge((k) => ({ ...k, ...cur.k }));
      }

      // Trail
      const trail: string[] = [];
      for (let i = 0; i <= curStepIdx; i++) {
        trail.push(simPlan.steps[i].n);
      }
      setTrailSteps(trail);
    }
  }, [simTime, isRunning, simPlan]);

  // Parent page event emission
  useEffect(() => {
    const allDone = done.every(Boolean);
    const m = {
      source: "cyberthulir-viz",
      topic: "9.2",
      type: allDone ? "complete" : "progress",
      tasks: done.slice(),
      xp: allDone ? 50 : done.filter(Boolean).length * 10,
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

  // Compute active moving packets
  const activePackets = useMemo(() => {
    if (!isRunning) return [];
    const pkts: Array<{
      key: string;
      x: number;
      y: number;
      lab: string;
      cls: string;
    }> = [];

    let curStepIdx = 0;
    while (
      curStepIdx + 1 < simPlan.steps.length &&
      simTime >= simPlan.steps[curStepIdx + 1].t0
    ) {
      curStepIdx++;
    }

    const cur = simPlan.steps[curStepIdx];
    if (cur && cur.legs) {
      const f = simTime - cur.t0;
      cur.legs.forEach((Lg: any, k: number) => {
        const g = f - (Lg[4] || 0);
        if (g >= 0 && g < LEG) {
          const ratio = g / LEG;
          const A = P[Lg[0]];
          const B = P[Lg[1]];
          const x = A[0] + (B[0] - A[0]) * ratio;
          const y = A[1] + (B[1] - A[1]) * ratio;
          pkts.push({
            key: `${Lg[0]}-${Lg[1]}-${k}`,
            x,
            y,
            lab: Lg[2],
            cls: Lg[3],
          });
        }
      });
    }

    return pkts;
  }, [isRunning, simTime, simPlan]);

  // Active highlighted links
  const activeLinks = useMemo(() => {
    if (!isRunning) return {};
    const map: Record<string, boolean> = {};

    let curStepIdx = 0;
    while (
      curStepIdx + 1 < simPlan.steps.length &&
      simTime >= simPlan.steps[curStepIdx + 1].t0
    ) {
      curStepIdx++;
    }

    const cur = simPlan.steps[curStepIdx];
    if (cur && cur.legs) {
      const f = simTime - cur.t0;
      cur.legs.forEach((Lg: any) => {
        const g = f - (Lg[4] || 0);
        if (g >= 0 && g < LEG) {
          const k = [Lg[0], Lg[1]].sort().join("");
          map[k] = true;
        }
      });
    }
    return map;
  }, [isRunning, simTime, simPlan]);

  const allCompleted = done.every(Boolean);
  const firstUnfinished = done.indexOf(false);
  const tipText = allCompleted
    ? "All five tasks done. Continue to the next stage."
    : TIPS[firstUnfinished >= 0 ? firstUnfinished : 0];

  return (
    <div className="vz92">
      {/* Universal StepTracker Header */}
      <StepTracker
        current="visualize"
        topicSlug={topicId}
        label={tracker?.label || "NETWORKING · MODULE 09 · TOPIC 9.2"}
        exitHref={tracker?.exitHref || "/learn/modules/networking#module-9"}
        xp={tracker?.xp || 50}
      />

      <main className="vz92-main">
        {/* Left Column: Visualizer Stage */}
        <section className="vz92-stage">
          <div className="vz92-top">
            <div className="vz92-kicker">
              <i /> VISUALIZATION · TOPIC 9.2
            </div>
            <h1>Who can read this packet?</h1>
            <p>
              A laptop in a café sends a request. Turn the VPN on or off, choose a full or split tunnel,
              and follow the packet to see what the café network, the VPN server and the destination can each read.
            </p>
          </div>

          <div className="vz92-sim">
            {/* Canvas Top Bar */}
            <div className="vz92-topbar">
              <span className="network-ready">
                <i /> {isPaused ? "PAUSED" : isRunning ? "Ready" : "READY"}
              </span>

              <div className="vz92-tools">
                <button type="button" className="network-viz-secondary" onClick={startSim}>Replay</button>
                <button type="button" className="network-viz-primary" onClick={startSim}>Send</button>
              </div>

              <div className="vz92-pill">
                {VN[vpn]} · {dest === "web" ? "OLD WEBSITE" : "INTRANET"}
              </div>
            </div>

            {/* Scenario Controlbar */}
            <div className="vz92-controlbar">
              {/* Destination */}
              <div className="vz92-controlgroup">
                <span className="vz92-lb">REQUEST TO</span>
                <div className="vz92-chips">
                  {[
                    { k: "web", l: "Old website (HTTP)" },
                    { k: "intr", l: "Company intranet (HTTPS)" },
                  ].map((d) => (
                    <button
                      key={d.k}
                      type="button"
                      className={`vz92-chip ${dest === d.k ? "on" : ""}`}
                      onClick={() => {
                        setDest(d.k as any);
                        resetSim();
                      }}
                    >
                      {d.l}
                    </button>
                  ))}
                </div>
              </div>

              {/* VPN Mode */}
              <div className="vz92-controlgroup">
                <span className="vz92-lb">VPN</span>
                <div className="vz92-chips">
                  {[
                    { k: "off", l: "Off", c: "#e5484f" },
                    { k: "full", l: "Full tunnel", c: "#13c99a" },
                    { k: "split", l: "Split tunnel", c: "#f0b84a" },
                  ].map((v) => (
                    <button
                      key={v.k}
                      type="button"
                      className={`vz92-chip ${vpn === v.k ? "on" : ""}`}
                      style={{ "--c": v.c } as React.CSSProperties}
                      onClick={() => {
                        setVpn(v.k as any);
                        resetSim();
                      }}
                    >
                      <i />
                      {v.l}
                    </button>
                  ))}
                </div>
              </div>

              {/* Predict Split Tunnel (Only when split tunnel + web) */}
              {vpn === "split" && dest === "web" && (
                <div className="vz92-controlgroup">
                  <span className="vz92-lb">PREDICT: THE REQUEST GOES</span>
                  <div className="vz92-chips">
                    {[
                      { k: "y", l: "Through the tunnel" },
                      { k: "n", l: "Straight to the café router" },
                    ].map((p) => (
                      <button
                        key={p.k}
                        type="button"
                        className={`vz92-chip ${pred === p.k ? "on" : ""}`}
                        onClick={() => {
                          setPred(pred === p.k ? null : (p.k as any));
                          resetSim();
                        }}
                      >
                        {p.l}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <SpeedControl clock={clock} />
            </div>

            {/* SVG Network Map */}
            <div className="vz92-netwrap" tabIndex={0} role="region" aria-label="VPN Network Topology">
              <svg viewBox="0 0 960 420" role="img">
                {/* Zone Boundaries */}
                <g id="zones">
                  <rect className="lan" x={18} y={18} width={360} height={392} rx={16} fill="rgba(240, 246, 255, 0.35)" stroke="#cdd8ec" strokeDasharray="6 5" strokeWidth={1.6} />
                  <text className="lanl" x={38} y={40}>CAFÉ WI-FI</text>

                  <text className="lanl" x={420} y={400}>INTERNET</text>

                  <rect className="lan" x={450} y={18} width={492} height={200} rx={16} fill="rgba(240, 246, 255, 0.35)" stroke="#cdd8ec" strokeDasharray="6 5" strokeWidth={1.6} />
                  <text className="lanl" x={468} y={40}>COMPANY 10.20.0.0/16</text>
                </g>

                {/* Topology Links */}
                <g id="links">
                  {[
                    ["l", "c"],
                    ["c", "v"],
                    ["c", "w"],
                    ["v", "w"],
                    ["v", "i"],
                  ].map(([a, b]) => {
                    const k = [a, b].sort().join("");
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
                  {Object.entries(NM).map(([id, [name, addr, cls, icKey]]) => {
                    const p = P[id];
                    const dim =
                      (id === "v" && !usesTun()) ||
                      (id === "w" && dest === "intr") ||
                      (id === "i" && dest === "web");

                    return (
                      <g
                        key={id}
                        className={`nd ${cls}`}
                        transform={`translate(${p[0]} ${p[1]}) scale(1.05)`}
                        style={{ opacity: dim ? 0.35 : 1 }}
                      >
                        <circle className="body" r={22} fill="#fff" />
                        <g transform="scale(0.85)">{IC_NODES[icKey]}</g>
                        <text className="nname" y={40}>{name}</text>
                        <text className="naddr" y={54}>{addr}</text>
                      </g>
                    );
                  })}
                </g>

                {/* Traveling Packets */}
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
                </g>
              </svg>
            </div>

            {/* Legend */}
            <div className="vz92-legend" aria-hidden="true">
              <span>
                <i style={{ background: "#fff1bd", borderColor: "#f3b72e" }} />
                Readable on that link
              </span>
              <span>
                <i style={{ background: "#e5edff", borderColor: "#1764ed" }} />
                Encrypted
              </span>
            </div>

            {/* Step by step trail */}
            <div className="vz92-cap">THE REQUEST, STEP BY STEP</div>
            <div className="vz92-trail">
              {trailSteps.length > 0 ? (
                trailSteps.map((step, idx) => (
                  <React.Fragment key={idx}>
                    {idx > 0 && <span className="vz92-arw">→</span>}
                    <span className="vz92-tc ok">{step}</span>
                  </React.Fragment>
                ))
              ) : (
                <span className="vz92-tc">Press Start to follow the request.</span>
              )}
            </div>

            {/* Task Step Cards */}
            <div className="vz92-stepsrow">
              <div className={`vz92-st ${done[0] ? "d" : ""}`}>
                <span className="vz92-step-ic">
                  <Icon name={done[0] ? "ic-check" : "ic-radar"} size={14} />
                </span>
                <div>
                  <b>1. See what the café sees</b>
                  <span>VPN Off, old website. Press Start.</span>
                </div>
              </div>

              <div className={`vz92-st ${done[1] ? "d" : ""}`}>
                <span className="vz92-step-ic">
                  <Icon name={done[1] ? "ic-check" : "ic-radar"} size={14} />
                </span>
                <div>
                  <b>2. Try the intranet</b>
                  <span>VPN Off, intranet. Press Start.</span>
                </div>
              </div>

              <div className={`vz92-st ${done[2] ? "d" : ""}`}>
                <span className="vz92-step-ic">
                  <Icon name={done[2] ? "ic-check" : "ic-radar"} size={14} />
                </span>
                <div>
                  <b>3. Turn on the tunnel</b>
                  <span>Full tunnel, old website. Press Start.</span>
                </div>
              </div>

              <div className={`vz92-st ${done[3] ? "d" : ""}`}>
                <span className="vz92-step-ic">
                  <Icon name={done[3] ? "ic-check" : "ic-radar"} size={14} />
                </span>
                <div>
                  <b>4. Predict the split tunnel</b>
                  <span>Split tunnel, old website. Predict, then start.</span>
                </div>
              </div>

              <div className={`vz92-st ${done[4] ? "d" : ""}`}>
                <span className="vz92-step-ic">
                  <Icon name={done[4] ? "ic-check" : "ic-radar"} size={14} />
                </span>
                <div>
                  <b>5. Reach the intranet</b>
                  <span>Any tunnel, intranet. Press Start.</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Right Column: Sidebar */}
        <aside className="vz92-side">
          {/* Packet Terminal Inspector */}
          <section className="vz92-sidecard">
            <div className="vz92-sidehead">
              <b>THE PACKET HERE</b>
              <span className="vz92-hop">{activeHop}</span>
            </div>
            <pre
              className="vz92-cap-box"
              dangerouslySetInnerHTML={{ __html: capHtml }}
            />
          </section>

          {/* Party Readability */}
          <section className="vz92-sidecard">
            <div className="vz92-sidehead">
              <b>WHAT EACH PARTY CAN READ</b>
            </div>
            <div>
              {[
                { k: "cafe", l: "Café network" },
                { k: "vpn", l: "VPN server" },
                { k: "dst", l: "Destination" },
              ].map((r) => {
                const v = knowledge[r.k];
                return (
                  <div
                    key={r.k}
                    className={`vz92-mr ${v ? (v[1] ? "no" : "ok") : ""}`}
                  >
                    <span>{r.l}</span>
                    <span>{v ? v[0] : "–"}</span>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Tips Card */}
          <section className="vz92-sidecard vz92-tipc">
            <div className="vz92-sidehead">
              <b>TIP</b>
            </div>
            <p>{tipText}</p>
          </section>
          <SimulationLog event={trailSteps[trailSteps.length - 1] || activeHop} />
        </aside>
      </main>

      {/* Universal Footer with Continue Button */}
      <footer className="vz92-foot">
        <Link
          href={stageHref({ id: topicId }, "concept")}
          className="vz92-back"
        >
          <Icon name="ic-arrow-l" size={14} style={{ stroke: "currentColor" }} />
          Back to Concept
        </Link>
        <div className="vz92-foot-actions">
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

export default VisualizeScreen92;
