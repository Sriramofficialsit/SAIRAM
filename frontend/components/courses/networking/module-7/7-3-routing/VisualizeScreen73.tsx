"use client";

import { SimulationLog } from "../../shared/simulationFeedback";
import { SpeedControl, usePlaybackClock } from "../../shared/playbackSpeed";
import React, { useEffect, useRef, useState, useCallback, useMemo } from "react";
import Link from "next/link";
import { Icon } from "@/components/Icon";
import { StepTracker } from "@/components/courses/networking/shared/StepTracker";
import { StageContinue } from "@/components/courses/networking/shared/StageContinue";
import type { TopicScreenProps } from "@/components/courses/networking/shared/topicScreen";
import { stageHref } from "@/lib/learn";
import "./visualize73.css";

/* ==========================================================================
   Networking 7.3: "Who handles the packet next?"
   Simulation constants, node positions, MACs, and Routing Tables
   ========================================================================== */

const P: Record<string, [number, number]> = {
  l: [62, 80],
  p: [62, 205],
  k: [62, 330],
  w: [190, 205],
  r1: [320, 205],
  r2: [480, 205],
  r3: [640, 205],
  s: [830, 205],
};

const IC: Record<string, React.ReactNode> = {
  c: (
    <>
      <rect className="ic" x={-11} y={-9} width={22} height={14} rx={2} />
      <path className="ic" d="M-15 8h30" />
    </>
  ),
  s: (
    <>
      <rect className="ic" x={-10} y={-11} width={20} height={9} rx={2} />
      <rect className="ic" x={-10} y={2} width={20} height={9} rx={2} />
      <path className="ic" d="M-5 -6.5h.1M-5 6.5h.1" />
    </>
  ),
  r: (
    <>
      <rect className="ic" x={-11} y={-4} width={22} height={9} rx={2} />
      <path className="ic" d="M-6 -8l-3 4M6 9l3 -4M-6 -8l3 0M6 9l-3 0" />
    </>
  ),
  w: (
    <>
      <rect className="ic" x={-12} y={-5} width={24} height={10} rx={2} />
      <path className="ic" d="M-7 0h.1M-2 0h.1M3 0h.1M8 0h.1" />
    </>
  ),
};

const NM: Record<string, { n: string; ip: string; role: string; icKey: string }> = {
  l: { n: "Laptop", ip: "192.168.1.10", role: "s", icKey: "c" },
  p: { n: "PC", ip: "192.168.1.20", role: "s", icKey: "c" },
  k: { n: "Attacker", ip: "192.168.1.66", role: "x", icKey: "c" },
  w: { n: "Switch", ip: "", role: "w", icKey: "w" },
  r1: { n: "Router 1", ip: "192.168.1.1 · 10.0.0.1", role: "r", icKey: "r" },
  r2: { n: "Router 2", ip: "10.0.0.2 · 10.0.1.1", role: "r", icKey: "r" },
  r3: { n: "Router 3", ip: "10.0.1.2 · 172.16.0.1", role: "r", icKey: "r" },
  s: { n: "Server", ip: "172.16.0.20", role: "o", icKey: "s" },
};

const M = {
  l: "00:1a:2b:3c:4d:0a",
  p: "00:1a:2b:3c:4d:14",
  k: "00:1a:2b:3c:4d:66",
  r1a: "00:1a:2b:3c:4d:01",
  r1b: "00:1a:2b:5e:00:01",
  r2a: "00:1a:2b:5e:00:02",
  r2b: "00:1a:2b:6f:00:01",
  r3a: "00:1a:2b:6f:00:02",
  r3b: "00:1a:2b:7a:00:01",
  s: "00:1a:2b:7a:00:20",
};

const OUT: Record<string, [string, string, string]> = {
  r1: [M.r1b, M.r2a, "r2"],
  r2: [M.r2b, M.r3a, "r3"],
  r3: [M.r3b, M.s, "s"],
};

const TB: Record<string, [string, string, string][]> = {
  r1: [
    ["192.168.1.0/24", "connected", "eth0"],
    ["10.0.0.0/30", "connected", "eth1"],
    ["0.0.0.0/0", "via 10.0.0.2", "eth1"],
  ],
  r2: [
    ["10.0.0.0/30", "connected", "eth0"],
    ["10.0.1.0/30", "connected", "eth1"],
    ["172.16.0.0/24", "via 10.0.1.2", "eth1"],
    ["192.168.1.0/24", "via 10.0.0.1", "eth0"],
  ],
  r3: [
    ["10.0.1.0/30", "connected", "eth0"],
    ["172.16.0.0/24", "connected", "eth1"],
    ["0.0.0.0/0", "via 10.0.1.1", "eth0"],
  ],
};

const SIP = "192.168.1.10";
const DIP = "172.16.0.20";
const PIP = "192.168.1.20";
const KIP = "192.168.1.66";

