"use client";

import { SpeedControl, usePlaybackClock } from "../../shared/playbackSpeed";
import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";
import Link from "next/link";
import { stageHref } from "@/lib/learn";
import type { TopicScreenProps } from "@/components/courses/networking/shared/topicScreen";
import { Icon } from "@/components/Icon";
import { StepTracker } from "@/components/courses/networking/shared/StepTracker";
import { StageContinue } from "@/components/courses/networking/shared/StageContinue";
import "./visualize91.css";

/* ==========================================================================
   Networking 9.1: "Can the firewall stop this attacker?"
   Simulation constants, node positions, MACs, rules and scenarios
   ========================================================================== */

const SPEED = 0.9;
const LEG = 800;

const P: Record<string, [number, number]> = {
  x: [143, 210],
  f: [340, 210],
  w: [600, 108],
  m: [810, 108],
  s: [600, 316],
  p: [810, 316],
};

const IC_NODES: Record<string, React.ReactNode> = {
  c: (
    <>
      <rect className="ic" x="-11" y="-9" width="22" height="14" rx="2" fill="none" strokeWidth={2} />
      <path className="ic" d="M-15 8h30" fill="none" strokeWidth={2} />
    </>
  ),
  e: (
    <>
      <path className="ic" d="M-12 0q12-13 24 0q-12 13-24 0z" fill="none" strokeWidth={2} />
      <circle className="ic" r="3.5" fill="none" strokeWidth={2} />
    </>
  ),
  f: (
    <path className="ic" d="M0-12l11 4v7c0 7-5 11-11 14-6-3-11-7-11-14v-7z" fill="none" strokeWidth={2} />
  ),
  v: (
    <>
      <rect className="ic" x="-11" y="-11" width="22" height="9" rx="2" fill="none" strokeWidth={2} />
      <rect className="ic" x="-11" y="2" width="22" height="9" rx="2" fill="none" strokeWidth={2} />
      <path className="ic" d="M-6-6.5h.01M-6 6.5h.01" fill="none" strokeWidth={2} />
    </>
  ),
};

const NM_BASE: Record<string, [string, string, string, string]> = {
  x: ["Customer", "198.51.100.23", "s", "c"],
  f: ["Firewall", "public 192.0.2.10", "r", "f"],
  w: ["Web server", "172.16.10.10", "s", "v"],
  m: ["Mail server", "172.16.10.20", "w", "v"],
  s: ["File server", "192.168.1.30", "w", "v"],
  p: ["Staff PC", "192.168.1.20", "w", "c"],
};

type TrafficKey = "none" | "ssh" | "exploit" | "reach" | "home";

const AT: Record<TrafficKey, { n: string; d: string }> = {
  none: { n: "Normal visit", d: "" },
  ssh: { n: "SSH probe", d: "no forgotten allow-any test rule" },
  exploit: { n: "Website exploit", d: "the website is patched" },
  reach: { n: "Reach the files", d: "the DMZ may reach inside only via web server → database :5432" },
  home: { n: "Call home", d: "the web server may connect out only to DNS and the update server" },
};

const TIPS = [
  "Choose Normal visit and press Start. Follow the request and the reply.",
  "Choose Website exploit, pick whether the firewall will stop it, then press Start.",
  "Choose Reach the files, switch the defence Off and press Start.",
  "Choose Reach the files, switch the defence On and press Start.",
  "Choose Call home, switch the defence On and press Start.",
];

const PUB = "192.0.2.10";
const AI = "203.0.113.66";
const CI = "198.51.100.23";
const W = "172.16.10.10";
const FS = "192.168.1.30";
const H_LOG = `<span class="c"># firewall log</span>\n`;

function formatLog(ok: boolean, s: string, d: string, p: number | string, why: string, nat?: string) {
  return (
    (ok ? "ALLOW  " : '<b class="r">DENY</b>   ') +
    "tcp " +
    s +
    " → " +
    d +
    ":" +
    p +
    (nat ? `\n       <span class="c">NAT → ${nat}:${p}</span>` : "") +
    `\n<span class="c">${why}</span>`
  );
}

interface StepSim {
  n: string;
  t: string;
  b: string;
  chk?: boolean | number;
  legs?: [string, string, string, string, number?][];
  ext?: number;
  fw?: string;
  c?: string;
  k?: Record<string, [string, string | number]>;
  h?: Record<string, number>;
  t0: number;
  len: number;
}

