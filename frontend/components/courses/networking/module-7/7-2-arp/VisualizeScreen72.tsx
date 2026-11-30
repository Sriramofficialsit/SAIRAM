"use client";

import { SimulationLog } from "../../shared/simulationFeedback";
import { SpeedControl, usePlaybackClock } from "../../shared/playbackSpeed";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Icon } from "@/components/Icon";
import { StepTracker } from "@/components/courses/networking/shared/StepTracker";
import { StageContinue } from "@/components/courses/networking/shared/StageContinue";
import { stageHref } from "@/lib/learn";
import type { TopicScreenProps } from "@/components/courses/networking/shared/topicScreen";
import "./visualize72.css";
import "../../visualize-actions.css";

/* ==========================================================================
   Topology & Constants
   ========================================================================== */

const M = (n: string) => `00:1a:2b:3c:4d:${n}`;
const BC = "ff:ff:ff:ff:ff:ff";
const FR = 15; // Cache freshness threshold in seconds
const SPEED = 0.6; // Simulation playback speed factor

export interface Device {
  k: "s" | "d" | "a" | "r";
  n: string;
  ip: string;
  mac: string;
  x: number;
  y: number;
  ic: "lap" | "pc" | "prn" | "att" | "rt";
}

const DEV: readonly Device[] = [
  { k: "s", n: "Laptop", ip: "192.168.1.10", mac: M("0a"), x: 110, y: 295, ic: "lap" },
  { k: "d", n: "Desktop PC", ip: "192.168.1.20", mac: M("14"), x: 820, y: 175, ic: "pc" },
  { k: "d", n: "Printer", ip: "192.168.1.30", mac: M("1e"), x: 820, y: 295, ic: "prn" },
  { k: "a", n: "Attacker", ip: "192.168.1.66", mac: M("66"), x: 820, y: 415, ic: "att" },
  { k: "r", n: "Router", ip: "192.168.1.1", mac: M("01"), x: 460, y: 150, ic: "rt" },
] as const;

const SW: [number, number] = [460, 295];
const IN: [number, number] = [790, 55];
const P = (i: number): [number, number] => [DEV[i].x, DEV[i].y];

export interface Destination {
  l: string;
  ip: string;
  dev?: number;
}

const DESTS: readonly Destination[] = [
  { l: "Desktop .20", ip: "192.168.1.20", dev: 1 },
  { l: "Printer .30", ip: "192.168.1.30", dev: 2 },
  { l: "192.168.2.5", ip: "192.168.2.5" },
  { l: "203.0.113.5", ip: "203.0.113.5" },
  { l: "8.8.8.8", ip: "8.8.8.8" },
] as const;

const TIPS = [
  "Press Desktop .20. The laptop cache is empty, so it has to ask.",
  "Send to Desktop .20 again. The answer is cached, so there is no broadcast.",
  "Pick 8.8.8.8 or another remote address and watch who the laptop asks.",
  "Press Wait 20 s, then send to Desktop .20 again.",
  "Press ARP spoof, then turn on DAI or Static entry and press it again.",
];

const sh = (m: string) => "…:" + m.slice(-2);
const byMac = (m: string) => DEV.findIndex((d) => d.mac === m);
const L2 = (a: [number, number], b: [number, number]) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/* ==========================================================================
   Data Types
   ========================================================================== */

export interface CacheEntry {
  ip: string;
  mac: string;
  t0: number;
  forged?: boolean;
  stat?: boolean;
}

export interface DecisionInfo {
  same: string;
  ask: string;
  go: string;
}

export interface MessageInfo {
  t: "req" | "rep" | "forged" | "frame";
  uni?: number;
  tip?: string;
  tmac?: string;
  dst?: string;
  dn?: string;
  ip?: string;
  mac?: string;
}

interface AnimMsg {
  label: string;
  cls: string;
  a: [number, number];
  b: [number, number];
  l: number;
  t0: number;
  d: number;
  ta: number;
  tb: number;
  fr: string;
  to: string;
}

interface AnimStatus {
  t: number;
  dev: string;
  x: string;
  k: "ok" | "info" | "bad" | "mute";
}

interface AnimEvent {
  t: number;
  fn?: () => void;
  ti?: string;
  x?: string;
  k?: "ok" | "info" | "bad" | "warn";
  dn?: number[];
}

/* ==========================================================================
   Component: VisualizeScreen72
   ========================================================================== */