const TIPS = [
  "Send the laptop’s packet to the server with Router 1 as the gateway. Watch each router make its own decision.",
  "Switch the destination to the PC on the same network and send. Does the packet go near a router?",
  "Send to the server again, but start with TTL 2.",
  "Set the gateway to None and send. Then set it to Rogue and send.",
];

/* IP and routing lookup helpers */
function ip2n(s: string): number {
  const p = s.split(".");
  let n = 0;
  for (let i = 0; i < 4; i++) n = n * 256 + +p[i];
  return n >>> 0;
}

function hit(n: number, c: string): boolean {
  const a = c.split("/");
  const l = +a[1];
  const m = l === 0 ? 0 : (0xffffffff << (32 - l)) >>> 0;
  return ((n & m) >>> 0) === ((ip2n(a[0]) & m) >>> 0);
}

function getTable(d: string, gw: "ok" | "none" | "rogue"): [string, string, string][] {
  if (d === "l") {
    const r: [string, string, string][] = [["192.168.1.0/24", "connected", "wlan0"]];
    if (gw !== "none") {
      r.push(["0.0.0.0/0", "via " + (gw === "rogue" ? KIP : "192.168.1.1"), "wlan0"]);
    }
    return r;
  }
  if (d === "p") {
    return [["192.168.1.0/24", "connected", "eth0"]];
  }
  return TB[d] || [];
}

function look(d: string, ip: string, gw: "ok" | "none" | "rogue") {
  const n = ip2n(ip);
  const r = getTable(d, gw);
  let b = -1;
  const h: number[] = [];
  for (let i = 0; i < r.length; i++) {
    if (hit(n, r[i][0])) {
      h.push(i);
      if (b < 0 || +r[i][0].split("/")[1] > +r[b][0].split("/")[1]) {
        b = i;
      }
    }
  }
  return { r, h, b };
}

function whyExplanation(lk: ReturnType<typeof look>, c: number, nt: number): string {
  const r = lk.r[lk.b];
  const con = r[1] === "connected";
  const kind = con
    ? "a network this router is directly connected to"
    : r[0] === "0.0.0.0/0"
      ? "the default route"
      : "a route to that network";

  return `TTL ${c} → ${nt}. The best match is ${r[0]}, ${kind}, so the next step is ${con ? "the destination itself" : "router " + r[1].replace("via ", "")
    }. The router removes the old frame and builds a new one with new MAC addresses. The IP addresses stay the same.`;
}

interface SimLeg {
  i: number;
  a: string;
  b: string;
  t0: number;
  t1: number;
  f: [string, string, string, string, number, string]; // [srcMac, dstMac, srcIp, dstIp, ttl, type]
  cls: string;
  lab: string;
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
  bad: boolean;
}

interface SimDropX {
  t: number;
  d: string;
}

interface SimPlan {
  legs: SimLeg[];
  ev: SimEvent[];
  tr: SimTrail[];
  xs: SimDropX[];
  out: [string, string, string] | null; // [title, text, type]
  sc: "ok" | "same" | "ttl" | "none" | "rogue" | "";
  tEnd: number;
}

