"use client";

import { SimulationLog } from "../../shared/simulationFeedback";
import { SpeedControl, usePlaybackClock } from "../../shared/playbackSpeed";
import React, { useState, useEffect, useRef, useCallback } from "react";
import Link from "next/link";
import { stageHref } from "@/lib/learn";
import type { TopicScreenProps } from "@/components/courses/networking/shared/topicScreen";
import { Icon } from "@/components/Icon";
import { StepTracker } from "@/components/courses/networking/shared/StepTracker";
import { StageContinue } from "@/components/courses/networking/shared/StageContinue";
import "./visualize24.css";
import "../../visualize-actions.css";

/* ===================== Real-World Model Constants ===================== */
type DistanceKey = "city" | "country" | "cont";
type BandwidthVal = 10 | 50 | 200;

interface DistConfig {
  name: string;
  km: number;
  hops: number;
  rows: number;
  ip: string;
  ttl: number;
}

const DIST: Record<DistanceKey, DistConfig> = {
  city: { name: "Same city", km: 50, hops: 4, rows: 1, ip: "198.51.100.24", ttl: 124 },
  country: { name: "Across a country", km: 1500, hops: 7, rows: 3, ip: "192.0.2.40", ttl: 121 },
  cont: { name: "Another continent", km: 9000, hops: 10, rows: 5, ip: "203.0.113.25", ttl: 118 },
};

const HDR = 0.05;
const LOSS = 0.05;
const OTHERS = 0.6;
const QUEUE_MBIT = 8;
const SPEED = 1;
const V = 360 / SPEED; // belt speed in px per second
const GAPPX: Record<BandwidthVal, number> = { 10: 72, 50: 36, 200: 18 };
const QSLOTS: Record<BandwidthVal, number> = { 10: 8, 50: 4, 200: 2 };
const WAIT_K = 3.2 * SPEED;
const PING_EVERY = 2.4 * SPEED;
const VIS_LOSS = 0.08;

const LAY = {
  wide: {
    vb: "0 0 960 380",
    xl: 190,
    xr: 790,
    mid: 172,
    gap: 46,
    ret: [0, -15] as [number, number],
    qwh: [26, 9] as [number, number],
    anchor: "middle",
    info: [490, 368] as [number, number],
  },
  tall: {
    vb: "0 0 400 660",
    tx: [200, 58] as [number, number],
    rx: [200, 566] as [number, number],
    xl: 50,
    xr: 350,
    top: 150,
    gap: 46,
    ret: [0, -14] as [number, number],
    qslot: (i: number) => [150 - i * 12, 58] as [number, number],
    qwh: [9, 26] as [number, number],
    qlab: [110, 30] as [number, number],
    lab: { tx: [240, 54] as [number, number], rx: [240, 562] as [number, number] },
    anchor: "start",
    info: [200, 648] as [number, number],
  },
};

const base = (d: DistanceKey) => DIST[d].km / 100 + DIST[d].hops;
const queueMs = (bw: BandwidthVal, busy: boolean) => (busy ? (QUEUE_MBIT * 1000) / bw : 0);
const rtt = (bw: BandwidthVal, d: DistanceKey, busy: boolean) => base(d) + queueMs(bw, busy);
const share = (busy: boolean) => (busy ? 1 - OTHERS : 1);
const thr = (bw: BandwidthVal, busy: boolean, loss: boolean) => bw * share(busy) * (1 - HDR - (loss ? LOSS : 0));
const qual = (r: number) => (r < 100 ? "ok" : r < 300 ? "warn" : "bad");
const fm = (v: number) => (v >= 100 ? Math.round(v) + "" : (Math.round(v * 10) / 10) + "");

const MILESTONES = [
  { id: "quiet", title: "1. Measure quiet belt", desc: "Send ping on quiet conveyor" },
  { id: "tight", title: "2. Pack slots tighter", desc: "Send ping with higher rate" },
  { id: "long", title: "3. Make belt longer", desc: "Send ping across long cable" },
  { id: "crowd", title: "4. Crowd the belt", desc: "Send ping with cross-traffic" },
  { id: "drop", title: "5. Drop some boxes", desc: "Send ping with packet drops" },
];

interface PingItem {
  ctx: { bw: BandwidthVal; d: DistanceKey; busy: boolean; loss: boolean };
  rtt: number;
  ready: number;
  t0: number;
  w: number;
  top: number;
  x: number;
  y: number;
  id: number;
}

interface MovingSlot {
  id: number;
  d: number;
  kind: "yours" | "oth" | "ping" | "rs";
  lost?: boolean;
  lostAt?: number;
  dropped?: boolean;
  ctx?: { bw: BandwidthVal; d: DistanceKey; busy: boolean; loss: boolean };
  rtt?: number;
}

interface ReturnPing {
  id: number;
  d: number;
  ctx: { bw: BandwidthVal; d: DistanceKey; busy: boolean; loss: boolean };
  rtt: number;
}

interface FallingBox {
  id: number;
  kind: string;
  x: number;
  y: number;
  t: number;
}

interface PendingTimeout {
  at: number;
  ctx: { bw: BandwidthVal; d: DistanceKey; busy: boolean; loss: boolean };
}

interface SparkPoint {
  v: number | null;
  b: number;
}

const generateInitialSpark = (d: DistanceKey = "city", bwVal: BandwidthVal = 10, isBusy: boolean = false): SparkPoint[] => {
  const b = base(d);
  const targetRtt = rtt(bwVal, d, isBusy);
  const points: SparkPoint[] = [];
  for (let i = 0; i < 18; i++) {
    const jitter = Math.sin(i * 0.8) * (targetRtt * 0.04) + (Math.cos(i * 1.3) * 0.8);
    const v = Math.max(1, Math.round(targetRtt + jitter));
    points.push({ v, b });
  }
  return points;
};