export function VisualizeScreen72({ topicId = "7-2", continueHref, tracker }: TopicScreenProps) {
  const clock = usePlaybackClock();
  /* Simulation state */
  const [time, setTime] = useState<number>(0);
  const [counts, setCounts] = useState<{ b: number; d: number }>({ b: 0, d: 0 });
  const [laptopCache, setLaptopCache] = useState<CacheEntry[]>([]);
  const [routerCache, setRouterCache] = useState<CacheEntry[]>([]);
  const [dec, setDec] = useState<DecisionInfo | null>(null);
  const [msg, setMsg] = useState<MessageInfo | null>(null);
  const [lastDest, setLastDest] = useState<number>(0);
  const [df, setDf] = useState<{ dai: boolean; stat: boolean; tls: boolean }>({
    dai: false,
    stat: false,
    tls: false,
  });
  const [done, setDone] = useState<boolean[]>([false, false, false, false, false]);

  /* Playback runtime state */
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isPaused, setIsPaused] = useState<boolean>(false);

  /* Live animation state driven by RAF */
  const [pkVisuals, setPkVisuals] = useState<Array<{ transform: string; opacity: number; display: string }>>([]);
  const [activeHot, setActiveHot] = useState<Record<string, boolean>>({});
  const [liveStatuses, setLiveStatuses] = useState<Record<string, { text: string; k: string }>>({});
  const [switchStatus, setSwitchStatus] = useState<string>("");

  /* Animation loop refs */
  const animTokRef = useRef<number>(0);
  const isPlayingRef = useRef<boolean>(false);
  const isPausedRef = useRef<boolean>(false);
  const animFrameRef = useRef<number>(0);
  const lastTimeRef = useRef<number>(0);
  const clockRef = useRef<number>(0);
  const activePlanRef = useRef<{ msgs: AnimMsg[]; sts: AnimStatus[]; evs: AnimEvent[] } | null>(null);
  const loopRef = useRef<() => void>(() => {});
  const msgsRef = useRef<AnimMsg[]>([]);
  const stsRef = useRef<AnimStatus[]>([]);
  const evsRef = useRef<AnimEvent[]>([]);
  const eviRef = useRef<number>(0);
  const tEndRef = useRef<number>(0);

  /* Send parent integration event */
  const emit = useCallback(
    (type: "next" | "close") => {
      const m = {
        source: "cyberthulir-viz",
        topic: "7.2",
        type,
        tasks: done.slice(),
        xp: done.every(Boolean) ? 50 : done.filter(Boolean).length * 10,
      };
      try {
        if (typeof window !== "undefined" && window.parent !== window) {
          const o =
            (window.location.ancestorOrigins && window.location.ancestorOrigins[0]) ||
            (document.referrer ? new URL(document.referrer).origin : null);
          if (o) window.parent.postMessage(m, o);
        }
      } catch {
        // ignore cross-origin error
      }
      if (typeof document !== "undefined") {
        document.dispatchEvent(new CustomEvent(`viz:${type}`, { detail: m }));
      }
    },
    [done]
  );

  /* Cache entry updater */
  const setCacheEntry = useCallback((isRouter: boolean, ip: string, mac: string, opts?: { forged?: boolean; stat?: boolean }) => {
    const updater = (prev: CacheEntry[]) => {
      const idx = prev.findIndex((e) => e.ip === ip);
      const updated: CacheEntry = {
        ip,
        mac,
        t0: time,
        forged: opts?.forged,
        stat: opts?.stat,
      };
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = updated;
        return next;
      }
      return [...prev, updated];
    };
    if (isRouter) setRouterCache(updater);
    else setLaptopCache(updater);
  }, [time]);

  /* --------------------------------------------------------------------------
     Animation Planner Helpers
     -------------------------------------------------------------------------- */
  const leg = (a: [number, number], b: [number, number], t: number, label: string, cls: string, ta: number, tb: number, fr: string, to: string, msgs: AnimMsg[]): number => {
    const l = L2(a, b);
    const d = Math.max(500, (l - ta - tb) * 2.2);
    msgs.push({ label, cls, a, b, l, t0: t, d, ta, tb, fr, to });
    return t + d;
  };

  const via = (i: number, j: number, t: number, label: string, cls: string, msgs: AnimMsg[]): { a: number; b: number } => {
    const a = leg(P(i), SW, t, label, cls, 34, 54, "d" + i, "sw", msgs);
    const b = leg(SW, P(j), a + 120, label, cls, 54, 34, "sw", "d" + j, msgs);
    return { a, b };
  };

  /* --------------------------------------------------------------------------
     Simulation Logic: Plan Send Frame
     -------------------------------------------------------------------------- */
  const planSend = useCallback(
    (k: number) => {
      setLastDest(k);
      const msgs: AnimMsg[] = [];
      const sts: AnimStatus[] = [];
      const evs: AnimEvent[] = [];

      const Dd = DESTS[k];
      const local = Dd.dev !== undefined;
      const ti = local ? Dd.dev! : 4;
      const tg = DEV[ti];
      const lp = DEV[0];
      const ent = laptopCache.find((e) => e.ip === tg.ip);
      const fresh = ent && (ent.stat || time - ent.t0 < FR);
      const stale = ent && !fresh;

      evs.push({
        t: 0,
        fn: () => {
          setDec({
            same: local ? `Yes · ${Dd.ip} is on 192.168.1.0/24` : `No · ${Dd.ip} is outside 192.168.1.0/24`,
            ask: tg.ip + (local ? "" : " (gateway)"),
            go: "…",
          });
          setMsg(null);
        },
      });

      sts.push({ t: 0, dev: "d0", x: "sending", k: "info" });
      let t = 900;
      let mac: string;

      if (fresh) {
        mac = ent.mac;
        sts.push({ t, dev: "d0", x: "cache hit", k: "ok" });
        t += 600;
      } else if (stale) {
        mac = ent.mac;
        sts.push({ t, dev: "d0", x: "stale: send anyway", k: "info" });
        t += 600;
      } else {
        // Cache miss: ARP request broadcast
        evs.push({
          t,
          fn: () => {
            setCounts((c) => ({ ...c, b: c.b + 1 }));
            setMsg({ t: "req", uni: 0, tip: tg.ip });
          },
        });

        const a = leg(P(0), SW, t, "ARP request", "bc", 34, 54, "d0", "sw", msgs);
        sts.push({ t: a, dev: "sw", x: "FLOOD · BROADCAST", k: "info" });

        let tm = 0;
        [1, 2, 3, 4].forEach((j) => {
          const b = leg(SW, P(j), a + 120, "ARP request", "bc", 54, 34, "sw", "d" + j, msgs);
          sts.push({ t: b, dev: "d" + j, x: j === ti ? "that is me" : "not me", k: j === ti ? "ok" : "mute" });
          tm = Math.max(tm, b);
        });

        if (ti === 4) {
          evs.push({
            t: tm,
            fn: () => {
              setCacheEntry(true, lp.ip, lp.mac);
            },
          });
        }

        // Target unicast ARP reply
        const r = via(ti, 0, tm + 300, "ARP reply", "rp", msgs);
        mac = tg.mac;
        evs.push({
          t: r.a,
          fn: () => {
            setMsg({ t: "rep", tip: tg.ip, tmac: tg.mac });
          },
        });
        evs.push({
          t: r.b,
          fn: () => {
            setCacheEntry(false, tg.ip, tg.mac);
          },
        });
        sts.push({ t: r.b, dev: "d0", x: "cached", k: "ok" });
        t = r.b + 400;
      }

      const oi = byMac(mac);
      const on = oi >= 0 ? DEV[oi].n : "?";
      evs.push({
        t,
        fn: () => {
          setDec((prev) => (prev ? { ...prev, go: `${on} · ${mac}` } : null));
          setMsg({ t: "frame", dst: mac, dn: on, ip: Dd.ip });
        },
      });

      const f = via(0, oi, t, "frame", "rq", msgs);
      let tmax = f.b;

      if (oi === 3) {
        // Intercepted by Attacker
        sts.push({ t: f.b, dev: "d3", x: df.tls ? "sees only encrypted data" : "reads and can change it", k: "bad" });
        const g = via(3, 4, f.b + 500, "frame", "rq", msgs);
        sts.push({ t: g.b, dev: "d4", x: "forwarding", k: "info" });
        tmax = g.b;
        if (!local) {
          const h = leg(P(4), IN, g.b + 250, "IP packet", "rq", 34, 105, "d4", "in", msgs);
          sts.push({ t: h, dev: "in", x: "got it", k: "ok" });
          tmax = h;
        }
      } else {
        // Delivered normally
        sts.push({ t: f.b, dev: "d" + oi, x: "got it", k: "ok" });
        if (!local && oi === 4) {
          const h = leg(P(4), IN, f.b + 300, "IP packet", "rq", 34, 105, "d4", "in", msgs);
          sts.push({ t: f.b, dev: "d4", x: "forwarding", k: "info" }, { t: h, dev: "in", x: "got it", k: "ok" });
          tmax = h;
        }
      }

      if (stale && ent) {
        // Direct unicast check
        const ow = byMac(ent.mac);
        const tp = tmax + 700;
        evs.push({
          t: tp,
          fn: () => {
            setCounts((c) => ({ ...c, d: c.d + 1 }));
            setMsg({ t: "req", uni: 1, dst: ent.mac, tip: tg.ip });
          },
        });
        const v = via(0, ow, tp, "ARP check", "tg", msgs);
        sts.push({ t: v.b, dev: "d" + ow, x: "that is me", k: "ok" });
        const rr = via(ow, 0, v.b + 250, "ARP reply", "rp", msgs);
        evs.push({
          t: rr.b,
          fn: () => {
            setLaptopCache((prev) => prev.map((e) => (e.ip === tg.ip ? { ...e, t0: time } : e)));
            setMsg({ t: "rep", tip: tg.ip, tmac: ent.mac });
          },
        });
        sts.push({ t: rr.b, dev: "d0", x: "confirmed", k: "ok" });
        tmax = rr.b;
      }

      const dn: number[] = [];
      if (!stale && !fresh && local) dn.push(0);
      if (fresh && local) dn.push(1);
      if (!local) dn.push(2);
      if (stale) dn.push(3);
      evs.push({ t: tmax + 100, dn });
      tEndRef.current = tmax + 700;

      return { msgs, sts, evs };
    },
    [df.tls, laptopCache, setCacheEntry, time]
  );

  /* --------------------------------------------------------------------------
     Simulation Logic: Plan ARP Spoof
     -------------------------------------------------------------------------- */
  const planSpoof = useCallback(() => {
    const msgs: AnimMsg[] = [];
    const sts: AnimStatus[] = [];
    const evs: AnimEvent[] = [];
    const at = DEV[3];
    const rt = DEV[4];
    const lp = DEV[0];

    evs.push({
      t: 0,
      fn: () => {
        setMsg({ t: "forged", ip: rt.ip, mac: at.mac });
      },
    });

    sts.push({ t: 0, dev: "d3", x: "forging", k: "bad" });
    const a1 = leg(P(3), SW, 0, "forged reply", "rs", 34, 54, "d3", "sw", msgs);
    const a2 = leg(P(3), SW, 450, "forged reply", "rs", 34, 54, "d3", "sw", msgs);

    if (df.dai) {
      sts.push(
        { t: a1, dev: "sw", x: "DAI: DROP", k: "info" },
        { t: a2, dev: "sw", x: "DAI: DROP", k: "info" },
        { t: a2, dev: "d3", x: "blocked", k: "mute" }
      );
      evs.push({ t: a2 + 200, dn: [4] });
      tEndRef.current = a2 + 900;
      return { msgs, sts, evs };
    }

    const b1 = leg(SW, P(0), a1 + 120, "forged reply", "rs", 54, 34, "sw", "d0", msgs);
    const b2 = leg(SW, P(4), a2 + 120, "forged reply", "rs", 54, 34, "sw", "d4", msgs);

    if (df.stat) {
      sts.push({ t: b1, dev: "d0", x: "ignored: static", k: "ok" }, { t: b2, dev: "d4", x: "ignored: static", k: "ok" });
      evs.push({ t: b2 + 200, dn: [4] });
    } else {
      sts.push({ t: b1, dev: "d0", x: "poisoned", k: "bad" }, { t: b2, dev: "d4", x: "poisoned", k: "bad" });
      evs.push(
        {
          t: b1,
          fn: () => {
            setCacheEntry(false, rt.ip, at.mac, { forged: true });
          },
        },
        {
          t: b2,
          fn: () => {
            setCacheEntry(true, lp.ip, at.mac, { forged: true });
          },
        }
      );
    }
    tEndRef.current = b2 + 900;
    return { msgs, sts, evs };
  }, [df.dai, df.stat, setCacheEntry]);

  /* --------------------------------------------------------------------------
     Animation Loop (RAF with Millisecond Precision & Pause/Resume Support)
     -------------------------------------------------------------------------- */
  const runAnimation = useCallback(
    (planned: { msgs: AnimMsg[]; sts: AnimStatus[]; evs: AnimEvent[] }) => {
      cancelAnimationFrame(animFrameRef.current);
      const tok = ++animTokRef.current;
      activePlanRef.current = planned;
      msgsRef.current = planned.msgs;
      stsRef.current = planned.sts;
      evsRef.current = [...planned.evs].sort((a, b) => a.t - b.t);
      eviRef.current = 0;
      clockRef.current = 0;
      lastTimeRef.current = clock.now();
      setIsPlaying(true);
      isPlayingRef.current = true;
      setIsPaused(false);
      isPausedRef.current = false;

      const loop = () => {
        if (tok !== animTokRef.current) return;
        if (!isPlayingRef.current) return;

        const nowTime = clock.now();
        const dt = nowTime - lastTimeRef.current;
        lastTimeRef.current = nowTime;
        clockRef.current += dt * SPEED;
        const now = clockRef.current;
        const hot: Record<string, boolean> = {};

        /* Update packet pill transforms */
        const visuals = msgsRef.current.map((m) => {
          const u = (now - m.t0) / m.d;
          if (now >= m.t0 && u < 1) {
            const s = m.ta + (m.l - m.ta - m.tb) * u;
            const f = s / m.l;
            const x = m.a[0] + (m.b[0] - m.a[0]) * f;
            const y = m.a[1] + (m.b[1] - m.a[1]) * f;
            let sc = 1;
            let o = 1;
            if (u < 0.12) {
              sc = 0.6 + (0.4 * u) / 0.12;
              o = 0.4 + (0.6 * u) / 0.12;
            } else if (u > 0.88) {
              const z = (u - 0.88) / 0.12;
              sc = 1 - 0.45 * z;
              o = 1 - 0.75 * z;
            }
            if (u < 0.07) hot[m.fr] = true;
            if (u > 0.93) hot[m.to] = true;
            return {
              transform: `translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${sc.toFixed(3)})`,
              opacity: o,
              display: "block",
            };
          }
          return {
            transform: `translate(${m.a[0].toFixed(1)} ${m.a[1].toFixed(1)}) scale(0.6)`,
            opacity: 0,
            display: "none",
          };
        });

        setPkVisuals(visuals);
        setActiveHot(hot);

        /* Update status chips */
        const newStatuses: Record<string, { text: string; k: string }> = {};
        ["sw", "in", ...DEV.map((_, i) => "d" + i)].forEach((id) => {
          let latest: AnimStatus | null = null;
          for (const s of stsRef.current) {
            if (s.dev === id && s.t <= now && (!latest || s.t >= latest.t)) {
              latest = s;
            }
          }
          if (latest) newStatuses[id] = { text: latest.x, k: latest.k };
        });
        setLiveStatuses(newStatuses);

        /* Switch status */
        let swLatest: AnimStatus | null = null;
        for (const s of stsRef.current) {
          if (s.dev === "sw" && s.t <= now && (!swLatest || s.t >= swLatest.t)) {
            swLatest = s;
          }
        }
        setSwitchStatus(swLatest ? swLatest.x : "");

        /* Process milestone triggers */
        while (eviRef.current < evsRef.current.length && now >= evsRef.current[eviRef.current].t) {
          const e = evsRef.current[eviRef.current++];
          if (e.fn) e.fn();
          if (e.dn && e.dn.length > 0) {
            setDone((prev) => {
              const next = [...prev];
              e.dn!.forEach((idx) => {
                next[idx] = true;
              });
              return next;
            });
          }
        }

        if (now < tEndRef.current + 600) {
          animFrameRef.current = clock.frame(loop);
        } else {
          setIsPlaying(false);
          isPlayingRef.current = false;
          setIsPaused(false);
          isPausedRef.current = false;
        }
      };

      loopRef.current = loop;
      animFrameRef.current = clock.frame(loop);
    },
    []
  );

  const stopRun = useCallback(() => {
    animTokRef.current++;
    cancelAnimationFrame(animFrameRef.current);
    clockRef.current = 0;
    setIsPlaying(false);
    isPlayingRef.current = false;
    setIsPaused(false);
    isPausedRef.current = false;
    activePlanRef.current = null;
    msgsRef.current = [];
    stsRef.current = [];
    evsRef.current = [];
    eviRef.current = 0;
    setPkVisuals([]);
    setActiveHot({});
    setLiveStatuses({});
    setSwitchStatus("");
  }, []);

  /* Cleanup on unmount */
  useEffect(() => {
    return () => {
      animTokRef.current++;
      cancelAnimationFrame(animFrameRef.current);
    };
  }, []);

  /* --------------------------------------------------------------------------
     User Actions & Controls
     -------------------------------------------------------------------------- */
  const handleSendDest = useCallback(
    (k: number) => {
      const planned = planSend(k);
      if (planned) runAnimation(planned);
    },
    [planSend, runAnimation]
  );

  const handleSpoof = useCallback(() => {
    const planned = planSpoof();
    if (planned) runAnimation(planned);
  }, [planSpoof, runAnimation]);

  const togglePlayPause = useCallback(() => {
    if (isPlaying) {
      // Pause
      cancelAnimationFrame(animFrameRef.current);
      setIsPlaying(false);
      isPlayingRef.current = false;
      setIsPaused(true);
      isPausedRef.current = true;
    } else if (isPaused && activePlanRef.current && clockRef.current < tEndRef.current + 600) {
      // Resume
      setIsPlaying(true);
      isPlayingRef.current = true;
      setIsPaused(false);
      isPausedRef.current = false;
      lastTimeRef.current = clock.now();
      animFrameRef.current = clock.frame(loopRef.current);
    } else {
      // Start/replay last destination
      setIsPaused(false);
      isPausedRef.current = false;
      handleSendDest(lastDest);
    }
  }, [handleSendDest, isPaused, isPlaying, lastDest]);

  const handleWait20 = useCallback(() => {
    stopRun();
    setTime((t) => t + 20);
  }, [stopRun]);

  const handleReset = useCallback(() => {
    stopRun();
    setTime(0);
    setCounts({ b: 0, d: 0 });
    setLaptopCache([]);
    setRouterCache([]);
    setDec(null);
    setMsg(null);
  }, [stopRun]);

  const handleToggleDai = useCallback(() => {
    stopRun();
    setDf((prev) => ({ ...prev, dai: !prev.dai }));
  }, [stopRun]);

  const handleToggleStat = useCallback(() => {
    stopRun();
    setDf((prev) => {
      const nextStat = !prev.stat;
      if (nextStat) {
        setLaptopCache((c) => {
          const filtered = c.filter((x) => x.ip !== DEV[4].ip);
          return [...filtered, { ip: DEV[4].ip, mac: DEV[4].mac, t0: time, stat: true }];
        });
        setRouterCache((c) => {
          const filtered = c.filter((x) => x.ip !== DEV[0].ip);
          return [...filtered, { ip: DEV[0].ip, mac: DEV[0].mac, t0: time, stat: true }];
        });
      } else {
        setLaptopCache((c) => c.filter((x) => !x.stat));
        setRouterCache((c) => c.filter((x) => !x.stat));
      }
      return { ...prev, stat: nextStat };
    });
  }, [stopRun, time]);

  const handleToggleTls = useCallback(() => {
    stopRun();
    setDf((prev) => ({ ...prev, tls: !prev.tls }));
  }, [stopRun]);

  /* Task click handler for interactive testing */
  const handleTaskClick = useCallback(
    (idx: number) => {
      if (idx === 0) {
        // Task 1: Watch an ARP exchange
        handleReset();
        setTimeout(() => handleSendDest(0), 120);
      } else if (idx === 1) {
        // Task 2: Use the cache
        if (!laptopCache.some((e) => e.ip === DESTS[0].ip)) {
          handleSendDest(0);
          setTimeout(() => handleSendDest(0), 2200);
        } else {
          handleSendDest(0);
        }
      } else if (idx === 2) {
        // Task 3: Send beyond the network
        handleSendDest(4); // 8.8.8.8
      } else if (idx === 3) {
        // Task 4: Let an entry go stale
        if (!laptopCache.some((e) => e.ip === DESTS[0].ip)) {
          handleSendDest(0);
          setTimeout(() => {
            handleWait20();
            setTimeout(() => handleSendDest(0), 400);
          }, 2200);
        } else {
          handleWait20();
          setTimeout(() => handleSendDest(0), 400);
        }
      } else if (idx === 4) {
        // Task 5: Stop an ARP spoof
        if (!df.dai && !df.stat) {
          handleToggleDai();
        }
        setTimeout(() => handleSpoof(), 300);
      }
    },
    [df.dai, df.stat, handleReset, handleSendDest, handleSpoof, handleToggleDai, handleWait20, laptopCache]
  );

  /* Milestone progress */
  const firstUnfinished = done.findIndex((d) => !d);
  const allTasksDone = done.every(Boolean);
  const currentTip = allTasksDone ? "All five tasks done. Continue to the game." : TIPS[firstUnfinished];

  /* --------------------------------------------------------------------------
     Sidebar Table Content Builders
     -------------------------------------------------------------------------- */
  const renderCacheRows = (arr: CacheEntry[]) => {
    if (!arr.length) {
      return (
        <div className="vz72-tr2 em">
          <b>empty</b>
          <i />
          <u />
        </div>
      );
    }
    return arr.map((e) => {
      const isStale = time - e.t0 >= FR;
      const statusLabel = e.forged ? "FORGED" : e.stat ? "STATIC" : isStale ? "STALE" : "REACHABLE";
      const statusClass = e.forged ? "" : e.stat ? "sta" : isStale ? "stl" : "";
      return (
        <div key={e.ip} className={`vz72-tr2 ${e.forged ? "fk" : ""}`}>
          <b>{e.ip}</b>
          <i>{sh(e.mac)}</i>
          <u className={statusClass}>{statusLabel}</u>
        </div>
      );
    });
  };

  const lastMessageTag = useMemo(() => {
    if (!msg) return "–";
    if (msg.t === "req") return msg.uni ? "ARP CHECK" : "ARP REQUEST";
    if (msg.t === "rep") return "ARP REPLY";
    if (msg.t === "forged") return "FORGED REPLY";
    return "ETHERNET FRAME";
  }, [msg]);

  return (
    <div className="vz72">
      {/* 1. Top CyberThulir Lesson Progress Tracker */}
      <StepTracker
        topicSlug={topicId}
        current="visualize"
        label={tracker?.label || "NETWORKING · MODULE 07 · TOPIC 7.2"}
        exitHref={tracker?.exitHref || "/learn/modules/networking#module-7"}
        progressPct={50}
        xp={done.filter(Boolean).length * 10}
      />

      {/* 2. Main Two-Column Layout */}
      <main className="vz72-app">
        {/* Left Column: Network Topology Simulator */}
        <section className="vz72-left">
          <div className="vz72-heading">
            <div className="vz72-eye">VISUALIZATION · TOPIC 7.2</div>
            <h1>How ARP finds a MAC address</h1>
            <p className="vz72-sub">
              Send from the laptop and watch it decide who to ask, ask, and cache the answer. Then forge a reply and see how the attack is stopped.
            </p>
          </div>

          <div className="vz72-sim">
            {/* Canvas Bar with Live Indicator & Centered Toolbar */}
            <div className="vz72-canvas-bar">
              <span className="network-ready">
                <i />
                {isPlaying ? "Ready" : isPaused ? "PAUSED" : "READY"}
              </span>

              <div className="vz72-tools">
                <button className="network-viz-secondary"
                  type="button"
                 
                  onClick={handleReset}
                  aria-label="Reset simulation"
                  title="Reset simulation"
                >Reset</button>
                <button className="network-viz-primary"
                  type="button"
                 
                  onClick={() => handleSendDest(lastDest)}
                  title="Send packet to destination"
                >Send</button>
              </div>

              <div className="vz72-pill mono">
                {`TIME ${time} s · BROADCASTS ${counts.b} · DIRECT CHECKS ${counts.d}`}
              </div>
            </div>

            {/* Interactive Control Bar */}
            <div className="vz72-controlbar">
              <div className="vz72-controlgroup">
                <span className="vz72-lb">SEND TO</span>
                <div className="vz72-chips">
                  {DESTS.map((d, k) => (
                    <button
                      key={d.l}
                      type="button"
                      className={`vz72-chip ${lastDest === k ? "on" : ""}`}
                      onClick={() => handleSendDest(k)}
                    >
                      {d.l}
                    </button>
                  ))}
                </div>
              </div>

              <div className="vz72-controlgroup">
                <span className="vz72-lb">ACTIONS</span>
                <div className="vz72-chips">
                  <button
                    type="button"
                    className="vz72-chip"
                    style={{ "--c": "#f59e0b" } as React.CSSProperties}
                    onClick={handleWait20}
                  >
                    <i />
                    Wait 20 s
                  </button>
                  <button
                    type="button"
                    className="vz72-chip warn"
                    style={{ "--c": "#ef6a5a" } as React.CSSProperties}
                    onClick={handleSpoof}
                  >
                    <i />
                    ARP spoof
                  </button>
                </div>
              </div>

              <div className="vz72-controlgroup">
                <span className="vz72-lb">DEFENCES</span>
                <div className="vz72-chips">
                  <button
                    type="button"
                    className={`vz72-chip ${df.dai ? "on" : ""}`}
                    style={{ "--c": "#16b98c" } as React.CSSProperties}
                    onClick={handleToggleDai}
                    aria-pressed={df.dai}
                  >
                    <i />
                    Dynamic ARP Inspection
                  </button>
                  <button
                    type="button"
                    className={`vz72-chip ${df.stat ? "on" : ""}`}
                    style={{ "--c": "#7b52e6" } as React.CSSProperties}
                    onClick={handleToggleStat}
                    aria-pressed={df.stat}
                  >
                    <i />
                    Static entry
                  </button>
                  <button
                    type="button"
                    className={`vz72-chip ${df.tls ? "on" : ""}`}
                    style={{ "--c": "#1764ed" } as React.CSSProperties}
                    onClick={handleToggleTls}
                    aria-pressed={df.tls}
                  >
                    <i />
                    TLS
                  </button>
                </div>
              </div>
              <SpeedControl clock={clock} />
            </div>

            {/* Network SVG Topology Map */}
            <div className="vz72-netwrap">
              <svg
                id="vz72-map"
                viewBox="0 0 960 500"
                role="group"
                aria-label="A laptop, desktop, printer, attacker and router share one switch. The router leads to other networks."
              >
                {/* Broadcast Domain Outline */}
                <g id="bg">
                  <rect className="dom" x={20} y={104} width={880} height={388} rx={24} />
                  <text className="domt" x={38} y={128}>
                    ONE BROADCAST DOMAIN · 192.168.1.0/24
                  </text>
                </g>

                {/* Cable Links */}
                <g id="links">
                  {DEV.map((d) => {
                    const p = `M${d.x} ${d.y}L${SW[0]} ${SW[1]}`;
                    return (
                      <React.Fragment key={`link-${d.ip}`}>
                        <path className="lk" d={p} />
                        <path className="ln" d={p} />
                      </React.Fragment>
                    );
                  })}
                  <path className="lk out" d={`M${DEV[4].x} ${DEV[4].y}L${IN[0]} ${IN[1]}`} />
                </g>

                {/* Central Switch Box */}
                <g id="sw">
                  <rect className="swbox" x={SW[0] - 70} y={SW[1] - 30} width={140} height={60} rx={14} />
                  <text className="swt1" x={SW[0]} y={SW[1] - 6}>
                    Switch
                  </text>
                  <text className="swt2" x={SW[0]} y={SW[1] + 9}>
                    floods broadcasts
                  </text>
                  <text id="st_sw" className="stsw" x={SW[0]} y={SW[1] + 48}>
                    {switchStatus}
                  </text>
                </g>

                {/* Device Nodes & Internet Destination */}
                <g id="nodes">
                  {/* Other Networks / Internet Node */}
                  <g className="nodeg" id="n_in">
                    <rect className="inet" x={IN[0] - 100} y={IN[1] - 28} width={200} height={56} rx={16} />
                    <text className="nname" x={IN[0]} y={IN[1] - 4}>
                      Other networks
                    </text>
                    <text className="nip" x={IN[0]} y={IN[1] + 13} style={{ fontSize: "9px" }}>
                      192.168.2.5 · 203.0.113.5 · 8.8.8.8
                    </text>
                    <text id="st_in" className={`stt ${liveStatuses.in ? liveStatuses.in.k : ""}`} x={IN[0]} y={IN[1] + 45}>
                      {liveStatuses.in ? liveStatuses.in.text : ""}
                    </text>
                  </g>

                  {/* 5 Network Devices */}
                  {DEV.map((d, i) => {
                    const isHot = !!activeHot["d" + i];
                    const status = liveStatuses["d" + i];
                    const isRouter = d.ic === "rt";
                    const ox = isRouter ? 44 : 0;
                    const oy = isRouter ? -14 : 0;
                    const textAnchor = isRouter ? "start" : undefined;

                    return (
                      <g
                        key={d.ip}
                        className={`nodeg ${d.k}${isHot ? " hot" : ""}`}
                        id={`n_d${i}`}
                        transform={`translate(${d.x} ${d.y})`}
                      >
                        <circle className="ring" r={28} />
                        <circle className="body" r={28} />

                        {/* Node Icon */}
                        <g transform="scale(0.8)">
                          {d.ic === "rt" && (
                            <>
                              <circle className="ic" cx={0} cy={0} r={5} />
                              <path className="ic" d="M0 -8v-12M-4 -16l4 -4 4 4M0 8v12M-4 16l4 4 4 -4M-8 0h-12M-16 -4l-4 4 4 4M8 0h12M16 -4l4 4 -4 4" />
                            </>
                          )}
                          {d.ic === "att" && (
                            <>
                              <path className="ic" d="M0 -16L16 12H-16Z" />
                              <path className="ic" d="M0 -5v8M0 8v1" />
                            </>
                          )}
                          {d.ic === "pc" && (
                            <>
                              <rect className="ic" x={-15} y={-14} width={30} height={20} rx={2} />
                              <path className="ic" d="M-8 14h16M0 6v8" />
                            </>
                          )}
                          {d.ic === "prn" && (
                            <>
                              <rect className="ic" x={-14} y={-4} width={28} height={14} rx={3} />
                              <path className="ic" d="M-8 -4v-10h16v10M-8 4h16v10h-16z" />
                            </>
                          )}
                          {d.ic === "lap" && (
                            <>
                              <rect className="ic" x={-13} y={-12} width={26} height={17} rx={2} />
                              <path className="ic" d="M-18 12h36M-6 5v7M6 5v7" />
                            </>
                          )}
                        </g>

                        {/* Node Labels */}
                        <text
                          className="nname"
                          x={ox}
                          y={oy + (isRouter ? 0 : 45)}
                          style={textAnchor ? { textAnchor } : undefined}
                        >
                          {d.n}
                        </text>
                        <text
                          className="nip"
                          x={ox}
                          y={oy + (isRouter ? 14 : 59)}
                          style={textAnchor ? { textAnchor } : undefined}
                        >
                          {`${d.ip} · ${sh(d.mac)}`}
                        </text>
                        <text
                          className={`stt ${status ? status.k : ""}`}
                          x={ox}
                          y={oy + (isRouter ? 28 : 73)}
                          style={textAnchor ? { textAnchor } : undefined}
                        >
                          {status ? status.text : ""}
                        </text>
                      </g>
                    );
                  })}
                </g>

                {/* Animated Flying Frames */}
                <g id="mgl">
                  {msgsRef.current.map((m, k) => {
                    const visual = pkVisuals[k];
                    const w = m.label.length * 7.4 + 20;
                    return (
                      <g
                        key={`frame-pk-${k}`}
                        className={`mg ${m.cls}`}
                        transform={visual?.transform || `translate(${m.a[0].toFixed(1)} ${m.a[1].toFixed(1)}) scale(0.6)`}
                        style={{
                          opacity: visual ? visual.opacity : 0,
                          display: visual ? (visual.display as any) : "none",
                        }}
                      >
                        <rect x={-w / 2} y={-11} width={w} height={22} rx={7} />
                        <text>{m.label}</text>
                      </g>
                    );
                  })}
                </g>
              </svg>
            </div>

            {/* Color Legend */}
            <div className="vz72-legend" aria-hidden="true">
              <span>
                <i style={{ background: "#f0eaff", borderColor: "#aa8aff" }} />
                ARP request (broadcast)
              </span>
              <span>
                <i style={{ background: "#dcebff", borderColor: "#1764ed" }} />
                Direct check (unicast)
              </span>
              <span>
                <i style={{ background: "#d9fbef", borderColor: "#16b98c" }} />
                ARP reply
              </span>
              <span>
                <i style={{ background: "#fff1bd", borderColor: "#f3b72e" }} />
                Data frame
              </span>
              <span>
                <i style={{ background: "#ffe0dc", borderColor: "#ef6a5a" }} />
                Forged reply
              </span>
            </div>

            {/* 5 Milestone Learning Tasks with Standard step-ic Icons */}
            <div className="vz72-stepsrow">
              <div
                className={`vz72-st ${done[0] ? "d" : ""}`}
                onClick={() => handleTaskClick(0)}
                title="Click to test Task 1: Watch an ARP exchange"
              >
                <span className="vz72-step-ic">
                  <Icon name={done[0] ? "ic-check" : "ic-radar"} size={13} />
                </span>
                <div>
                  <b>1. Watch an ARP exchange</b>
                </div>
              </div>
              <div
                className={`vz72-st ${done[1] ? "d" : ""}`}
                onClick={() => handleTaskClick(1)}
                title="Click to test Task 2: Use the cache"
              >
                <span className="vz72-step-ic">
                  <Icon name={done[1] ? "ic-check" : "ic-radar"} size={13} />
                </span>
                <div>
                  <b>2. Use the cache</b>
                </div>
              </div>
              <div
                className={`vz72-st ${done[2] ? "d" : ""}`}
                onClick={() => handleTaskClick(2)}
                title="Click to test Task 3: Send beyond the network"
              >
                <span className="vz72-step-ic">
                  <Icon name={done[2] ? "ic-check" : "ic-radar"} size={13} />
                </span>
                <div>
                  <b>3. Send beyond the network</b>
                </div>
              </div>
              <div
                className={`vz72-st ${done[3] ? "d" : ""}`}
                onClick={() => handleTaskClick(3)}
                title="Click to test Task 4: Let an entry go stale"
              >
                <span className="vz72-step-ic">
                  <Icon name={done[3] ? "ic-check" : "ic-radar"} size={13} />
                </span>
                <div>
                  <b>4. Let an entry go stale</b>
                </div>
              </div>
              <div
                className={`vz72-st ${done[4] ? "d" : ""}`}
                onClick={() => handleTaskClick(4)}
                title="Click to test Task 5: Stop an ARP spoof"
              >
                <span className="vz72-step-ic">
                  <Icon name={done[4] ? "ic-check" : "ic-radar"} size={13} />
                </span>
                <div>
                  <b>5. Stop an ARP spoof</b>
                </div>
              </div>
            </div>

            {/* Instruction Tip */}
            <div className="vz72-tip">
              <b>TIP</b>
              <span>{currentTip}</span>
            </div>
          </div>
        </section>

        {/* Right Sidebar: Caches, Decisions & Frame Inspector */}
        <aside className="vz72-right">
          {/* Card 1: ARP Caches */}
          <section className="vz72-sidecard">
            <div className="vz72-sidehead">
              <b>ARP CACHES</b>
            </div>
            <div className="vz72-ch">
              <b>Laptop</b>
              <span>{DEV[0].ip}</span>
            </div>
            {renderCacheRows(laptopCache)}
            <div className="vz72-gap" />
            <div className="vz72-ch">
              <b>Router</b>
              <span>{DEV[4].ip}</span>
            </div>
            {renderCacheRows(routerCache)}
          </section>

          {/* Card 2: What the Laptop Decided */}
          <section className="vz72-sidecard">
            <div className="vz72-sidehead">
              <b>WHAT THE LAPTOP DECIDED</b>
            </div>
            <div className="vz72-hdr">
              {dec ? (
                <>
                  <div className="vz72-hc">
                    <span>Same network?</span>
                    <b>{dec.same}</b>
                  </div>
                  <div className="vz72-hc">
                    <span>ARP asks for</span>
                    <b>{dec.ask}</b>
                  </div>
                  <div className="vz72-hc">
                    <span>Frame goes to</span>
                    <b>{dec.go}</b>
                  </div>
                </>
              ) : (
                <div className="vz72-hc">
                  <span>PICK A DESTINATION</span>
                  <b>The laptop checks its mask first.</b>
                </div>
              )}
            </div>
          </section>

          {/* Card 3: Last Message Details */}
          <section className="vz72-sidecard">
            <div className="vz72-sidehead">
              <b>LAST MESSAGE</b>
              <span className="vz72-hop">{lastMessageTag}</span>
            </div>
            <div className="vz72-hdr">
              {msg ? (
                <>
                  {msg.t === "req" && (
                    <>
                      <div className="vz72-hc">
                        <span>Ethernet destination</span>
                        <b>{msg.uni ? `${msg.dst} (unicast)` : `${BC} (broadcast)`}</b>
                      </div>
                      <div className="vz72-hc">
                        <span>Ethernet source</span>
                        <b>{DEV[0].mac}</b>
                      </div>
                      <div className="vz72-hc">
                        <span>EtherType</span>
                        <b>0x0806 (ARP)</b>
                      </div>
                      <div className="vz72-hc">
                        <span>Operation</span>
                        <b>1 · request</b>
                      </div>
                      <div className="vz72-hc">
                        <span>Sender IP / MAC</span>
                        <b>{`${DEV[0].ip} / ${DEV[0].mac}`}</b>
                      </div>
                      <div className="vz72-hc">
                        <span>Target IP / MAC</span>
                        <b>{`${msg.tip} / 00:00:00:00:00:00`}</b>
                      </div>
                    </>
                  )}
                  {msg.t === "rep" && (
                    <>
                      <div className="vz72-hc">
                        <span>Ethernet destination</span>
                        <b>{`${DEV[0].mac} (unicast)`}</b>
                      </div>
                      <div className="vz72-hc">
                        <span>EtherType</span>
                        <b>0x0806 (ARP)</b>
                      </div>
                      <div className="vz72-hc">
                        <span>Operation</span>
                        <b>2 · reply</b>
                      </div>
                      <div className="vz72-hc">
                        <span>Sender IP / MAC</span>
                        <b>{`${msg.tip} / ${msg.tmac}`}</b>
                      </div>
                      <div className="vz72-hc">
                        <span>Target IP / MAC</span>
                        <b>{`${DEV[0].ip} / ${DEV[0].mac}`}</b>
                      </div>
                      <div className="vz72-hc ok">
                        <span>Meaning</span>
                        <b>{`${msg.tip} is at ${msg.tmac}`}</b>
                      </div>
                    </>
                  )}
                  {msg.t === "forged" && (
                    <>
                      <div className="vz72-hc">
                        <span>Ethernet source</span>
                        <b>{DEV[3].mac}</b>
                      </div>
                      <div className="vz72-hc">
                        <span>Operation</span>
                        <b>2 · reply (unrequested)</b>
                      </div>
                      <div className="vz72-hc">
                        <span>Sender IP / MAC</span>
                        <b>{`${msg.ip} / ${msg.mac}`}</b>
                      </div>
                      <div className="vz72-hc bad">
                        <span>Claim</span>
                        <b>{`${msg.ip} is at ${msg.mac} (the attacker)`}</b>
                      </div>
                    </>
                  )}
                  {msg.t === "frame" && (
                    <>
                      <div className="vz72-hc">
                        <span>Ethernet destination</span>
                        <b>{`${msg.dst} (${msg.dn})`}</b>
                      </div>
                      <div className="vz72-hc">
                        <span>Ethernet source</span>
                        <b>{DEV[0].mac}</b>
                      </div>
                      <div className="vz72-hc">
                        <span>EtherType</span>
                        <b>0x0800 (IPv4)</b>
                      </div>
                      <div className="vz72-hc">
                        <span>IP packet</span>
                        <b>{`${DEV[0].ip} → ${msg.ip}`}</b>
                      </div>
                    </>
                  )}
                </>
              ) : (
                <div className="vz72-hc">
                  <span>NOTHING SENT YET</span>
                  <b>ARP messages and frames appear here.</b>
                </div>
              )}
            </div>
          </section>
          <SimulationLog event={switchStatus || "Ready"} />
        </aside>
      </main>

      {/* 3. Footer Bar with Back and Continue (Exact Match to Old Visualizations) */}
      <footer className="vz72-foot">
        <Link href={stageHref({ id: topicId }, "concept")} className="btn vz72-back">
          <Icon name="ic-arrow-l" size={14} style={{ stroke: "currentColor" }} />
          Back to Concept
        </Link>
        <StageContinue
          topicId={topicId}
          stage="visualize"
          href={continueHref || stageHref({ id: topicId }, "game")}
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

export default VisualizeScreen72;