export function VisualizeScreen73({ topicId, tracker }: TopicScreenProps) {
  const clock = usePlaybackClock();
  /* Simulation state */
  const [dest, setDest] = useState<"remote" | "same">("remote");
  const [gw, setGw] = useState<"ok" | "none" | "rogue">("ok");
  const [ttl0, setTtl0] = useState<number>(64);
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [isPaused, setIsPaused] = useState<boolean>(false);

  /* Live inspection states */
  const [banner, setBanner] = useState<{ t: string; x: string; bad: boolean }>({
    t: "Preview",
    x: "Press Send to run it for real. Only real sends count toward your tasks.",
    bad: false,
  });
  const [liveStatuses, setLiveStatuses] = useState<Record<string, string>>({});
  const [activeInspector, setActiveInspector] = useState<{
    f: [string, string, string, string, number, string] | null;
    prev: [string, string, string, string, number, string] | null;
    label: string;
  }>({ f: null, prev: null, label: "READY" });

  const [activeRoutingView, setActiveRoutingView] = useState<{ d: string; ip: string } | null>(null);
  const [trail, setTrail] = useState<SimTrail[]>([]);
  const [currentSimTime, setCurrentSimTime] = useState<number>(0);
  const [activePacketToken, setActivePacketToken] = useState<{
    x: number;
    y: number;
    label: string;
    cls: string;
  } | null>(null);
  const [activeDropMarkers, setActiveDropMarkers] = useState<string[]>([]);
  const [activeLinks, setActiveLinks] = useState<Set<string>>(new Set());

  /* Task progression */
  const [done, setDone] = useState<boolean[]>([false, false, false, false]);
  const [runs, setRuns] = useState<{ n?: boolean; k?: boolean }>({});
  const [isDemo, setIsDemo] = useState<boolean>(true);

  /* Animation clock refs */
  const planRef = useRef<SimPlan | null>(null);
  const simStartTimeRef = useRef<number>(0);
  const pausedTimeRef = useRef<number>(0);
  const isPausedRef = useRef<boolean>(false);
  const animFrameRef = useRef<number | null>(null);
  const isDemoRef = useRef<boolean>(true);
  const firedEventsRef = useRef<Set<number>>(new Set());

  /* Helper to emit parent window events */
  const emit = useCallback(
    (type: string) => {
      const allDone = done.every(Boolean);
      const m = {
        source: "cyberthulir-viz",
        topic: "7.3",
        type,
        tasks: done,
        xp: allDone ? 40 : done.filter(Boolean).length * 10,
      };
      try {
        if (typeof window !== "undefined" && window.parent !== window) {
          const o =
            (window.location.ancestorOrigins && window.location.ancestorOrigins[0]) ||
            (document.referrer ? new URL(document.referrer).origin : "*");
          window.parent.postMessage(m, o);
        }
      } catch {
        /* ignore sandbox cross-origin errors */
      }
      if (typeof document !== "undefined") {
        document.dispatchEvent(new CustomEvent("viz:" + type, { detail: m }));
      }
    },
    [done]
  );

  /* Task completion tracking */
  const credit = useCallback((sc: SimPlan["sc"]) => {
    setDone((prev) => {
      const next = [...prev];
      if (sc === "ok") next[0] = true;
      if (sc === "same") next[1] = true;
      if (sc === "ttl") next[2] = true;
      return next;
    });

    setRuns((prev) => {
      const next = { ...prev };
      if (sc === "none") next.n = true;
      if (sc === "rogue") next.k = true;
      if (next.n && next.k) {
        setDone((d) => {
          const nd = [...d];
          nd[3] = true;
          return nd;
        });
      }
      return next;
    });
  }, []);

  /* Build simulation trajectory */
  const buildPlan = useCallback(
    (targetDest: "remote" | "same", targetGw: "ok" | "none" | "rogue", targetTtl: number): SimPlan => {
      const rem = targetDest === "remote";
      const tt = rem && targetGw === "ok" && targetTtl === 2 ? 2 : 64;
      let t = 0;
      const legs: SimLeg[] = [];
      const ev: SimEvent[] = [];
      const tr: SimTrail[] = [];
      const xs: SimDropX[] = [];
      let out: [string, string, string] | null = null;
      let sc: SimPlan["sc"] = "";

      const addLeg = (a: string, b: string, f: [string, string, string, string, number, string], cls: string = "") => {
        const A = P[a];
        const B = P[b];
        const dd = Math.hypot(B[0] - A[0], B[1] - A[1]);
        const du = Math.max(550, dd * 4.2);
        const dx = B[0] - A[0];
        const dy = B[1] - A[1];
        const n = Math.hypot(dx, dy) || 1;
        const ox = (-dy / n) * 9;
        const oy = (dx / n) * 9;

        legs.push({
          i: legs.length,
          a,
          b,
          t0: t,
          t1: t + du,
          f,
          cls,
          lab: `${NM[a].n} → ${NM[b].n}`,
          x0: A[0] + ox,
          y0: A[1] + oy,
          x1: B[0] + ox,
          y1: B[1] + oy,
          k: `${a}|${b}`,
        });
        t += du;
      };

      const addSw = (a: string, b: string, f: [string, string, string, string, number, string], cls: string = "") => {
        addLeg(a, "w", f, cls);
        t += 100;
        addLeg("w", b, f, cls);
      };

      const at = (
        dv: string,
        s: string,
        x?: { ip?: string; b?: [string, string, boolean] },
        pause: number = 0
      ) => {
        ev.push({
          t,
          fn: () => {
            setLiveStatuses((prev) => ({ ...prev, [dv]: s }));
            if (x?.ip) setActiveRoutingView({ d: dv, ip: x.ip });
            if (x?.b) setBanner({ t: x.b[0], x: x.b[1], bad: x.b[2] });
          },
        });
        t += pause;
      };

      const reach = (txt: string, bad: boolean = false) => {
        tr.push({ t, txt, bad });
      };

      const gwIP = targetGw === "rogue" ? KIP : "192.168.1.1";
      reach("Laptop");

      if (!rem) {
        sc = "same";
        at(
          "l",
          "sending",
          {
            ip: PIP,
            b: [
              "Same network: no router needed",
              "The laptop compares 192.168.1.20 with its own network, 192.168.1.0/24. It matches, so the laptop sends the frame straight to the PC, using the PC’s MAC address.",
              false,
            ],
          },
          1300
        );
        addSw("l", "p", [M.l, M.p, SIP, PIP, tt, "Data"]);
        reach("PC");
        at(
          "p",
          "received",
          {
            b: [
              "The PC gets it",
              `The frame went through the switch only. No router touched it, so TTL is still ${tt}.`,
              false,
            ],
          },
          0
        );
        out = [
          "Delivered without a router",
          "The laptop saw that the PC is on its own network and sent the frame directly. Routers only matter when the destination is on another network.",
          "",
        ];
      } else if (targetGw === "none") {
        sc = "none";
        at(
          "l",
          "no route",
          {
            ip: DIP,
            b: [
              "No route to that address",
              "The laptop checks its routing table. 172.16.0.20 is not in 192.168.1.0/24, and there is no default route, so it has nowhere to send the packet. Nothing leaves the laptop.",
              true,
            ],
          },
          1800
        );
        out = [
          "Network is unreachable",
          "Without a default gateway, a device can reach its own network but nothing beyond it.",
          "bad",
        ];
      } else {
        sc = targetGw === "rogue" ? "rogue" : tt === 2 ? "ttl" : "ok";
        at(
          "l",
          "sending",
          {
            ip: DIP,
            b: [
              "The laptop picks the gateway",
              `172.16.0.20 is not in 192.168.1.0/24, so only the default route matches. The laptop sends the frame to its default gateway, ${gwIP}. The destination MAC is the gateway’s, but the destination IP is still the server’s.`,
              false,
            ],
          },
          1300
        );

        let c = tt;
        if (targetGw === "rogue") {
          addSw("l", "k", [M.l, M.k, SIP, DIP, c, "Data"], "atk");
          reach(`Attacker · TTL ${c} → ${c - 1}`, true);
          at(
            "k",
            "reading it",
            {
              b: [
                "The attacker gets it first",
                "The gateway address belongs to an attacker, so the packet arrives there. The attacker can read or change it, then forward it to the real router like a router would, lowering TTL by one, so nothing looks broken.",
                true,
              ],
            },
            1400
          );
          c -= 1;
          addSw("k", "r1", [M.k, M.r1a, SIP, DIP, c, "Data"], "atk");
        } else {
          addSw("l", "r1", [M.l, M.r1a, SIP, DIP, c, "Data"]);
        }

        const seq = ["r1", "r2", "r3"];
        let doneEarly = false;

        for (let i = 0; i < 3 && !doneEarly; i++) {
          const d = seq[i];
          const nt = c - 1;
          const lk = look(d, DIP, targetGw);
          reach(`${NM[d].n} · TTL ${c} → ${nt}`, nt < 1);

          if (nt < 1) {
            xs.push({ t, d });
            at(
              d,
              "TTL 0: dropped",
              {
                ip: DIP,
                b: [
                  "TTL reached 0: packet dropped",
                  `Router ${d.slice(1)} lowers TTL from 1 to 0, so it throws the packet away instead of forwarding it. This stops packets from looping forever.`,
                  true,
                ],
              },
              1300
            );
            addLeg("r2", "r1", [M.r2a, M.r1b, "10.0.0.2", SIP, 64, "ICMP Time Exceeded"], "ack");
            at(
              "r1",
              "TTL 63",
              {
                ip: SIP,
                b: [
                  "Router 1 passes the reply back",
                  "Router 2 sent a new packet to the laptop with a fresh TTL of 64. Router 1 finds the laptop’s network in its table and delivers the packet, lowering TTL to 63.",
                  false,
                ],
              },
              1200
            );
            addSw("r1", "l", [M.r1a, M.l, "10.0.0.2", SIP, 63, "ICMP Time Exceeded"], "ack");
            reach("Reply from 10.0.0.2");
            at(
              "l",
              "got reply",
              {
                b: [
                  "Time Exceeded arrives",
                  "Router 2 told the laptop where the packet died. traceroute does this on purpose, with a TTL of 1, then 2, then 3, to list every router on the way.",
                  false,
                ],
              },
              0
            );
            out = [
              "Dropped after one router",
              "With a TTL of 2 the packet could cross only one router. Router 2 dropped it and sent back a Time Exceeded message, which is how traceroute finds each router on a path.",
              "bad",
            ];
            doneEarly = true;
          } else {
            at(
              d,
              `TTL ${nt}`,
              {
                ip: DIP,
                b: [`Router ${d.slice(1)} forwards it`, whyExplanation(lk, c, nt), false],
              },
              1300
            );
            const o = OUT[d];
            c = nt;
            addLeg(d, o[2], [o[0], o[1], SIP, DIP, c, "Data"]);
          }
        }

        if (!doneEarly) {
          reach("Server");
          ev.push({
            t,
            fn: () => setLiveStatuses((prev) => ({ ...prev, l: "sent" })),
          });
          at(
            "s",
            `TTL ${c}`,
            {
              b: ["Delivered", `The packet reached 172.16.0.20 with TTL ${c}.`, false],
            },
            0
          );
          out =
            targetGw === "rogue"
              ? [
                "Delivered, but the attacker saw it first",
                `Nothing broke, so the laptop has no clue. The packet took one extra hop (TTL ended at ${c} instead of 61), and everything the laptop sends to other networks passes through the attacker. A rogue gateway usually arrives from a fake DHCP server, which a switch can block with DHCP snooping.`,
                "bad",
              ]
              : [
                "Delivered, one hop at a time",
                `The frame was rebuilt at every router, so the MAC addresses changed on each link. The source and destination IP addresses never changed. TTL fell from ${tt} to ${c}.`,
                "",
              ];
        }
      }

      return {
        legs,
        ev,
        tr,
        xs,
        out,
        sc,
        tEnd: t + 500,
      };
    },
    []
  );

  /* Start / Restart simulation */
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
      setLiveStatuses({});
      setActivePacketToken(null);
      setActiveDropMarkers([]);
      setActiveLinks(new Set());
      setActiveInspector({ f: null, prev: null, label: "READY" });
      setActiveRoutingView(null);

      const plan = buildPlan(dest, gw, ttl0);
      planRef.current = plan;

      setBanner({
        t: demoMode ? "Preview" : "Sending",
        x: demoMode
          ? "Press Send to run it for real. Only real sends count toward your tasks."
          : "Follow the packet and watch which fields change.",
        bad: false,
      });

      const startTime = clock.now();
      simStartTimeRef.current = startTime;
      pausedTimeRef.current = 0;

      const SPEED = 0.75;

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

        /* Active packet leg */
        let currentLeg: SimLeg | null = null;
        const liveSet = new Set<string>();

        for (const leg of plan.legs) {
          if (effectiveElapsed >= leg.t0 && effectiveElapsed < leg.t1) {
            currentLeg = leg;
            const progress = (effectiveElapsed - leg.t0) / (leg.t1 - leg.t0);
            const curX = leg.x0 + (leg.x1 - leg.x0) * progress;
            const curY = leg.y0 + (leg.y1 - leg.y0) * progress;
            const label = leg.f[5].split(" ")[0];

            setActivePacketToken({
              x: curX,
              y: curY,
              label,
              cls: leg.cls,
            });

            liveSet.add(leg.k);
            liveSet.add(`${leg.b}|${leg.a}`);
            break;
          }
        }

        if (!currentLeg) {
          setActivePacketToken(null);
        }
        setActiveLinks(liveSet);

        /* Drop crosses */
        const visibleXs = plan.xs.filter((x) => effectiveElapsed >= x.t).map((x) => x.d);
        setActiveDropMarkers(visibleXs);

        /* Update inspector */
        if (currentLeg) {
          const prevLeg = currentLeg.i > 0 ? plan.legs[currentLeg.i - 1] : null;
          setActiveInspector({
            f: currentLeg.f,
            prev: prevLeg ? prevLeg.f : null,
            label: currentLeg.lab.toUpperCase(),
          });
        }

        /* Update trail */
        const visibleTrail = plan.tr.filter((x) => effectiveElapsed >= x.t);
        setTrail(visibleTrail);

        /* End check */
        if (effectiveElapsed >= plan.tEnd) {
          if (plan.out) {
            setBanner({
              t: plan.out[0],
              x: plan.out[1],
              bad: plan.out[2] === "bad",
            });
          }
          if (!isDemoRef.current) {
            credit(plan.sc);
            setIsPlaying(false);
            setIsPaused(false);
            isPausedRef.current = false;
          }

          if (isDemoRef.current) {
            /* loop preview after delay */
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
    [dest, gw, ttl0, buildPlan, credit]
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
      // resume animation loop
      const resumeStart = clock.now();
      const SPEED = 0.75;
      const plan = planRef.current;
      if (!plan) return;

      const resumeLoop = () => {
        const nowMs = clock.now();
        const effectiveElapsed =
          currentSimTime + (nowMs - resumeStart) * SPEED;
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
            const label = leg.f[5].split(" ")[0];

            setActivePacketToken({
              x: curX,
              y: curY,
              label,
              cls: leg.cls,
            });

            liveSet.add(leg.k);
            liveSet.add(`${leg.b}|${leg.a}`);
            break;
          }
        }

        if (!currentLeg) setActivePacketToken(null);
        setActiveLinks(liveSet);

        const visibleXs = plan.xs.filter((x) => effectiveElapsed >= x.t).map((x) => x.d);
        setActiveDropMarkers(visibleXs);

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
          if (plan.out) {
            setBanner({
              t: plan.out[0],
              x: plan.out[1],
              bad: plan.out[2] === "bad",
            });
          }
          if (!isDemoRef.current) {
            credit(plan.sc);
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
  const initialOptions = useRef([dest, gw, ttl0].join("|"));
  const hasInteracted = useRef(false);
  useEffect(() => {
    if ([dest, gw, ttl0].join("|") !== initialOptions.current) hasInteracted.current = true;
    latestRun.current(!hasInteracted.current);
    return () => {
      isDemoRef.current = false;
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    };
  }, [dest, gw, ttl0]);

  /* Derived states */
  const allTasksDone = done.every(Boolean);
  const firstUnfinished = done.findIndex((d) => !d);
  const currentTip = allTasksDone ? "All four tasks done. Continue to the game." : TIPS[firstUnfinished];

  const continueHref = stageHref({ id: topicId }, "game");

  /* Routing Table calculation */
  const activeRouting = useMemo(() => {
    if (!activeRoutingView) return null;
    return look(activeRoutingView.d, activeRoutingView.ip, gw);
  }, [activeRoutingView, gw]);

  return (
    <div className="vz73">
      {/* 1. Header with StepTracker (Master 1.1 Match) */}
      <StepTracker
        current="visualize"
        topicSlug={topicId}
        progressPct={40}
        label={tracker.label}
        exitHref={tracker.exitHref}
        xp={tracker.xp}
      />

      {/* 2. Main 2-Column Console Layout */}
      <main className="vz73-app">
        {/* Left Column: Stage & Simulator */}
        <section className="vz73-left">
          <div className="vz73-heading">
            <div className="vz73-eye">VISUALIZATION · TOPIC 7.3</div>
            <h1>Who handles the packet next?</h1>
            <p className="vz73-sub">
              Choose where the laptop sends a packet and how its default gateway is set. Watch each device look up the
              next step in its routing table, see which addresses change on the way, and see what goes wrong when the
              gateway is missing or fake.
            </p>
          </div>

          <div className="vz73-sim">
            {/* Top Toolbar Bar */}
            <div className="vz73-canvas-bar">
              <span className="network-ready">
                <i />
                {isPlaying ? "Ready" : isPaused ? "PAUSED" : "READY"}
              </span>

              <div className="vz73-tools">
                <button type="button" className="network-viz-secondary" onClick={() => startSimulation(false)}>Replay</button>
                <button type="button" className="network-viz-primary" onClick={() => startSimulation(false)}>Send</button>
              </div>

              <div className="vz73-pill mono">
                {dest === "remote" ? "DEST: SERVER · 93.184.216.34" : "DEST: PC · 192.168.1.55"}
                {` · GW: ${{ ok: "ROUTER 1", none: "NONE", rogue: "ROGUE" }[gw]}`}
                {dest === "remote" && gw === "ok" ? ` · TTL ${ttl0}` : ""}
              </div>
            </div>

            {/* Filter / Control Options */}
            <div className="vz73-controlbar">
              <div className="vz73-controlgroup">
                <span className="vz73-lb">SEND TO</span>
                <div className="vz73-chips">
                  <button
                    type="button"
                    className={`vz73-chip ${dest === "remote" ? "on" : ""}`}
                    style={{ "--c": "#1764ed" } as React.CSSProperties}
                    onClick={() => setDest("remote")}
                  >
                    <i />
                    Server · other network
                  </button>
                  <button
                    type="button"
                    className={`vz73-chip ${dest === "same" ? "on" : ""}`}
                    style={{ "--c": "#13c99a" } as React.CSSProperties}
                    onClick={() => setDest("same")}
                  >
                    <i />
                    PC · same network
                  </button>
                </div>
              </div>

              <div className="vz73-controlgroup">
                <span className="vz73-lb">LAPTOP’S DEFAULT GATEWAY</span>
                <div className="vz73-chips">
                  <button
                    type="button"
                    className={`vz73-chip ${gw === "ok" ? "on" : ""}`}
                    style={{ "--c": "#13c99a" } as React.CSSProperties}
                    onClick={() => setGw("ok")}
                  >
                    <i />
                    Router 1 · 192.168.1.1
                  </button>
                  <button
                    type="button"
                    className={`vz73-chip ${gw === "none" ? "on" : ""}`}
                    style={{ "--c": "#94a3b8" } as React.CSSProperties}
                    onClick={() => setGw("none")}
                  >
                    <i />
                    None
                  </button>
                  <button
                    type="button"
                    className={`vz73-chip ${gw === "rogue" ? "on" : ""}`}
                    style={{ "--c": "#c83d48" } as React.CSSProperties}
                    onClick={() => setGw("rogue")}
                  >
                    <i />
                    Rogue · 192.168.1.66
                  </button>
                </div>
              </div>

              {dest === "remote" && gw === "ok" && (
                <div className="vz73-controlgroup">
                  <span className="vz73-lb">STARTING TTL</span>
                  <div className="vz73-chips">
                    <button
                      type="button"
                      className={`vz73-chip ${ttl0 === 64 ? "on" : ""}`}
                      style={{ "--c": "#13c99a" } as React.CSSProperties}
                      onClick={() => setTtl0(64)}
                    >
                      <i />
                      64
                    </button>
                    <button
                      type="button"
                      className={`vz73-chip ${ttl0 === 2 ? "on" : ""}`}
                      style={{ "--c": "#f0b84a" } as React.CSSProperties}
                      onClick={() => setTtl0(2)}
                    >
                      <i />
                      2
                    </button>
                  </div>
                </div>
              )}
              <SpeedControl clock={clock} />
            </div>

            {/* SVG Network Topology Map */}
            <div className="vz73-netwrap">
              <svg
                id="vz73-map"
                viewBox="0 0 960 420"
                role="img"
                aria-label="A laptop, a PC and an attacker on one network, joined by a switch to a chain of three routers and a server"
              >
                {/* Network Boundary & Subnet Labels */}
                <g id="vz73-links">
                  <rect className="lan" x={8} y={18} width={244} height={394} rx={16} />
                  <text className="lanl" x={22} y={38}>
                    NETWORK A · 192.168.1.0/24
                  </text>

                  {/* Wire Connections */}
                  {[
                    ["l", "w"],
                    ["p", "w"],
                    ["k", "w"],
                    ["w", "r1"],
                    ["r1", "r2"],
                    ["r2", "r3"],
                    ["r3", "s"],
                  ].map(([a, b]) => {
                    const k1 = `${a}|${b}`;
                    const k2 = `${b}|${a}`;
                    const isLive = activeLinks.has(k1) || activeLinks.has(k2);
                    return (
                      <line
                        key={k1}
                        className={`lk ${isLive ? "on" : ""}`}
                        x1={P[a][0]}
                        y1={P[a][1]}
                        x2={P[b][0]}
                        y2={P[b][1]}
                      />
                    );
                  })}

                  <text className="llab" x={400} y={186}>
                    10.0.0.0/30
                  </text>
                  <text className="llab" x={560} y={186}>
                    10.0.1.0/30
                  </text>
                  <text className="llab" x={735} y={186}>
                    172.16.0.0/24
                  </text>
                </g>

                {/* Nodes */}
                <g id="vz73-nodes">
                  {Object.keys(NM).map((id) => {
                    const n = NM[id];
                    const pos = P[id];
                    const r = dest === "remote";
                    const idle =
                      (id === "k" && gw !== "rogue") ||
                      (id === "p" && r) ||
                      (!r && (id === "r1" || id === "r2" || id === "r3" || id === "s"));
                    const isHot = activeRoutingView?.d === id;

                    return (
                      <g
                        key={id}
                        className={`nd ${n.role} ${idle ? "idle" : ""} ${isHot ? "hot" : ""}`}
                        transform={`translate(${pos[0]} ${pos[1]}) scale(1.05)`}
                      >
                        <circle className="body" r={22} />
                        <g transform="scale(0.85)">{IC[n.icKey]}</g>
                        <text className="nname" y={40}>
                          {n.n}
                        </text>
                        <text className="naddr" y={54}>
                          {n.ip}
                        </text>
                        <text className="nst" y={68}>
                          {liveStatuses[id] || ""}
                        </text>
                      </g>
                    );
                  })}
                </g>

                {/* Drop Marker Crosses */}
                <g id="vz73-xs">
                  {activeDropMarkers.map((id) => (
                    <text key={`x-${id}`} className="xm" x={P[id][0]} y={P[id][1] - 42}>
                      ✕
                    </text>
                  ))}
                </g>

                {/* Animated Packet Token */}
                {activePacketToken && (
                  <g
                    className={`pk ${activePacketToken.cls}`}
                    transform={`translate(${activePacketToken.x.toFixed(1)} ${activePacketToken.y.toFixed(1)})`}
                  >
                    <rect
                      x={-Math.max(34, activePacketToken.label.length * 7.2 + 16) / 2}
                      y={-11}
                      width={Math.max(34, activePacketToken.label.length * 7.2 + 16)}
                      height={22}
                      rx={6}
                    />
                    <text y={1}>{activePacketToken.label}</text>
                  </g>
                )}
              </svg>
            </div>

            {/* Legend */}
            <div className="vz73-legend" aria-hidden="true">
              <span>
                <i style={{ background: "#fff1bd", borderColor: "#f3b72e" }} />
                Data packet
              </span>
              <span>
                <i style={{ background: "#eef6ff", borderColor: "#8cbaff", borderStyle: "dashed" }} />
                Reply (ICMP)
              </span>
              <span>
                <i style={{ background: "#fff0f0", borderColor: "#ed626b" }} />
                Through attacker / ✕ dropped
              </span>
            </div>

            {/* Packet Path Trail */}
            <div className="vz73-cap">THE PACKET’S PATH, SO FAR</div>
            <div className="vz73-trail">
              {trail.length > 0 ? (
                trail.map((step, idx) => (
                  <React.Fragment key={idx}>
                    {idx > 0 && <span className="vz73-arw">→</span>}
                    <span className={`vz73-tc ${step.bad ? "bad" : "ok"}`}>{step.txt}</span>
                  </React.Fragment>
                ))
              ) : (
                <span className="vz73-tc">Press Send to follow the packet.</span>
              )}
            </div>

            {/* 4 Learning Step Cards (1.1 Style) */}
            <div className="vz73-stepsrow">
              <div className={`vz73-step ${done[0] ? "done" : ""}`}>
                <div className="vz73-step-ic">
                  <Icon name={done[0] ? "ic-check" : "ic-radar"} size={16} />
                </div>
                <div className="vz73-step-info">
                  <b>1. Cross the routers</b>
                  <span>Send to the server with Router 1 as gateway.</span>
                </div>
              </div>

              <div className={`vz73-step ${done[1] ? "done" : ""}`}>
                <div className="vz73-step-ic">
                  <Icon name={done[1] ? "ic-check" : "ic-radar"} size={16} />
                </div>
                <div className="vz73-step-info">
                  <b>2. Stay on your network</b>
                  <span>Send to the PC. See that no router is used.</span>
                </div>
              </div>

              <div className={`vz73-step ${done[2] ? "done" : ""}`}>
                <div className="vz73-step-ic">
                  <Icon name={done[2] ? "ic-check" : "ic-radar"} size={16} />
                </div>
                <div className="vz73-step-info">
                  <b>3. Run out of TTL</b>
                  <span>Start with TTL 2 and see where the packet dies.</span>
                </div>
              </div>

              <div className={`vz73-step ${done[3] ? "done" : ""}`}>
                <div className="vz73-step-ic">
                  <Icon name={done[3] ? "ic-check" : "ic-radar"} size={16} />
                </div>
                <div className="vz73-step-info">
                  <b>4. Break the gateway</b>
                  <span>Send with no gateway, then with a rogue one.</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Right Column: Sidecards */}
        <aside className="vz73-right">
          {/* Packet Inspector Card */}
          <section className="vz73-sidecard">
            <div className="vz73-sidehead">
              <b>PACKET INSPECTOR</b>
              <span className="vz73-hop">{activeInspector.label}</span>
            </div>
            <div className="vz73-hdr">
              {[
                ["SOURCE MAC", 0],
                ["DESTINATION MAC", 1],
                ["SOURCE IP", 2],
                ["DESTINATION IP", 3],
                ["TTL", 4],
                ["CARRYING", 5],
              ].map(([lbl, idx]) => {
                const i = idx as number;
                const val = activeInspector.f ? activeInspector.f[i] : "–";
                const isChanged =
                  activeInspector.prev &&
                  activeInspector.f &&
                  activeInspector.prev[i] !== activeInspector.f[i];

                return (
                  <div key={lbl as string} className={`vz73-hc ${isChanged ? "chg" : ""}`}>
                    <span>{lbl as string}</span>
                    <b>{val}</b>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Routing Table Card */}
          <section className="vz73-sidecard">
            <div className="vz73-sidehead">
              <b>ROUTING TABLE</b>
              <span className="vz73-hop">
                {activeRoutingView ? NM[activeRoutingView.d].n.toUpperCase() : "READY"}
              </span>
            </div>
            {activeRouting ? (
              <div>
                <div className="vz73-rtd">
                  Looking up <b>{activeRoutingView?.ip}</b>
                </div>
                <table className="vz73-rtt">
                  <thead>
                    <tr>
                      <th>DESTINATION</th>
                      <th>NEXT HOP</th>
                      <th>OUT</th>
                    </tr>
                  </thead>
                  <tbody>
                    {activeRouting.r.map((row, i) => {
                      const isBest = i === activeRouting.b;
                      const isMatch = activeRouting.h.includes(i);
                      return (
                        <tr key={i} className={isBest ? "w" : isMatch ? "m" : ""}>
                          <td>{row[0]}</td>
                          <td>{row[1]}</td>
                          <td>{row[2]}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                <div className="vz73-note">
                  {activeRouting.b < 0
                    ? "No match, so the packet cannot be sent."
                    : "Highlighted: the most specific match wins."}
                </div>
              </div>
            ) : (
              <div className="vz73-note">Press Send to see the table each device checks.</div>
            )}
          </section>

          {/* Tip Card */}
          <section className="vz73-sidecard vz73-tipc">
            <div className="vz73-sidehead">
              <b>TIP</b>
              <Icon name="ic-bulb" size={15} style={{ stroke: "#078fca" }} />
            </div>
            <p>{currentTip}</p>
          </section>
          <SimulationLog event={trail[trail.length - 1]?.txt || banner.t} />
        </aside>
      </main>

      {/* 3. Footer Bar with Back and Continue (Exact Match to 1.1 Standard) */}
      <footer className="vz73-foot">
        <Link href={stageHref({ id: topicId }, "concept")} className="vz73-back">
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

export default VisualizeScreen73;