export function VisualizeScreen24({ topicId, continueHref, tracker }: TopicScreenProps) {
  const clock = usePlaybackClock();
  // Simulator parameters
  const [bw, setBw] = useState<BandwidthVal>(10);
  const [distance, setDistance] = useState<DistanceKey>("city");
  const [busy, setBusy] = useState<boolean>(false);
  const [loss, setLoss] = useState<boolean>(false);
  const [paused, setPaused] = useState<boolean>(false);

  // Meter visual flash indicator
  const [chgBw, setChgBw] = useState(false);
  const [chgTh, setChgTh] = useState(false);
  const [chgLt, setChgLt] = useState(false);

  // Banner explanation
  const [banner, setBanner] = useState<{ title: string; text: string; kind: "" | "warn" | "bad" }>({
    title: "Ready",
    text: "The belt always moves at the same speed. Adjust bandwidth, distance, and traffic to monitor live network latency.",
    kind: "",
  });

  // Milestones: 5 learning milestones
  const [milestones, setMilestones] = useState<boolean[]>([false, false, false, false, false]);

  // Sparkline data & stats for dedicated Ping Monitor (pre-seeded for instant wave visibility)
  const [spark, setSpark] = useState<SparkPoint[]>(() => generateInitialSpark("city", 10, false));
  const [latestPing, setLatestPing] = useState<number | null>(15);
  const [avgPing, setAvgPing] = useState<string>("15 ms");
  const [minPing, setMinPing] = useState<number | null>(14);
  const [maxPing, setMaxPing] = useState<number | null>(16);
  const [totalSent, setTotalSent] = useState(1);
  const [totalLost, setTotalLost] = useState(0);

  // Layout mode: wide vs tall
  const [isTall, setIsTall] = useState(false);

  // Simulation references (refs prevent state thrashing during animation loop)
  const simRef = useRef({
    bw: 10 as BandwidthVal,
    d: "city" as DistanceKey,
    busy: false,
    loss: false,
    st: 0,
    acc: 0,
    pingT: 0.6,
    resend: 0,
    quietCount: 0,
    bwSeen: {} as Record<string, Set<number>>,
    pingsReceived: [] as number[],
    pingsSent: 0,
    pingsLost: 0,
    nextId: 1,
  });

  const slotsRef = useRef<MovingSlot[]>([]);
  const retsRef = useRef<ReturnPing[]>([]);
  const fallsRef = useRef<FallingBox[]>([]);
  const pendRef = useRef<PendingTimeout[]>([]);
  const pingQRef = useRef<PingItem[]>([]);

  // SVG render refs
  const svgMapRef = useRef<SVGSVGElement | null>(null);
  const runPathRef = useRef<SVGPathElement | null>(null);
  const movingGRef = useRef<SVGGElement | null>(null);

  // Sync ref with state
  useEffect(() => {
    simRef.current.bw = bw;
    simRef.current.d = distance;
    simRef.current.busy = busy;
    simRef.current.loss = loss;
  }, [bw, distance, busy, loss]);

  // Check screen width for layout
  useEffect(() => {
    setIsTall(false);
  }, []);

  // Flash meter animations on change
  const prevBw = useRef(bw);
  const prevTh = useRef(thr(bw, busy, loss));
  const prevLt = useRef(rtt(bw, distance, busy));

  useEffect(() => {
    if (prevBw.current !== bw) {
      setChgBw(true);
      const timer = setTimeout(() => setChgBw(false), 1300);
      prevBw.current = bw;
      return () => clearTimeout(timer);
    }
  }, [bw]);

  useEffect(() => {
    const curTh = thr(bw, busy, loss);
    if (prevTh.current !== curTh) {
      setChgTh(true);
      const timer = setTimeout(() => setChgTh(false), 1300);
      prevTh.current = curTh;
      return () => clearTimeout(timer);
    }
  }, [bw, busy, loss]);

  useEffect(() => {
    const curLt = rtt(bw, distance, busy);
    if (prevLt.current !== curLt) {
      setChgLt(true);
      const timer = setTimeout(() => setChgLt(false), 1300);
      prevLt.current = curLt;
      return () => clearTimeout(timer);
    }
  }, [bw, distance, busy]);

  // Geometry look-up table (LUT) and path building
  const geometryRef = useRef({
    pathStr: "",
    len: 0,
    lut: [] as [number, number][],
    tx: [88, 172] as [number, number],
    rx: [900, 172] as [number, number],
    labTx: [88, 222] as [number, number],
    labRx: [900, 222] as [number, number],
    qslot: (i: number) => [88, 268 + i * 11] as [number, number],
    qlab: [88, 258] as [number, number],
    anchor: "middle",
    ret: [0, -15] as [number, number],
    qwh: [26, 9] as [number, number],
    info: [490, 368] as [number, number],
  });

  const updateGeometry = useCallback(() => {
    const tall = false;
    // The wide layout gets its node positions computed below; `top` is only
    // used by the (currently unused) tall branch.
    type Pt = [number, number];
    const g = { ...LAY.wide } as typeof LAY.wide & {
      tx: Pt;
      rx: Pt;
      lab: { tx: Pt; rx: Pt };
      qslot: (i: number) => Pt;
      qlab: Pt;
      top: number;
    };
    const n = DIST[distance].rows;
    const gap = g.gap;
    const r = gap / 2;
    let dStr = "";

    if (!tall) {
      const y0 = g.mid - ((n - 1) * gap) / 2;
      const yl = y0 + (n - 1) * gap;
      g.tx = [88, y0];
      g.rx = [900, yl];
      g.lab = { tx: [88, y0 + 50], rx: [900, yl + 50] };
      g.qslot = (i: number) => [88, y0 + 96 + i * 11];
      g.qlab = [88, y0 + 86];
      dStr = "M" + (g.tx[0] + 30) + " " + y0 + " H" + g.xl;
      for (let i = 0; i < n; i++) {
        const right = i % 2 === 0;
        const y = y0 + i * gap;
        dStr += " H" + (right ? g.xr : g.xl);
        if (i < n - 1) {
          dStr += " A" + r + " " + r + " 0 0 " + (right ? 1 : 0) + " " + (right ? g.xr : g.xl) + " " + (y + gap);
        }
      }
      dStr += " H" + (g.rx[0] - 30);
    } else {
      const cx = g.tx[0];
      const y0 = g.top;
      dStr = "M" + cx + " " + (g.tx[1] + 30) + " V" + y0 + " H" + g.xr;
      let y = y0;
      let right = true;
      for (let i = 0; i < n; i++) {
        dStr += " A" + r + " " + r + " 0 0 " + (right ? 1 : 0) + " " + (right ? g.xr : g.xl) + " " + (y + gap);
        y += gap;
        right = !right;
        dStr += " H" + (i < n - 1 ? (right ? g.xr : g.xl) : cx);
      }
      dStr += " V" + (g.rx[1] - 30);
    }

    // Measure length and build LUT
    const tempPath = document.createElementNS("http://www.w3.org/2000/svg", "path");
    tempPath.setAttribute("d", dStr);
    document.body.appendChild(tempPath);
    const totalLen = tempPath.getTotalLength();
    const lutPoints: [number, number][] = [];
    for (let i = 0; i <= totalLen; i += 2) {
      const pt = tempPath.getPointAtLength(i);
      lutPoints.push([pt.x, pt.y]);
    }
    document.body.removeChild(tempPath);

    geometryRef.current = {
      pathStr: dStr,
      len: totalLen,
      lut: lutPoints,
      tx: g.tx,
      rx: g.rx,
      labTx: g.lab.tx,
      labRx: g.lab.rx,
      qslot: g.qslot,
      qlab: g.qlab,
      anchor: g.anchor,
      ret: g.ret,
      qwh: g.qwh,
      info: g.info,
    };
  }, [distance]);

  useEffect(() => {
    updateGeometry();
    // Clear in-flight items on distance or layout resize
    slotsRef.current = [];
    retsRef.current = [];
    fallsRef.current = [];
    pendRef.current = [];
    pingQRef.current = [];
  }, [updateGeometry]);

  const atPoint = (distPx: number): [number, number] => {
    const { lut, len } = geometryRef.current;
    if (!lut.length) return [0, 0];
    const clamped = Math.max(0, Math.min(len, distPx));
    const idx = Math.min(lut.length - 1, Math.round(clamped / 2));
    return lut[idx] || [0, 0];
  };

  // Milestone triggers
  const markMilestone = useCallback((idx: number) => {
    setMilestones((prev) => {
      if (prev[idx]) return prev;
      const next = [...prev];
      next[idx] = true;
      return next;
    });
  }, []);

  const handleReply = useCallback(
    (o: ReturnPing) => {
      const c = o.ctx;
      const r = o.rtt;
      const v = Math.max(1, Math.round(r + r * (Math.random() * 0.08 - 0.03) + Math.random() * 1.2));
      const s = simRef.current;
      s.pingsReceived.push(v);
      if (s.pingsReceived.length > 20) s.pingsReceived.shift();

      const newAvg = Math.round(s.pingsReceived.reduce((a, b) => a + b, 0) / s.pingsReceived.length);
      setAvgPing(`${newAvg} ms`);
      setLatestPing(v);
      setMinPing((prev) => (prev === null ? v : Math.min(prev, v)));
      setMaxPing((prev) => (prev === null ? v : Math.max(prev, v)));

      setSpark((prev) => {
        const next = [...prev, { v, b: base(c.d) }];
        if (next.length > 20) next.shift();
        return next;
      });

      // Milestone 1: quiet belt measured
      if (!c.busy) {
        s.quietCount++;
        if (s.quietCount >= 2) markMilestone(0);
        s.bwSeen[c.d] = s.bwSeen[c.d] || new Set();
        s.bwSeen[c.d].add(c.bw);
        if (s.bwSeen[c.d].size >= 2) markMilestone(1);
      }
      // Milestone 3: longer belt (continent)
      if (c.d === "cont") markMilestone(2);
      // Milestone 4: crowded belt (busy)
      if (c.busy) markMilestone(3);
    },
    [markMilestone]
  );

  const handleTimeout = useCallback((c: { bw: BandwidthVal; d: DistanceKey; busy: boolean; loss: boolean }) => {
    const s = simRef.current;
    s.pingsLost++;
    setTotalLost((cnt) => cnt + 1);
    setLatestPing(null);

    setSpark((prev) => {
      const next = [...prev, { v: null, b: base(c.d) }];
      if (next.length > 20) next.shift();
      return next;
    });
  }, []);

  // Animation frame loop
  useEffect(() => {
    let animId: number;
    let lastTime = clock.now();

    const loop = (currentTime: number) => {
      const dt = Math.min((currentTime - lastTime) / 1000, 0.05 * clock.rate);
      lastTime = currentTime;

      if (!paused && geometryRef.current.len > 0) {
        const s = simRef.current;
        const geom = geometryRef.current;
        s.st += dt;

        // Belt animation offset
        if (runPathRef.current) {
          runPathRef.current.style.strokeDashoffset = (-(s.st * V) % 16).toFixed(1);
        }

        // Spawn slots
        s.acc += dt * V;
        const gap = GAPPX[s.bw];
        while (s.acc >= gap) {
          s.acc -= gap;
          let kind: "yours" | "oth" | "ping" | "rs" = "yours";
          const readyIdx = pingQRef.current.findIndex((p) => s.st >= p.ready);
          let pingData: PingItem | null = null;

          if (readyIdx >= 0) {
            kind = "ping";
            pingData = pingQRef.current.splice(readyIdx, 1)[0];
          } else if (s.resend > 0) {
            kind = "rs";
            s.resend--;
          } else if (s.busy && Math.random() < OTHERS) {
            kind = "oth";
          }

          const slotObj: MovingSlot = {
            id: s.nextId++,
            d: 0,
            kind,
          };

          if (kind === "ping" && pingData) {
            slotObj.ctx = pingData.ctx;
            slotObj.rtt = pingData.rtt;
            slotObj.lost = s.loss && Math.random() < VIS_LOSS;
          } else if (kind === "yours" || kind === "rs") {
            slotObj.lost = s.loss && Math.random() < VIS_LOSS;
          }

          if (slotObj.lost) {
            slotObj.lostAt = geom.len * (0.25 + Math.random() * 0.5);
          }

          slotsRef.current.push(slotObj);
        }

        // Spawn ping
        s.pingT -= dt;
        if (s.pingT <= 0) {
          s.pingT += PING_EVERY;
          s.pingsSent++;
          setTotalSent((cnt) => cnt + 1);

          const ctx = { bw: s.bw, d: s.d, busy: s.busy, loss: s.loss };
          const w = (queueMs(s.bw, s.busy) / 1000) * WAIT_K;
          const topSlot = Math.max(QSLOTS[s.bw] * (s.busy ? 1 : 0) - 1, 0);
          const posA = geom.qslot(topSlot);
          pingQRef.current.push({
            id: s.nextId++,
            ctx,
            rtt: rtt(s.bw, s.d, s.busy),
            ready: s.st + w,
            t0: s.st,
            w,
            top: topSlot,
            x: posA[0],
            y: posA[1],
          });
        }

        // Advance pings waiting in queue
        pingQRef.current.forEach((p) => {
          const f = p.w > 0 ? Math.min((s.st - p.t0) / p.w, 1) : 1;
          const a = geom.qslot(p.top);
          const b = geom.qslot(0);
          p.x = a[0] + (b[0] - a[0]) * f;
          p.y = a[1] + (b[1] - a[1]) * f;
        });

        // Advance slots
        slotsRef.current = slotsRef.current.filter((o) => {
          o.d += V * dt;
          if (o.lost && !o.dropped && o.d >= (o.lostAt || 0)) {
            const p = atPoint(o.d);
            fallsRef.current.push({ id: s.nextId++, kind: o.kind, x: p[0], y: p[1], t: 0 });
            o.dropped = true;
            o.lost = false;
            if (o.kind === "ping") {
              pendRef.current.push({ at: s.st + (2 * geom.len) / V, ctx: o.ctx! });
            } else {
              s.resend++;
              if (s.loss) markMilestone(4);
            }
          }

          if (o.d >= geom.len) {
            if (o.kind === "ping" && !o.dropped) {
              retsRef.current.push({ id: s.nextId++, d: geom.len, ctx: o.ctx!, rtt: o.rtt! });
            }
            return false;
          }
          return true;
        });

        // Advance returns
        retsRef.current = retsRef.current.filter((o) => {
          o.d -= V * dt;
          if (o.d <= 0) {
            handleReply(o);
            return false;
          }
          return true;
        });

        // Advance falls
        fallsRef.current = fallsRef.current.filter((f) => {
          f.t += dt;
          return f.t <= 0.8;
        });

        // Advance pending timeouts
        pendRef.current = pendRef.current.filter((x) => {
          if (s.st >= x.at) {
            handleTimeout(x.ctx);
            return false;
          }
          return true;
        });

        // Directly update moving SVG elements via DOM for smooth 60fps performance without React re-renders
        if (movingGRef.current) {
          let svgHtml = "";

          // Pings in queue
          pingQRef.current.forEach((p) => {
            svgHtml += `<g class="vz24-sl ping" transform="translate(${p.x.toFixed(1)}, ${p.y.toFixed(1)})">
              <rect class="o" x="-7.5" y="-7.5" width="15" height="15" rx="3"></rect>
              <g class="bx">
                <rect class="c" x="-6" y="-6" width="12" height="12" rx="2"></rect>
                <rect class="h" x="-6" y="-6" width="12" height="3.2" rx="1"></rect>
              </g>
            </g>`;
          });

          // Slots on belt
          slotsRef.current.forEach((o) => {
            if (o.dropped) return;
            const pt = atPoint(o.d);
            svgHtml += `<g class="vz24-sl ${o.kind}" transform="translate(${pt[0].toFixed(1)}, ${pt[1].toFixed(1)})">
              <rect class="o" x="-7.5" y="-7.5" width="15" height="15" rx="3"></rect>
              <g class="bx">
                <rect class="c" x="-6" y="-6" width="12" height="12" rx="2"></rect>
                <rect class="h" x="-6" y="-6" width="12" height="3.2" rx="1"></rect>
              </g>
            </g>`;
          });

          // Returning pings
          retsRef.current.forEach((o) => {
            const pt = atPoint(o.d);
            const rx = pt[0] + geom.ret[0];
            const ry = pt[1] + geom.ret[1];
            svgHtml += `<g class="vz24-rp" transform="translate(${rx.toFixed(1)}, ${ry.toFixed(1)})">
              <circle r="5"></circle>
            </g>`;
          });

          // Falling boxes
          fallsRef.current.forEach((f) => {
            const yPos = f.y + f.t * 40;
            const rot = f.t * 90;
            const op = (1 - f.t / 0.8).toFixed(2);
            svgHtml += `<g class="vz24-sl ${f.kind} vz24-fall" transform="translate(${f.x.toFixed(1)}, ${yPos.toFixed(1)}) rotate(${rot.toFixed(1)})" style="opacity: ${op}">
              <rect class="o" x="-7.5" y="-7.5" width="15" height="15" rx="3"></rect>
              <g class="bx">
                <rect class="c" x="-6" y="-6" width="12" height="12" rx="2"></rect>
                <rect class="h" x="-6" y="-6" width="12" height="3.2" rx="1"></rect>
              </g>
            </g>`;
          });

          movingGRef.current.innerHTML = svgHtml;
        }
      }

      animId = clock.frame(loop);
    };

    animId = clock.frame(loop);
    return () => cancelAnimationFrame(animId);
  }, [paused, handleReply, handleTimeout]);

  // Contextual banner feedback updater
  const updateBanner = (type: "bw" | "d" | "busy" | "loss", oldVal: unknown) => {
    const r = Math.round(rtt(bw, distance, busy));
    const th = fm(thr(bw, busy, loss));
    if (type === "bw") {
      const oldBw = oldVal as BandwidthVal;
      if (busy) {
        setBanner({
          title: bw > oldBw ? "Shorter wait" : "Longer wait",
          text: `The queue clears ${bw > oldBw ? "faster" : "slower"}. Round trip: ${r} ms.`,
          kind: bw > oldBw ? "" : "warn",
        });
      } else {
        setBanner({
          title: bw > oldBw ? "More bandwidth" : "Less bandwidth",
          text: `Throughput: ${th} Mbps. Latency stays ${r} ms.`,
          kind: "",
        });
      }
    } else if (type === "d") {
      const oldD = oldVal as DistanceKey;
      setBanner({
        title: `A ${DIST[distance].km > DIST[oldD].km ? "longer" : "shorter"} belt`,
        text: `Same bandwidth. Latency is now ${r} ms.`,
        kind: "",
      });
    } else if (type === "busy") {
      if (busy) {
        setBanner({
          title: "The belt is crowded",
          text: `Boxes queue. Latency ${r} ms, throughput ${th} Mbps.`,
          kind: "warn",
        });
      } else {
        setBanner({
          title: "The crowd has gone",
          text: `Latency is back to ${r} ms.`,
          kind: "",
        });
      }
    } else if (type === "loss") {
      if (loss) {
        setBanner({
          title: "Boxes are falling off",
          text: `Resends use slots. Throughput: ${th} Mbps.`,
          kind: "warn",
        });
      } else {
        setBanner({
          title: "No more losses",
          text: "Every box arrives first time.",
          kind: "",
        });
      }
    }
  };

  // Real-time telemetry update so the oscilloscope wave immediately reflects user parameter changes
  const recordTelemetryEvent = (targetBw: BandwidthVal, targetDist: DistanceKey, targetBusy: boolean, targetLoss: boolean) => {
    const b = base(targetDist);
    const expected = rtt(targetBw, targetDist, targetBusy);
    const jitter = (Math.random() * 2 - 1) * Math.max(1, expected * 0.04);
    const v = targetLoss && Math.random() < 0.25 ? null : Math.max(1, Math.round(expected + jitter));
    setSpark((prev) => {
      const next = [...prev, { v, b }];
      if (next.length > 24) next.shift();
      return next;
    });
    if (v !== null) {
      setLatestPing(v);
      setMinPing((prev) => (prev === null ? v : Math.min(prev, v)));
      setMaxPing((prev) => (prev === null ? v : Math.max(prev, v)));
    }
  };

  // Reset simulation function
  const handleReset = () => {
    setBw(10);
    setDistance("city");
    setBusy(false);
    setLoss(false);
    simRef.current.bw = 10;
    simRef.current.d = "city";
    simRef.current.busy = false;
    simRef.current.loss = false;
    simRef.current.resend = 0;
    simRef.current.pingT = 0.6;
    simRef.current.pingsReceived = [];
    simRef.current.pingsSent = 0;
    simRef.current.pingsLost = 0;
    slotsRef.current = [];
    retsRef.current = [];
    fallsRef.current = [];
    pendRef.current = [];
    pingQRef.current = [];
    const initialPoints = generateInitialSpark("city", 10, false);
    setSpark(initialPoints);
    setLatestPing(15);
    setAvgPing("15 ms");
    setMinPing(14);
    setMaxPing(16);
    setTotalSent(1);
    setTotalLost(0);
    setBanner({
      title: "Ready",
      text: "The belt always moves at the same speed. Adjust bandwidth, distance, and traffic to monitor live network latency.",
      kind: "",
    });
  };

  // Calculations for display
  const currentRtt = rtt(bw, distance, busy);
  const currentThr = thr(bw, busy, loss);
  const rttQuality = qual(currentRtt);

  // Breakdown bar calculations
  const ls = loss ? LOSS : 0;
  const myShare = bw * share(busy);
  const segContent = currentThr;
  const segHeader = myShare * HDR;
  const segResends = myShare * ls;
  const segOthers = bw * (1 - share(busy));

  const geom = geometryRef.current;
  const hopsCount = DIST[distance].hops;
  const queueActiveSlots = busy ? QSLOTS[bw] : 0;

  // Calibrated Logarithmic Sparkline: 1ms to 1000ms across 160px viewBox height
  // 1ms = y:140, 10ms = y:100, 100ms = y:60, 1000ms = y:20
  const sparkY = (val: number) => {
    const logVal = Math.log10(Math.max(val, 1));
    return 140 - (logVal / 3) * 120;
  };
  const lastBase = spark.length ? spark[spark.length - 1].b : base(distance);
  const baselineY = Math.max(20, Math.min(140, sparkY(lastBase)));

  // Build SVG Paths for the Oscilloscope Curve and Gradient Fill Area
  let sparkLinePath = "";
  let sparkAreaPath = "";
  let penDown = false;
  let firstX = 0;
  let lastX = 0;

  spark.forEach((pt, i) => {
    const x = 46 + (spark.length > 1 ? (i / (spark.length - 1)) * 280 : 140);
    if (pt.v === null) {
      penDown = false;
      return;
    }
    const y = Math.max(20, Math.min(140, sparkY(pt.v)));
    if (!penDown) {
      sparkLinePath += `M ${x.toFixed(1)} ${y.toFixed(1)} `;
      sparkAreaPath += `M ${x.toFixed(1)} 140 L ${x.toFixed(1)} ${y.toFixed(1)} `;
      firstX = x;
      penDown = true;
    } else {
      sparkLinePath += `L ${x.toFixed(1)} ${y.toFixed(1)} `;
      sparkAreaPath += `L ${x.toFixed(1)} ${y.toFixed(1)} `;
    }
    lastX = x;
  });

  if (penDown && sparkAreaPath) {
    sparkAreaPath += `L ${lastX.toFixed(1)} 140 Z`;
  }

  const lossPct = totalSent > 0 ? Math.round((totalLost / totalSent) * 100) : (loss ? 5 : 0);

  return (
    <div className="vz24">
      {/* 1. LMS Standard Step Tracker */}
      <StepTracker
        current="visualize"
        label={tracker.label}
        exitHref={tracker.exitHref}
        progressPct={40}
        xp={tracker.xp}
      />

      {/* 2. Operations Console Layout (Matches 1.1) */}
      <div className="vz24-main">
        {/* Left Column: Stage & Canvas */}
        <section className="vz24-stage">
          <header className="vz24-top">
            <div className="vz24-title">
              <div className="vz24-kicker">
                <i />
                Visualization · Topic 2.4
              </div>
              <h1 className="disp">The packet conveyor</h1>
              <p>Change bandwidth, distance, traffic and loss, and watch how packets fill the wire.</p>
            </div>
          </header>

          <div className={`vz24-canvas${paused ? " paused" : ""}`}>
            {/* Top Toolbar */}
            <div className="vz24-canvas-bar">
              <span className="network-ready">
                <i />
                {paused ? "Paused" : "Ready"}
              </span>

              <div className="vz24-tools">
                <button className="network-viz-secondary"
                  type="button"
                 
                  onClick={handleReset}
                  aria-label="Reset simulation"
                  title="Reset simulation"
                >Reset</button>
                <button className="network-viz-primary" type="button" onClick={() => { simRef.current.pingT = 0; setPaused(false); }}>Send</button>
              </div>

              <span className="vz24-count mono">
                {DIST[distance].name.toUpperCase()} · {busy ? "BUSY" : "QUIET"} · {bw} MBPS
              </span>
            </div>

            {/* Parameter Control Bar */}
            <div className="vz24-controlbar">
              {/* Bandwidth Chips */}
              <div className="vz24-controlgroup">
                <span className="vz24-lb">BANDWIDTH</span>
                <div className="vz24-chips" role="radiogroup" aria-label="Bandwidth">
                  {([
                    [10, "10 Mbps", "#a78bfa"],
                    [50, "50 Mbps", "#8b5cf6"],
                    [200, "200 Mbps", "#6d28d9"],
                  ] as const).map(([val, label, col]) => (
                    <button
                      key={val}
                      type="button"
                      role="radio"
                      aria-checked={bw === val}
                      className={`vz24-chip${bw === val ? " on" : ""}`}
                      style={{ ["--c" as string]: col }}
                      onClick={() => {
                        if (bw === val) return;
                        const old = bw;
                        setBw(val);
                        updateBanner("bw", old);
                        recordTelemetryEvent(val, distance, busy, loss);
                      }}
                    >
                      <i />
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Distance Chips */}
              <div className="vz24-controlgroup">
                <span className="vz24-lb">DISTANCE</span>
                <div className="vz24-chips" role="radiogroup" aria-label="Distance">
                  {([
                    ["city", "Same city", "#34d399"],
                    ["country", "Across a country", "#38bdf8"],
                    ["cont", "Another continent", "#1764ed"],
                  ] as const).map(([val, label, col]) => (
                    <button
                      key={val}
                      type="button"
                      role="radio"
                      aria-checked={distance === val}
                      className={`vz24-chip${distance === val ? " on" : ""}`}
                      style={{ ["--c" as string]: col }}
                      onClick={() => {
                        if (distance === val) return;
                        const old = distance;
                        setDistance(val);
                        updateBanner("d", old);
                        recordTelemetryEvent(bw, val, busy, loss);
                      }}
                    >
                      <i />
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Traffic Chips */}
              <div className="vz24-controlgroup">
                <span className="vz24-lb">TRAFFIC</span>
                <div className="vz24-chips" role="radiogroup" aria-label="Traffic">
                  {([
                    [false, "Quiet", "#94a3b8"],
                    [true, "Busy", "#8b5cf6"],
                  ] as const).map(([val, label, col]) => (
                    <button
                      key={String(val)}
                      type="button"
                      role="radio"
                      aria-checked={busy === val}
                      className={`vz24-chip${busy === val ? " on" : ""}`}
                      style={{ ["--c" as string]: col }}
                      onClick={() => {
                        if (busy === val) return;
                        const old = busy;
                        setBusy(val);
                        updateBanner("busy", old);
                        recordTelemetryEvent(bw, distance, val, loss);
                      }}
                    >
                      <i />
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Loss Chips */}
              <div className="vz24-controlgroup">
                <span className="vz24-lb">PACKET LOSS</span>
                <div className="vz24-chips" role="radiogroup" aria-label="Packet loss">
                  {([
                    [false, "None", "#94a3b8"],
                    [true, "Some", "#ef4444"],
                  ] as const).map(([val, label, col]) => (
                    <button
                      key={String(val)}
                      type="button"
                      role="radio"
                      aria-checked={loss === val}
                      className={`vz24-chip${loss === val ? " on" : ""}`}
                      style={{ ["--c" as string]: col }}
                      onClick={() => {
                        if (loss === val) return;
                        const old = loss;
                        setLoss(val);
                        updateBanner("loss", old);
                        recordTelemetryEvent(bw, distance, busy, val);
                      }}
                    >
                      <i />
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              <SpeedControl clock={clock} />
            </div>

            {/* Conveyor Belt SVG Map - Roomy & Expanded */}
            <div className="vz24-netwrap">
              <svg
                ref={svgMapRef}
                className="vz24-map"
                viewBox={LAY.wide.vb}
                role="img"
                aria-label="A conveyor belt carries slots from sender to receiver through router stations."
              >
                {/* Static Path and Stations */}
                <g>
                  {geom.pathStr && (
                    <>
                      <path
                        className="vz24-retl"
                        d={geom.pathStr}
                        transform={`translate(${geom.ret[0]}, ${geom.ret[1]})`}
                      />
                      <path className="vz24-beltedge" d={geom.pathStr} />
                      <path className="vz24-belt" d={geom.pathStr} />
                      <path ref={runPathRef} className="vz24-beltrun" d={geom.pathStr} />

                      {/* Router stations */}
                      {Array.from({ length: hopsCount }).map((_, i) => {
                        const pt = atPoint((geom.len * (i + 0.5)) / hopsCount);
                        return (
                          <rect
                            key={`stn-${i}`}
                            className="vz24-stn"
                            x={pt[0] - 5}
                            y={pt[1] - 17}
                            width={10}
                            height={6}
                            rx={2}
                          />
                        );
                      })}

                      {/* Sender queue slots */}
                      {Array.from({ length: 8 }).map((_, i) => {
                        const c = geom.qslot(i);
                        const w = geom.qwh;
                        const isOn = i < queueActiveSlots;
                        return (
                          <rect
                            key={`q-${i}`}
                            className={`vz24-slot${isOn ? " on" : ""}`}
                            x={c[0] - w[0] / 2}
                            y={c[1] - w[1] / 2}
                            width={w[0]}
                            height={w[1]}
                            rx={2}
                          />
                        );
                      })}

                      {/* Queue Label */}
                      <text className="vz24-qlab" x={geom.qlab[0]} y={geom.qlab[1]} textAnchor="middle">
                        QUEUE
                      </text>

                      {/* Path info label */}
                      <text
                        className="vz24-info"
                        x={geom.info[0]}
                        y={geom.info[1]}
                        textAnchor="middle"
                      >
                        {bw} Mbps · {DIST[distance].km.toLocaleString("en")} km · {hopsCount} routers
                      </text>
                    </>
                  )}
                </g>

                {/* Animated In-Flight Entities (Slots, Boxes, Drops, Replies) */}
                <g ref={movingGRef}></g>

                {/* Sender & Receiver Docks */}
                <g>
                  {/* Sender Dock */}
                  <g className="vz24-dock" transform={`translate(${geom.tx[0]}, ${geom.tx[1]})`}>
                    <rect className="b" x={-30} y={-30} width={60} height={60} rx={14} />
                    <g className="ic">
                      <path d="M-12 10h24M-12 10v-14l12-8 12 8v14M-4 10v-8h8v8" />
                    </g>
                    <text
                      className="vz24-nname"
                      x={geom.labTx[0] - geom.tx[0]}
                      y={geom.labTx[1] - geom.tx[1]}
                      textAnchor={geom.anchor as any}
                    >
                      Sender
                    </text>
                    <text
                      className="vz24-nsub"
                      x={geom.labTx[0] - geom.tx[0]}
                      y={geom.labTx[1] - geom.tx[1] + 16}
                      textAnchor={geom.anchor as any}
                    >
                      192.168.1.10
                    </text>
                  </g>

                  {/* Receiver Dock */}
                  <g className="vz24-dock rx" transform={`translate(${geom.rx[0]}, ${geom.rx[1]})`}>
                    <rect className="b" x={-30} y={-30} width={60} height={60} rx={14} />
                    <g className="ic">
                      <path d="M-13 -6l13-8 13 8v16h-26zM-13 -6l13 8 13-8M0 2v16" />
                    </g>
                    <text
                      className="vz24-nname"
                      x={geom.labRx[0] - geom.rx[0]}
                      y={geom.labRx[1] - geom.rx[1]}
                      textAnchor={geom.anchor as any}
                    >
                      Receiver
                    </text>
                    <text
                      className="vz24-nsub"
                      x={geom.labRx[0] - geom.rx[0]}
                      y={geom.labRx[1] - geom.rx[1] + 16}
                      textAnchor={geom.anchor as any}
                    >
                      {DIST[distance].ip}
                    </text>
                  </g>
                </g>
              </svg>
            </div>

            {/* Map Legend */}
            <div className="vz24-legend" aria-hidden="true">
              <span><i className="ly" />Your file</span>
              <span><i className="lo" />Other senders</span>
              <span><i className="lp" />Ping</span>
              <span><i className="lf" />Lost</span>
              <span><i className="lr" />Sent again</span>
              <span><i className="le" />Empty slot</span>
            </div>

            {/* 5-Milestone Stepper under canvas */}
            <ol className="vz24-steps">
              {MILESTONES.map((m, idx) => {
                const isDone = milestones[idx];
                return (
                  <li key={m.id} className={isDone ? "done" : "todo"} title={m.desc}>
                    <span className="vz24-step-ic">
                      <Icon name={isDone ? "ic-check" : "ic-radar"} size={13} />
                    </span>
                    <div>
                      <b>{m.title}</b>
                    </div>
                    <div className="vz24-step-bar">
                      <i style={{ width: isDone ? "100%" : "0%" }}></i>
                    </div>
                  </li>
                );
              })}
            </ol>
          </div>
        </section>

        {/* Right Sidebar: Metrics on Right + Dedicated Ping Monitor */}
        <aside className="vz24-side">
          {/* Card 1: Network Metrics & Slot Allocation */}
          <section className="vz24-panel">
            <div className="vz24-ph">
              Network Metrics
              <span className="vz24-tag">{bw} MBPS</span>
            </div>

            {/* The 3 Real-Time Meters (Bandwidth, Throughput, Latency) */}
            <div className="vz24-meters">
              <div className={`vz24-meter${chgBw ? " chg" : ""}`} style={{ ["--mc" as string]: "#8b5cf6" }}>
                <span>BANDWIDTH</span>
                <b>{bw} Mbps</b>
                <small>Link capacity</small>
              </div>

              <div className={`vz24-meter${chgTh ? " chg" : ""}`} style={{ ["--mc" as string]: "#f59e0b" }}>
                <span>THROUGHPUT</span>
                <b>{fm(currentThr)} Mbps</b>
                <small>Actual data</small>
              </div>

              <div
                className={`vz24-meter ${rttQuality}${chgLt ? " chg" : ""}`}
                style={{ ["--mc" as string]: "#06b6d4" }}
              >
                <span>LATENCY</span>
                <b>{Math.round(currentRtt)} ms</b>
                <small>Round-trip</small>
              </div>
            </div>

            {/* What Fills the Slots */}
            <div className="vz24-slot-sec">
              <div className="vz24-subph">
                <span>Slot Allocation</span>
                <span className="mono">{bw} Mbps Total</span>
              </div>

              <div className="vz24-bar">
                <i style={{ width: `${((segContent / bw) * 100).toFixed(2)}%`, background: "#f59e0b" }} />
                <i style={{ width: `${((segHeader / bw) * 100).toFixed(2)}%`, background: "#94a3b8" }} />
                <i style={{ width: `${((segResends / bw) * 100).toFixed(2)}%`, background: "#ef4444" }} />
                <i style={{ width: `${((segOthers / bw) * 100).toFixed(2)}%`, background: "#8b5cf6" }} />
              </div>

              <div className="vz24-bk">
                <i className="sw" style={{ background: "#f59e0b" }} />
                <span>Your file</span>
                <b>{fm(segContent)} Mbps</b>

                <i className="sw" style={{ background: "#94a3b8" }} />
                <span>Headers</span>
                <b>{fm(segHeader)} Mbps</b>

                <i className="sw" style={{ background: "#ef4444" }} />
                <span>Resends</span>
                <b>{fm(segResends)} Mbps</b>

                <i className="sw" style={{ background: "#8b5cf6" }} />
                <span>Other traffic</span>
                <b>{fm(segOthers)} Mbps</b>
              </div>
            </div>
          </section>

          {/* Card 2: Dedicated Graphical Ping Monitor (Oscilloscope Chart & Telemetry Stats) */}
          <section className={`vz24-panel vz24-ping-panel${paused ? " paused" : ""}`}>
            <div className="vz24-ph">
              Ping Telemetry Monitor
              <span className="vz24-live sm">
                <i />
                {paused ? "paused" : "live"}
              </span>
            </div>

            {/* Top Telemetry Header */}
            <div className="vz24-ping-top">
              <div className="vz24-ping-curr">
                <b>{latestPing !== null ? `${latestPing} ms` : totalLost > 0 ? "TIMEOUT" : "–"}</b>
                <span
                  className={`badge ${latestPing === null
                    ? totalLost > 0
                      ? "bad"
                      : "ok"
                    : qual(latestPing)
                    }`}
                >
                  {latestPing === null
                    ? totalLost > 0
                      ? "Packet Loss"
                      : "Listening"
                    : latestPing < 100
                      ? "Optimal"
                      : latestPing < 300
                        ? "Congested"
                        : "High Delay"}
                </span>
              </div>
              <span className="vz24-ping-host">
                Target: <span className="mono" style={{ color: "#38bdf8" }}>{DIST[distance].ip}</span>
              </span>
            </div>

            {/* High-Resolution Latency Oscilloscope Chart */}
            <div className="vz24-spark-wrap">
              <svg className="vz24-spark" viewBox="0 0 340 160" preserveAspectRatio="none" aria-hidden="true">
                <defs>
                  <linearGradient id="vz24-ping-area-grad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.45" />
                    <stop offset="60%" stopColor="#0284c7" stopOpacity="0.15" />
                    <stop offset="100%" stopColor="#080f24" stopOpacity="0.0" />
                  </linearGradient>
                  <filter id="vz24-neon-glow" x="-20%" y="-20%" width="140%" height="140%">
                    <feDropShadow dx="0" dy="0" stdDeviation="3" floodColor="#38bdf8" floodOpacity="0.8" />
                  </filter>
                  <filter id="vz24-drop-glow" x="-20%" y="-20%" width="140%" height="140%">
                    <feDropShadow dx="0" dy="0" stdDeviation="2.5" floodColor="#ef4444" floodOpacity="0.85" />
                  </filter>
                </defs>

                {/* Vertical calibrated grid lines for oscilloscope effect */}
                {[95, 155, 215, 275].map((vx) => (
                  <line
                    key={vx}
                    x1={vx}
                    x2={vx}
                    y1={16}
                    y2={144}
                    stroke="rgba(148, 163, 184, 0.12)"
                    strokeDasharray="2 3"
                  />
                ))}

                {/* Horizontal Calibrated Logarithmic Grid Lines */}
                {[
                  { v: 1000, y: 20, label: "1000ms" },
                  { v: 100, y: 60, label: "100ms" },
                  { v: 10, y: 100, label: "10ms" },
                  { v: 1, y: 140, label: "1ms" },
                ].map((g) => (
                  <g key={g.v}>
                    <line
                      x1={42}
                      x2={334}
                      y1={g.y}
                      y2={g.y}
                      stroke="rgba(148, 163, 184, 0.22)"
                      strokeDasharray="2 3"
                    />
                    <text x={4} y={g.y + 3.5} fill="#94a3b8" fontSize={9.5} fontWeight={400} fontFamily="monospace">
                      {g.label}
                    </text>
                  </g>
                ))}

                {/* Normal Physical Propagation Baseline */}
                <line
                  x1={42}
                  x2={334}
                  y1={baselineY}
                  y2={baselineY}
                  stroke="#10b981"
                  strokeDasharray="4 3"
                  strokeWidth="1.6"
                  opacity="0.95"
                />
                <text
                  x={330}
                  y={baselineY - 4}
                  textAnchor="end"
                  fill="#34d399"
                  fontSize={9.5}
                  fontWeight={400}
                  fontFamily="monospace"
                >
                  normal ({Math.round(lastBase)}ms)
                </text>

                {/* Area Fill Under Latency Curve */}
                {sparkAreaPath && <path d={sparkAreaPath} fill="url(#vz24-ping-area-grad)" />}

                {/* Continuous Cyan Glowing Latency Curve Path */}
                {sparkLinePath && (
                  <path
                    d={sparkLinePath}
                    fill="none"
                    stroke="#38bdf8"
                    strokeWidth="2.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    filter="url(#vz24-neon-glow)"
                  />
                )}

                {/* Telemetry Points on Curve */}
                {spark.map((pt, i) => {
                  const x = 46 + (spark.length > 1 ? (i / (spark.length - 1)) * 280 : 140);
                  if (pt.v === null) {
                    return (
                      <g key={i}>
                        <line
                          x1={x}
                          x2={x}
                          y1={20}
                          y2={140}
                          stroke="#ef4444"
                          strokeDasharray="2 2"
                          strokeWidth="1.6"
                          opacity="0.85"
                        />
                        <circle cx={x} cy={140} r={3.5} fill="#ef4444" filter="url(#vz24-drop-glow)" />
                        <text
                          x={x}
                          y={16}
                          textAnchor="middle"
                          fill="#ef4444"
                          fontSize={9}
                          fontWeight={400}
                          fontFamily="monospace"
                        >
                          DROP
                        </text>
                      </g>
                    );
                  }
                  const y = Math.max(20, Math.min(140, sparkY(pt.v)));
                  const isLatest = i === spark.length - 1;
                  return (
                    <g key={i}>
                      <circle
                        cx={x}
                        cy={y}
                        r={isLatest ? 4.5 : 2.5}
                        fill={isLatest ? "#fff" : "#38bdf8"}
                        stroke="#080f24"
                        strokeWidth="1.2"
                        filter={isLatest ? "url(#vz24-neon-glow)" : undefined}
                      />
                      {isLatest && (
                        <>
                          <circle
                            cx={x}
                            cy={y}
                            r={7}
                            fill="none"
                            stroke="#38bdf8"
                            strokeWidth="1.6"
                            opacity="0.8"
                          >
                            <animate attributeName="r" values="4;12" dur="1.2s" repeatCount="indefinite" />
                            <animate attributeName="opacity" values="0.9;0" dur="1.2s" repeatCount="indefinite" />
                          </circle>
                          {/* Live value badge next to the latest point */}
                          <g transform={`translate(${x > 280 ? x - 44 : x + 8}, ${y < 35 ? y + 16 : y - 10})`}>
                            <rect x="0" y="0" width="38" height="15" rx="4" fill="#0284c7" fillOpacity="0.9" />
                            <text x="19" y="11" textAnchor="middle" fill="#fff" fontSize={9.5} fontWeight={400} fontFamily="monospace">
                              {Math.round(pt.v)}ms
                            </text>
                          </g>
                        </>
                      )}
                    </g>
                  );
                })}
              </svg>
            </div>

            {/* 4-Item Telemetry Stats Row */}
            <div className="vz24-ping-stats">
              <div className="vz24-ping-col">
                <span>Min</span>
                <b>{minPing !== null ? `${minPing} ms` : "–"}</b>
              </div>
              <div className="vz24-ping-col">
                <span>Avg</span>
                <b>{avgPing}</b>
              </div>
              <div className="vz24-ping-col">
                <span>Max</span>
                <b>{maxPing !== null ? `${maxPing} ms` : "–"}</b>
              </div>
              <div className={`vz24-ping-col ${lossPct > 0 ? "bad" : "ok"}`}>
                <span>Loss</span>
                <b>{lossPct}%</b>
              </div>
            </div>
          </section>

          {/* Card 3: Pedagogical Tip Note */}
          <div className="vz24-note">
            <Icon name="ic-bulb" size={15} style={{ stroke: "#d97706", flex: "none", marginTop: 1 }} />
            <p>
              Bandwidth packs slots tightly on the wire. Distance adds physical round-trip time. Congestion forms queues
              at the sender.
            </p>
          </div>
          <SimulationLog event={banner.title + " — " + banner.text} />
        </aside>
      </div>

      {/* 3. Footer Bar (Exact 1.1 Match) */}
      <footer className="vz24-foot">
        <Link href={stageHref({ id: topicId }, "concept")} className="btn vz24-back">
          <Icon name="ic-arrow-l" size={14} style={{ stroke: "currentColor" }} />Back to Concept
        </Link>

        <StageContinue
          topicId={topicId}
          stage="visualize"
          href={continueHref}
          style={{ background: "linear-gradient(120deg,#1d4ed8,#38bdf8)", color: "#fff" }}
          disabled={!milestones.every(Boolean)}
        >
          Continue to Game<Icon name="ic-arrow" size={15} style={{ stroke: "#fff" }} />
        </StageContinue>
      </footer>
    </div>
  );
}

export default VisualizeScreen24;