export default function VisualizeScreen91({
  topicId = "9-1",
  continueHref,
  tracker,
}: TopicScreenProps) {
  const clock = usePlaybackClock();
  // Scenario Configurations
  const [traffic, setTraffic] = useState<TrafficKey>("none");
  const [defence, setDefence] = useState<number>(1);
  const [pred, setPred] = useState<string | null>(null);

  // Playback & Animation states
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const isPausedRef = useRef<boolean>(false);
  const pausedTimeRef = useRef<number>(0);
  const elapsedOffsetRef = useRef<number>(0);

  const [activeHopBadge, setActiveHopBadge] = useState<string>("READY");
  const [logContent, setLogContent] = useState<string>('<span class="c"># waiting for traffic…</span>');
  const [firewallStatus, setFirewallStatus] = useState<Record<string, [string, string | number]>>({});
  const [trailSteps, setTrailSteps] = useState<string[]>([]);
  const [tasksDone, setTasksDone] = useState<number[]>([0, 0, 0, 0, 0]);
  const [webCompromised, setWebCompromised] = useState<boolean>(false);
  const [firewallRuleState, setFirewallRuleState] = useState<string>("ready"); // "ready" | "allowed" | "denied"

  // Live packet positions
  const [packets, setPackets] = useState<
    { visible: boolean; x: number; y: number; label: string; cls: string; width: number }[]
  >([
    { visible: false, x: 0, y: 0, label: "", cls: "", width: 60 },
    { visible: false, x: 0, y: 0, label: "", cls: "", width: 60 },
  ]);
  const [activeLinks, setActiveLinks] = useState<Record<string, string>>({});

  // Animation clock refs
  const animTokenRef = useRef<number>(0);
  const animFrameRef = useRef<number | null>(null);
  const simStartTimeRef = useRef<number>(0);
  const simPlanRef = useRef<{ steps: StepSim[]; out: [string, string, string]; cr: number[]; tEnd: number }>({
    steps: [],
    out: ["", "", ""],
    cr: [],
    tEnd: 0,
  });
  const tasksRef = useRef<number[]>([0, 0, 0, 0, 0]);
  const appliedRef = useRef<number>(-1);

  // Synchronize tasksRef
  useEffect(() => {
    tasksRef.current = tasksDone;
  }, [tasksDone]);

  // Build simulation steps
  const buildScenario = useCallback(() => {
    let t = 0;
    const S: StepSim[] = [];
    const cr: number[] = [];
    let out: [string, string, string] = ["", "", ""];

    function add(o: Partial<StepSim> & { n: string; t: string; b: string }): StepSim {
      const step: StepSim = {
        ...o,
        t0: t,
        len: o.chk ? 1700 : LEG + 250 + (o.ext || 0),
      };
      t += step.len;
      S.push(step);
      return step;
    }

    function go(f: string, to: string, lab: string, k: string): [string, string, string, string, number?][] {
      return [
        [f, "f", lab, k],
        ["f", to, lab, k, LEG],
      ];
    }

    function taken() {
      add({
        n: "TAKEOVER",
        t: "The web server is already taken over",
        b: "Imagine the website exploit has worked. The attacker now controls the web server and tries to go further from inside the DMZ.",
        chk: 1,
        h: { cmp: 1 },
        c: '<span class="c"># web server (172.16.10.10)</span>\n<b class="r">unexpected shell started by the website</b>',
      });
    }

    if (traffic === "none") {
      add({
        n: "REQUEST",
        t: "A customer opens the website",
        b: "The customer connects to the company’s public address on port 443. The firewall translates it to the web server’s private address (destination NAT), and a rule allows exactly this, so it passes.",
        legs: go("x", "w", "HTTPS :443", ""),
        ext: LEG,
        fw: "ok",
        c: H_LOG + formatLog(true, CI, PUB, 443, "rule: internet → web server, port 443", W),
        k: { web: ["allowed, as intended", ""] },
      });
      add({
        n: "REPLY",
        t: "The page comes back",
        b: "The firewall remembered the request, so the reply is allowed back out without a separate rule and its source is translated back to the public address. This is a stateful firewall at work.",
        legs: [
          ["w", "f", "Page", ""],
          ["f", "x", "Page", "", LEG],
        ],
        ext: LEG,
        fw: "ok",
        c: `<span class="c"># firewall state table</span>\ntcp ${CI}:51514 ↔ ${PUB}:443\n    (NAT ${W}:443)  ESTABLISHED`,
      });
      out = [
        "Visit allowed",
        "The firewall allowed the one thing the web server is for: HTTPS on port 443. Everything else stays closed.",
        "",
      ];
      cr.push(0);
    } else if (traffic === "ssh") {
      add({
        n: "PROBE",
        t: "The attacker probes SSH on port 22",
        b: defence
          ? "The attacker looks for a remote login on the company’s public address. No rule allows port 22 from the internet."
          : "The attacker looks for a remote login on the company’s public address. A forgotten test rule, “allow any to the web server”, sits above the others.",
        legs: defence ? [["x", "f", "SSH :22", "atk"]] : go("x", "w", "SSH :22", "atk"),
        ext: defence ? 0 : LEG,
        fw: defence ? "no" : "ok",
        c:
          H_LOG +
          (defence
            ? formatLog(false, AI, PUB, 22, "no rule matched: default deny")
            : formatLog(true, AI, PUB, 22, "rule: temporary test, allow any to web server", W)),
        k: { ssh: defence ? ["dropped", ""] : ["allowed by the test rule", 1] },
      });
      if (defence) {
        add({
          n: "LOG",
          t: "The attempt is logged",
          b: "The firewall writes the dropped packet to its log, so anyone reading the log can see the probe.",
          chk: 1,
          c: H_LOG + formatLog(false, AI, PUB, 22, "no rule matched: default deny"),
        });
      } else {
        add({
          n: "PROMPT",
          t: "A login prompt answers",
          b: "The attacker can now try passwords against SSH.",
          legs: [
            ["w", "f", "SSH login", ""],
            ["f", "x", "SSH login", "", LEG],
          ],
          ext: LEG,
          fw: "ok",
          c: '<span class="c"># web server</span>\n<b class="r">SSH login prompt reachable from the internet</b>',
        });
      }
      out = defence
        ? [
          "SSH dropped",
          "No rule allows port 22 from the internet, so the final deny rule dropped the packet and wrote it to the log. A scanner would report the port as filtered.",
          "",
        ]
        : [
          "SSH reachable",
          "The test rule matched first, so every later rule that closes SSH was never checked. The attacker can now guess passwords. Remove temporary rules as soon as the test ends.",
          "warn",
        ];
    } else if (traffic === "exploit") {
      add({
        n: "REQUEST",
        t: "The attacker sends a crafted request",
        b:
          (pred
            ? `You predicted the firewall ${pred === "y" ? "stops" : "lets through"} it: ${pred === "n" ? "correct. " : "not quite. "
            }`
            : "") +
          "The request goes to port 443, which is open for customers. This firewall checks only addresses, protocol and port, so it cannot tell this from a normal visit.",
        legs: go("x", "w", "Crafted request", "atk"),
        ext: LEG,
        fw: "ok",
        c:
          H_LOG +
          formatLog(true, AI, PUB, 443, "rule: internet → web server, port 443", W) +
          '\n<b class="r">the log looks the same as a normal visit</b>',
        k: { web: ["allowed, as intended", ""] },
      });
      add({
        n: "WEBSITE",
        t: "The website handles the request",
        b: defence
          ? "The website is patched, so it rejects the request and carries on normally."
          : "The website has a known flaw, so the request makes it run the attacker’s commands. The attacker now controls the web server.",
        chk: 1,
        h: defence ? {} : { cmp: 1 },
        c:
          '<span class="c"># web server (172.16.10.10)</span>\n' +
          (defence ? "request rejected by the website" : '<b class="r">unexpected shell started by the website</b>'),
      });
      out = defence
        ? [
          "Exploit failed",
          "The firewall let the request in, because port 443 must stay open. The patch is what stopped it. An open port is only as safe as the service behind it.",
          "",
        ]
        : [
          "Web server taken over",
          "The firewall allowed the request because it cannot read what is inside it. Some firewalls add intrusion prevention or a web application firewall, but on HTTPS they only see inside if they decrypt the traffic. Keep services on open ports patched. The next two attacks show what the firewall can still do.",
          "warn",
        ];
      if (pred) cr.push(1);
    } else if (traffic === "reach") {
      taken();
      add({
        n: "REACH",
        t: "The attacker tries the file server",
        b: defence
          ? "The web server tries to open a connection to the file server on port 445. The only path from the DMZ inward is web server → database on port 5432, so this does not match."
          : "The web server tries to open a connection to the file server on port 445. A broad rule, “allow DMZ → any”, was added so the servers could reach what they needed. It matches this too.",
        legs: defence ? [["w", "f", "SMB :445", "atk"]] : go("w", "s", "SMB :445", "atk"),
        ext: defence ? 0 : LEG,
        fw: defence ? "no" : "ok",
        c:
          H_LOG +
          (defence
            ? formatLog(false, W, FS, 445, "rule: DMZ → internal, deny (only web → database :5432 allowed)")
            : formatLog(true, W, FS, 445, "rule: DMZ → any, allow (too broad)")),
        k: { dmz: defence ? ["denied", ""] : ["allowed, broad rule", 1] },
      });
      if (!defence) {
        add({
          n: "FILES",
          t: "The attacker reads the files",
          b: "The connection works, so the attacker can copy files from inside the company.",
          legs: [
            ["s", "f", "Files", "atk"],
            ["f", "w", "Files", "atk", LEG],
          ],
          ext: LEG,
          fw: "ok",
          c: '<span class="c"># file server (192.168.1.30)</span>\n<b class="r">shared documents read by 172.16.10.10</b>',
        });
      }
      out = defence
        ? [
          "Break-in contained",
          "The firewall denied the connection to the file server and logged it. The attacker can now only try the one allowed path, to the database on port 5432, so that server must be hardened too. This is the reason for a DMZ.",
          "",
        ]
        : [
          "Attacker reaches the internal network",
          "The broad “allow DMZ → any” rule passed the connection, so the attacker could read the file server. The firewall still denies by default; one rule that was too wide was enough. A taken-over public server became a way into the whole company.",
          "warn",
        ];
      cr.push(defence ? 3 : 2);
    } else {
      // "home"
      taken();
      add({
        n: "CALL HOME",
        t: "The web server calls the attacker",
        b: defence
          ? "The web server tries to open a connection out to the attacker on port 4444. Its outbound rules allow only DNS and the update server it needs for patches, so this connection is denied."
          : "The web server tries to open a connection out to the attacker on port 4444. A broad rule, “allow DMZ → any”, lets the servers connect anywhere, so it matches.",
        legs: defence ? [["w", "f", ":4444", "atk"]] : go("w", "x", ":4444", "atk"),
        ext: defence ? 0 : LEG,
        fw: defence ? "no" : "ok",
        c:
          H_LOG +
          (defence
            ? formatLog(false, W, AI, 4444, "not on the web server’s outbound allowlist (DNS, updates)") +
            '\n<b class="r">alert: web server tried to connect out</b>'
            : formatLog(true, W, AI, 4444, "rule: DMZ → any, allow (too broad)")),
        k: { out: defence ? ["denied and logged", ""] : ["allowed, broad rule", 1] },
      });
      if (!defence) {
        add({
          n: "CONTROL",
          t: "The attacker takes control",
          b: "The attacker sends commands back down the connection the web server opened. The firewall sees them as replies on an established connection, so they pass.",
          legs: go("x", "w", "Commands", "atk"),
          ext: LEG,
          fw: "ok",
          c: `<span class="c"># firewall state table</span>\ntcp ${W}:49822 ↔ ${AI}:4444  ESTABLISHED\n<span class="c"># web server (172.16.10.10)</span>\n<b class="r">commands received from 203.0.113.66</b>`,
        });
      }
      out = defence
        ? [
          "Call home blocked",
          "The firewall blocked the call and logged it, which stops a reverse shell, stolen data going out and new tools coming in. A web shell that takes commands through port 443 could still work, so patching still matters. A blocked outbound attempt is often the first sign of a takeover.",
          "",
        ]
        : [
          "Attacker controls the server",
          "The broad outbound rule let the web server connect anywhere, so the attacker has a live channel to run commands. Real attackers often use port 443 to blend in, which is why an allowlist of destinations works better than blocking ports.",
          "warn",
        ];
      if (defence) cr.push(4);
    }

    simPlanRef.current = { steps: S, out, cr, tEnd: t };
  }, [traffic, defence, pred]);

  // Apply step changes
  const applyStep = useCallback((i: number) => {
    const s = simPlanRef.current.steps[i];
    if (!s) return;
    setActiveHopBadge(s.n);
    if (s.k) {
      setFirewallStatus((prev) => ({ ...prev, ...s.k }));
    }
    if (s.h && s.h.cmp) {
      setWebCompromised(true);
    }
    if (s.fw) {
      setFirewallRuleState(s.fw === "no" ? "denied" : "allowed");
    }
  }, []);

  // Parent page event emitter
  const emitMessage = useCallback((type: "complete" | "next" | "close") => {
    const allDone = tasksRef.current.every(Boolean);
    const m = {
      source: "cyberthulir-viz",
      topic: "9.1",
      type,
      tasks: tasksRef.current.slice(),
      xp: allDone ? 50 : 0,
    };
    try {
      if (typeof window !== "undefined" && window.parent !== window) {
        const o =
          (location.ancestorOrigins && location.ancestorOrigins[0]) ||
          (document.referrer ? new URL(document.referrer).origin : null);
        if (o) window.parent.postMessage(m, o);
      }
    } catch {
      // Ignored
    }
    if (typeof document !== "undefined") {
      document.dispatchEvent(new CustomEvent(`viz:${type}`, { detail: m }));
    }
  }, []);

  // Start / replay animation
  const startSimulation = useCallback(
    (auto: boolean) => {
      if (animFrameRef.current) {
        cancelAnimationFrame(animFrameRef.current);
      }

      const token = ++animTokenRef.current;
      setIsPlaying(true);
      setIsPaused(false);
      isPausedRef.current = false;
      pausedTimeRef.current = 0;
      elapsedOffsetRef.current = 0;
      appliedRef.current = -1;
      setWebCompromised(false);
      setFirewallRuleState("ready");
      setFirewallStatus({});
      setLogContent('<span class="c"># waiting for traffic…</span>');
      setActiveHopBadge("READY");

      buildScenario();

      if (auto && traffic === "exploit") {
        setTrailSteps([]);
        return;
      }

      simStartTimeRef.current = clock.now();
      const plan = simPlanRef.current;

      const loop = (now: number) => {
        if (animTokenRef.current !== token) return;

        if (isPausedRef.current) {
          animFrameRef.current = clock.frame(loop);
          return;
        }

        const el = (now - simStartTimeRef.current) * SPEED;

        // Find active step index
        let i = 0;
        while (i + 1 < plan.steps.length && el >= plan.steps[i + 1].t0) i++;

        while (appliedRef.current < i) {
          appliedRef.current++;
          applyStep(appliedRef.current);
        }

        // Compute packet positions and link active states
        const s = plan.steps[i];
        const newPackets = [
          { visible: false, x: 0, y: 0, label: "", cls: "", width: 60 },
          { visible: false, x: 0, y: 0, label: "", cls: "", width: 60 },
        ];
        const onLinks: Record<string, string> = {};

        if (s && s.legs) {
          const f = el - s.t0;
          s.legs.forEach((Lg, k) => {
            const g = f - (Lg[4] || 0);
            if (g >= 0 && g < LEG) {
              const A = P[Lg[0]];
              const B = P[Lg[1]];
              const progress = g / LEG;
              const px = A[0] + (B[0] - A[0]) * progress;
              const py = A[1] + (B[1] - A[1]) * progress;
              const label = Lg[2];
              const w = Math.max(34, label.length * 7.2 + 16);

              newPackets[k] = {
                visible: true,
                x: px,
                y: py,
                label,
                cls: Lg[3] || "",
                width: w,
              };
              const lkKey = [Lg[0], Lg[1]].sort().join("");
              onLinks[lkKey] = Lg[3] || "on";
            }
          });
          if (s.chk || f >= LEG * 0.4) {
            setLogContent(s.c || "");
          }
        }

        setPackets(newPackets);
        setActiveLinks(onLinks);

        // Update trail steps
        const tr: string[] = [];
        for (let j = 0; j < plan.steps.length; j++) {
          if (el >= plan.steps[j].t0) tr.push(plan.steps[j].n);
        }
        setTrailSteps(tr);

        // Check completion
        if (el < plan.tEnd + 2200) {
          animFrameRef.current = clock.frame(loop);
        } else {
          setIsPlaying(false);
          setIsPaused(false);
          if (!auto) {
            setTasksDone((prev) => {
              const updated = [...prev];
              plan.cr.forEach((j) => {
                updated[j] = 1;
              });
              if (updated.every(Boolean)) {
                emitMessage("complete");
              }
              return updated;
            });
          } else {
            // Restart preview
            setTimeout(() => {
              if (animTokenRef.current === token) {
                startSimulation(true);
              }
            }, 300);
          }
        }
      };

      animFrameRef.current = clock.frame(loop);
    },
    [traffic, buildScenario, applyStep, emitMessage]
  );

  // Play / Pause toggle
  const togglePlayPause = useCallback(() => {
    if (isPlaying) {
      // Pause
      isPausedRef.current = true;
      pausedTimeRef.current = clock.now();
      setIsPaused(true);
      setIsPlaying(false);
    } else if (isPaused) {
      // Resume
      const pauseDuration = clock.now() - pausedTimeRef.current;
      simStartTimeRef.current += pauseDuration;
      isPausedRef.current = false;
      setIsPaused(false);
      setIsPlaying(true);
    } else {
      // Start fresh
      startSimulation(false);
    }
  }, [isPlaying, isPaused, startSimulation]);

  // Reset simulation
  const handleReset = useCallback(() => {
    startSimulation(false);
  }, [startSimulation]);

  // Trigger preview on scenario switch
  const latestRun = useRef(startSimulation);
  useEffect(() => { latestRun.current = startSimulation; }, [startSimulation]);
  const initialOptions = useRef([traffic, defence, pred].join("|"));
  const hasInteracted = useRef(false);
  useEffect(() => {
    if ([traffic, defence, pred].join("|") !== initialOptions.current) hasInteracted.current = true;
    latestRun.current(!hasInteracted.current);
    return () => {
      animTokenRef.current++;
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    };
  }, [traffic, defence, pred]);

  // Derived task indicators
  const tasksCount = useMemo(() => tasksDone.filter(Boolean).length, [tasksDone]);
  const allTasksDone = tasksCount === 5;
  const currentTip = allTasksDone ? "All five tasks done. Continue to the game." : TIPS[tasksDone.indexOf(0) || 0];

  return (
    <div className="vz91">
      {/* Top Standard Navigation Header */}
      <StepTracker
        current="visualize"
        topicSlug={topicId}
        label={tracker?.label || "NETWORKING · MODULE 09 · TOPIC 9.1"}
        exitHref={tracker?.exitHref || "/learn/modules/networking#module-9"}
        xp={tracker?.xp || 50}
      />

      <main className="vz91-main">
        {/* Left Stage Column */}
        <section className="vz91-stage">
          <div className="vz91-top">
            <div className="vz91-kicker">
              <i />
              VISUALIZATION · TOPIC 9.1
            </div>
            <div className="vz91-title">
              <h1>Can the firewall stop this attacker?</h1>
              <p>
                A company has one firewall and three zones: the internet, a DMZ for public servers, and the internal
                network. Send a customer, then an attacker, at the network. Switch each defence on or off and watch
                where the attack stops, what the firewall log records, and what a firewall cannot stop.
              </p>
            </div>
          </div>

          {/* Canvas Card with signature dot-grid */}
          <div className="vz91-canvas">
            {/* Top Toolbar Bar with Start, Play/Pause, Reset (Exact Old Visualization match) */}
            <div className="vz91-canvas-bar">
              <span className="network-ready">
                <i />
                {isPlaying ? "Ready" : isPaused ? "PAUSED" : "READY"}
              </span>

              <div className="vz91-tools">
                <button type="button" className="network-viz-secondary" onClick={() => startSimulation(false)}>Replay</button>
                <button type="button" className="network-viz-primary" onClick={() => startSimulation(false)}>Send</button>
              </div>

              <div className="vz91-pill">
                {traffic === "none" ? "NORMAL VISIT" : `${AT[traffic].n.toUpperCase()} · DEFENCE ${defence ? "ON" : "OFF"}`}
              </div>
            </div>

            {/* Scenario Controlbar */}
            <div className="vz91-controlbar">
              {/* Traffic Choice */}
              <div className="vz91-controlgroup">
                <span className="vz91-lb">TRAFFIC</span>
                <div className="vz91-chips">
                  {(Object.keys(AT) as TrafficKey[]).map((k) => (
                    <button
                      key={k}
                      type="button"
                      className={`vz91-chip ${traffic === k ? "on" : ""}`}
                      style={{ "--c": k === "none" ? "#13c99a" : "#e5484f" } as React.CSSProperties}
                      onClick={() => {
                        setTraffic(k);
                        if (k !== "exploit") setPred(null);
                      }}
                    >
                      <i />
                      {AT[k].n}
                    </button>
                  ))}
                </div>
              </div>

              {/* Defence Switch */}
              {traffic !== "none" && (
                <div className="vz91-controlgroup">
                  <span className="vz91-lb">DEFENCE</span>
                  <div className="vz91-chips">
                    {[
                      { v: 0, l: "Off", c: "#e5484f" },
                      { v: 1, l: "On", c: "#13c99a" },
                    ].map((d) => (
                      <button
                        key={d.v}
                        type="button"
                        className={`vz91-chip ${defence === d.v ? "on" : ""}`}
                        style={{ "--c": d.c } as React.CSSProperties}
                        onClick={() => setDefence(d.v)}
                      >
                        <i />
                        {d.l}
                      </button>
                    ))}
                  </div>
                  <span className="vz91-dn">On = {AT[traffic].d}</span>
                </div>
              )}

              {/* Predict Exploitation */}
              {traffic === "exploit" && (
                <div className="vz91-controlgroup">
                  <span className="vz91-lb">PREDICT: THE FIREWALL</span>
                  <div className="vz91-chips">
                    {[
                      { v: "y", l: "Yes, it stops it" },
                      { v: "n", l: "No, it lets it through" },
                    ].map((p) => (
                      <button
                        key={p.v}
                        type="button"
                        className={`vz91-chip ${pred === p.v ? "on" : ""}`}
                        onClick={() => {
                          setPred(pred === p.v ? null : p.v);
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
            <div className="vz91-netwrap" tabIndex={0} role="region" aria-label="Firewall and Network Topology Diagram">
              <svg viewBox="0 0 960 420" role="img">
                {/* Zone Boundaries */}
                <g id="zones">
                  <rect className="lan" x={18} y={18} width={250} height={392} rx={16} fill="rgba(240, 246, 255, 0.35)" stroke="#cdd8ec" strokeDasharray="6 5" strokeWidth={1.6} />
                  <text className="lanl" x={38} y={40}>INTERNET</text>

                  <rect className="lan" x={450} y={18} width={492} height={180} rx={16} fill="rgba(240, 246, 255, 0.35)" stroke="#cdd8ec" strokeDasharray="6 5" strokeWidth={1.6} />
                  <text className="lanl" x={470} y={40}>DMZ · 172.16.10.0/24</text>

                  <rect className="lan" x={450} y={222} width={492} height={188} rx={16} fill="rgba(240, 246, 255, 0.35)" stroke="#cdd8ec" strokeDasharray="6 5" strokeWidth={1.6} />
                  <text className="lanl" x={470} y={244}>INTERNAL · 192.168.1.0/24</text>
                </g>

                {/* Cable Links */}
                <g id="links">
                  {[
                    ["x", "f"],
                    ["f", "w"],
                    ["f", "s"],
                    ["w", "m"],
                    ["s", "p"],
                  ].map(([from, to]) => {
                    const lkKey = [from, to].sort().join("");
                    const status = activeLinks[lkKey];
                    const cls = status ? `lk on ${status === "atk" ? "sp2" : ""}` : "lk";
                    return (
                      <line
                        key={lkKey}
                        className={cls}
                        x1={P[from][0]}
                        y1={P[from][1]}
                        x2={P[to][0]}
                        y2={P[to][1]}
                      />
                    );
                  })}
                </g>

                {/* Nodes */}
                <g id="nodes">
                  {Object.entries(NM_BASE).map(([id, info]) => {
                    const isAttackerNode = id === "x" && traffic !== "none";
                    const isCompromised = id === "w" && webCompromised;
                    let nodeCls = info[2];
                    let nodeName = info[0];
                    let nodeAddr = info[1];
                    let iconNode = IC_NODES[info[3]];

                    if (isAttackerNode) {
                      nodeName = "Attacker";
                      nodeAddr = AI;
                      nodeCls = "x";
                      iconNode = IC_NODES.e;
                    } else if (isCompromised) {
                      nodeName = "Compromised";
                      nodeCls = "x";
                    } else if (id === "f") {
                      if (firewallRuleState === "denied") nodeCls = "x";
                      else if (firewallRuleState === "allowed") nodeCls = "r";
                    }

                    const dimStyle = id === "m" || id === "p" ? { opacity: 0.55 } : {};

                    return (
                      <g
                        key={id}
                        className={`nd ${nodeCls}`}
                        transform={`translate(${P[id][0]} ${P[id][1]}) scale(1.05)`}
                        style={dimStyle}
                      >
                        <circle className="body" r="22" fill="#fff" stroke="#cdd8ec" strokeWidth={2.2} />
                        <g transform="scale(0.85)">{iconNode}</g>
                        <text className="nname" y={40}>{nodeName}</text>
                        <text className="naddr" y={54}>{nodeAddr}</text>
                        {id === "f" && (
                          <text className="nst" y={68}>
                            {firewallRuleState === "denied"
                              ? "denied"
                              : firewallRuleState === "allowed"
                                ? "allowed"
                                : "ready"}
                          </text>
                        )}
                      </g>
                    );
                  })}
                </g>

                {/* Animated Packets */}
                <g id="packets">
                  {packets.map((pk, idx) =>
                    pk.visible ? (
                      <g
                        key={idx}
                        className={`pk ${pk.cls}`}
                        transform={`translate(${pk.x.toFixed(1)} ${pk.y.toFixed(1)})`}
                      >
                        <rect x={-pk.width / 2} y={-11} width={pk.width} height={22} rx={6} />
                        <text y={1}>{pk.label}</text>
                      </g>
                    ) : null
                  )}
                </g>
              </svg>
            </div>

            {/* Legend */}
            <div className="vz91-legend" aria-hidden="true">
              <span>
                <i style={{ background: "#fff1bd", borderColor: "#f3b72e" }} />
                Normal traffic
              </span>
              <span>
                <i style={{ background: "#fff0f0", borderColor: "#ed626b" }} />
                From the attacker or a taken-over server
              </span>
            </div>

            {/* Step-by-Step Attack Trail */}
            <div className="vz91-cap">THE ATTACK, STEP BY STEP</div>
            <div className="vz91-trail">
              {trailSteps.length > 0 ? (
                trailSteps.map((s, idx) => (
                  <React.Fragment key={idx}>
                    {idx > 0 && <span className="vz91-arw">→</span>}
                    <span className="vz91-tc ok">{s}</span>
                  </React.Fragment>
                ))
              ) : (
                <span className="vz91-tc">Press Start to follow the attack.</span>
              )}
            </div>

            {/* 5 Attack Learning Tasks with exact old visualization step-ic icons */}
            <div className="vz91-stepsrow">
              <div className={`vz91-st ${tasksDone[0] ? "d" : ""}`}>
                <span className="vz91-step-ic">
                  <Icon name={tasksDone[0] ? "ic-check" : "ic-radar"} size={14} />
                </span>
                <div>
                  <b>1. Run a normal visit</b>
                  <span>Traffic: Normal visit. Press Start.</span>
                </div>
              </div>
              <div className={`vz91-st ${tasksDone[1] ? "d" : ""}`}>
                <span className="vz91-step-ic">
                  <Icon name={tasksDone[1] ? "ic-check" : "ic-radar"} size={14} />
                </span>
                <div>
                  <b>2. Predict the exploit</b>
                  <span>Website exploit. Predict, then start.</span>
                </div>
              </div>
              <div className={`vz91-st ${tasksDone[2] ? "d" : ""}`}>
                <span className="vz91-step-ic">
                  <Icon name={tasksDone[2] ? "ic-check" : "ic-radar"} size={14} />
                </span>
                <div>
                  <b>3. Break the wall</b>
                  <span>Reach the files, defence Off.</span>
                </div>
              </div>
              <div className={`vz91-st ${tasksDone[3] ? "d" : ""}`}>
                <span className="vz91-step-ic">
                  <Icon name={tasksDone[3] ? "ic-check" : "ic-radar"} size={14} />
                </span>
                <div>
                  <b>4. Hold the wall</b>
                  <span>Reach the files, defence On.</span>
                </div>
              </div>
              <div className={`vz91-st ${tasksDone[4] ? "d" : ""}`}>
                <span className="vz91-step-ic">
                  <Icon name={tasksDone[4] ? "ic-check" : "ic-radar"} size={14} />
                </span>
                <div>
                  <b>5. Catch the call home</b>
                  <span>Call home, defence On.</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Right Side Panel */}
        <aside className="vz91-side">
          {/* Card 1: Firewall Log */}
          <section className="vz91-panel">
            <div className="vz91-ph">
              <b>WHAT THE FIREWALL LOG SHOWS</b>
              <span className="vz91-tag">{activeHopBadge}</span>
            </div>
            <pre
              className="vz91-capbox"
              dangerouslySetInnerHTML={{ __html: logContent }}
            />
          </section>

          {/* Card 2: Firewall Action Summary */}
          <section className="vz91-panel">
            <div className="vz91-ph">
              <b>WHAT THE FIREWALL DID</b>
            </div>
            <div>
              {[
                { k: "web", l: "Web server, port 443" },
                { k: "ssh", l: "SSH, port 22" },
                { k: "dmz", l: "DMZ → internal" },
                { k: "out", l: "DMZ → internet" },
              ].map(({ k, l }) => {
                const item = firewallStatus[k];
                const cls = item ? (item[1] ? " no" : " ok") : "";
                return (
                  <div key={k} className={`vz91-mr${cls}`}>
                    <span>{l}</span>
                    <span>{item ? item[0] : "–"}</span>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Card 3: Tip Panel */}
          <section className="vz91-panel vz91-tipc">
            <div className="vz91-ph">
              <b>TIP</b>
              <Icon name="ic-bulb" size={15} style={{ stroke: "#078fca" }} />
            </div>
            <p>{currentTip}</p>
          </section>
        </aside>
      </main>

      {/* Footer Bar */}
      <footer className="vz91-foot">
        <Link href={stageHref({ id: topicId }, "concept")} className="vz91-back">
          <Icon name="ic-arrow-l" size={14} style={{ stroke: "currentColor" }} />
          Back to Concept
        </Link>
        <div className="vz91-foot-actions">
          <StageContinue
            topicId={topicId}
            stage="visualize"
            href={continueHref || stageHref({ id: topicId }, "game")}
            style={{
              background: allTasksDone
                ? "linear-gradient(120deg,#1d4ed8,#38bdf8)"
                : "#b9cae8",
              color: "#fff",
              cursor: allTasksDone ? "pointer" : "not-allowed",
            }}
            disabled={!allTasksDone}
          >
            Continue to Game
            <Icon name="ic-arrow" size={15} style={{ stroke: "#fff" }} />
          </StageContinue>
        </div>
      </footer>
    </div>
  );
}
