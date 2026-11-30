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
import "./visualize71.css";
import "../../visualize-actions.css";

/* ==========================================================================
   Topology & Constants
   ========================================================================== */

const M = (n: string) => `00:1a:2b:3c:4d:${n}`;

interface Device {
  id: string;
  n: string;
  mac: string;
  vl: number;
  x: number;
  y: number;
  c: "s" | "g" | "a" | "r";
}

const DEV: readonly Device[] = [
  { id: "staff1", n: "Staff 1", mac: M("01"), vl: 10, x: 120, y: 120, c: "s" },
  { id: "staff2", n: "Staff 2", mac: M("02"), vl: 10, x: 120, y: 300, c: "s" },
  { id: "guest1", n: "Guest 1", mac: M("03"), vl: 20, x: 800, y: 100, c: "g" },
  { id: "guest2", n: "Guest 2", mac: M("04"), vl: 20, x: 800, y: 245, c: "g" },
  { id: "attacker", n: "Attacker", mac: "66:66:66:66:66:66", vl: 20, x: 800, y: 380, c: "a" },
  { id: "router", n: "Router", mac: M("f0"), vl: 0, x: 460, y: 50, c: "r" },
] as const;

const FF = "ff:ff:ff:ff:ff:ff";
const CAP = 8;
const SWC: [number, number] = [460, 230];
const DA = 34;
const SA = 58;
const R = 28;

const TIPS = [
  "Tap a sender, then a receiver. The table starts empty, so the switch has to flood.",
  "Send a frame to a device that has already sent one. It is in the table now.",
  "Set Device to Hub, then send a frame.",
  "Turn VLANs on, then send a broadcast or a frame to the other VLAN.",
  "Turn Port security on, then press MAC flood.",
];

/* Path geometry metrics */
const PT = DEV.map((d) => {
  const L = Math.hypot(d.x - SWC[0], d.y - SWC[1]);
  return { pts: [[d.x, d.y], SWC] as [[number, number], [number, number]], L };
});

const dur = (i: number) => Math.max(500, (PT[i].L - DA - SA) * 2.2);
const sh = (m: string) => "…:" + m.slice(-2);

/* Interpolate point along segment */
function atPoint(P: { pts: [[number, number], [number, number]]; L: number }, s: number): [number, number] {
  const a = P.pts[0];
  const b = P.pts[1];
  const t = Math.max(0, Math.min(1, s / P.L));
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

/* ==========================================================================
   Data Types
   ========================================================================== */

export interface MacTableEntry {
  mac: string;
  port: number;
  vl: number;
  fake?: boolean;
}

export interface LastFrameInfo {
  dm: string;
  sm: string;
  act: string;
  n?: number;
  names?: string;
  dom?: string;
}

interface AnimMsg {
  label: string;
  cls: string;
  dev: number;
  t0: number;
  d: number;
  rev: number;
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
  dn?: number[];
}

/* ==========================================================================
   Component
   ========================================================================== */

export function VisualizeScreen71({ topicId = "7-1", continueHref, tracker }: TopicScreenProps) {
  const clock = usePlaybackClock();
  /* Simulation state */
  const [mode, setMode] = useState<"switch" | "hub">("switch");
  const [vl, setVl] = useState<boolean>(false);
  const [ps, setPs] = useState<boolean>(false);
  const [tbl, setTbl] = useState<MacTableEntry[]>([]);
  const [shut, setShut] = useState<boolean>(false);
  const [sel, setSel] = useState<number | null>(null);
  const [last, setLast] = useState<LastFrameInfo | null>(null);
  const [lastPair, setLastPair] = useState<[number, number] | null>(null);
  const [done, setDone] = useState<boolean[]>([false, false, false, false, false]);
  const [banner, setBanner] = useState<{ title: string; desc: string; kind?: "ok" | "warn" }>({
    title: "Ready",
    desc: "The switch table is empty. Tap a sender and a receiver, or press Send frame.",
  });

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

  /* Helper functions */
  const vlOf = useCallback((i: number) => (vl ? DEV[i].vl : 0), [vl]);

  const domain = useCallback(
    (targetVl: number, ex: number) =>
      DEV.map((_, i) => i).filter((i) => i !== ex && !(i === 4 && shut) && (targetVl === 0 || i === 5 || DEV[i].vl === targetVl)),
    [shut]
  );

  const findEntry = useCallback(
    (mac: string, targetVl: number, currentTable: MacTableEntry[]) =>
      currentTable.find((e) => e.mac === mac && e.vl === targetVl),
    []
  );

  /* Send parent integration event */
  const emit = useCallback(
    (type: "next" | "close") => {
      const m = {
        source: "cyberthulir-viz",
        topic: "7.1",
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

  /* --------------------------------------------------------------------------
     Frame Planning Logic (Authentic Layer 2 Simulation)
     -------------------------------------------------------------------------- */
  const planFrame = useCallback(
    (a: number, b: number) => {
      const msgs: AnimMsg[] = [];
      const sts: AnimStatus[] = [];
      const evs: AnimEvent[] = [];
      const bc = b < 0;
      const sm = DEV[a].mac;
      const dm = bc ? FF : DEV[b].mac;
      const nm = DEV[a].n;
      const d1 = dur(a);
      const to = bc ? "everyone (broadcast)" : DEV[b].n;

      sts.push({ t: 0, dev: "d" + a, x: "sent", k: "info" });
      msgs.push({ label: bc ? "broadcast" : "frame", cls: bc ? "bc" : "rq", dev: a, t0: 0, d: d1, rev: 0 });
      evs.push({
        t: 0,
        ti: "Sending a frame",
        x: `${nm} → ${to}. The frame carries the destination MAC and the source MAC.`,
      });

      const setLastInfo = (act: string, n?: number, names?: string, dom?: string) => {
        setLast({ dm, sm, act, n, names, dom });
      };

      /* Hub Mode: Layer 1 Repeater */
      if (mode === "hub") {
        const ports = domain(0, a);
        let tmax = d1 + 120;
        const names: string[] = [];
        ports.forEach((i) => {
          const d = dur(i);
          const ta = d1 + 120 + d;
          msgs.push({ label: bc ? "broadcast" : "frame", cls: bc ? "bc" : "rq", dev: i, t0: d1 + 120, d, rev: 1 });
          let x: string;
          let k: "ok" | "info" | "bad" | "mute";
          if (bc) {
            x = i === 5 ? "not forwarded" : "got broadcast";
            k = i === 5 ? "info" : "ok";
          } else if (i === b) {
            x = "got it";
            k = "ok";
          } else if (i === 4) {
            x = "sniffed!";
            k = "bad";
          } else {
            x = "discarded";
            k = "mute";
          }
          sts.push({ t: ta, dev: "d" + i, x, k });
          tmax = Math.max(tmax, ta);
          names.push(DEV[i].n);
        });

        sts.push({ t: d1, dev: "sw", x: "REPEAT", k: "info" });
        evs.push({
          t: d1 + 120,
          fn: () => setLastInfo("Hub repeats it everywhere", ports.length, names.join(", ")),
          ti: "Hub: repeated everywhere",
          x:
            "A hub is Layer 1. It copies the frame out of every other port, so every device receives it" +
            (bc ? "." : ", even the ones it is not for. The attacker could read it.") +
            " Only one device can send at a time, and two at once collide.",
        });
        evs.push({ t: tmax + 100, dn: [2] });
        tEndRef.current = tmax + 700;
        return { msgs, sts, evs };
      }

      /* Switch Mode: Layer 2 Learning & Forwarding */
      const targetVl = vl ? DEV[a].vl : 0;
      const cross = !bc && vl && DEV[a].vl !== DEV[b].vl;
      const ex = findEntry(sm, targetVl, tbl);
      const lr = ex ? "known" : tbl.length >= CAP ? "full" : "new";
      const lt =
        lr === "new"
          ? `Learn: ${nm} (${sh(sm)}) is on port ${a + 1}. `
          : lr === "known"
          ? `Learn: ${nm} is already in the table. `
          : `The table is full, so it cannot learn ${nm}. `;

      const doLearn = () => {
        setTbl((prev) => {
          if (lr === "new") {
            return [...prev, { mac: sm, port: a + 1, vl: targetVl }];
          } else if (lr === "known") {
            return prev.map((entry) => (entry.mac === sm && entry.vl === targetVl ? { ...entry, port: a + 1 } : entry));
          }
          return prev;
        });
      };

      sts.push({
        t: d1,
        dev: "sw",
        x: lr === "new" ? `LEARN ${sh(sm)} → P${a + 1}` : lr === "known" ? `KNOWN ${sh(sm)}` : "TABLE FULL",
        k: "info",
      });

      /* Inter-VLAN Routing across Trunk */
      if (cross) {
        const RMAC = DEV[5].mac;
        const vb = DEV[b].vl;
        const e1 = findEntry(RMAC, targetVl, tbl);
        const tt = d1 + 120;
        const dr = dur(5);
        const side = e1 ? [] : domain(targetVl, a).filter((i) => i !== 5);

        msgs.push({ label: `802.1Q · VLAN ${targetVl}`, cls: "tg", dev: 5, t0: tt, d: dr, rev: 1 });
        side.forEach((i) => {
          const d = dur(i);
          msgs.push({ label: "frame", cls: "rq", dev: i, t0: tt, d, rev: 1 });
          sts.push({ t: tt + d, dev: "d" + i, x: "discarded", k: "mute" });
        });

        sts.push(
          { t: tt, dev: "sw", x: e1 ? "FORWARD → P6 TRUNK" : `FLOOD IN VLAN ${targetVl}`, k: "info" },
          { t: tt + dr, dev: "d5", x: "routing", k: "info" }
        );

        const t3 = tt + dr + 250;
        const e2 = findEntry(dm, vb, tbl);
        const ports = e2 ? [e2.port - 1] : domain(vb, 5).filter((i) => i !== 5);

        msgs.push({ label: `802.1Q · VLAN ${vb}`, cls: "tg", dev: 5, t0: t3, d: dr, rev: 0 });

        let tmax = t3 + dr + 120;
        const names: string[] = [];
        ports.forEach((i) => {
          const d = dur(i);
          const ta = t3 + dr + 120 + d;
          msgs.push({ label: "frame", cls: "rq", dev: i, t0: t3 + dr + 120, d, rev: 1 });
          sts.push({ t: ta, dev: "d" + i, x: i === b ? "got it" : "discarded", k: i === b ? "ok" : "mute" });
          tmax = Math.max(tmax, ta);
          names.push(DEV[i].n);
        });

        sts.push({ t: t3 + dr, dev: "sw", x: e2 ? `FORWARD → P${e2.port}` : `FLOOD IN VLAN ${vb}`, k: "info" });

        evs.push({ t: d1, fn: doLearn });
        evs.push({
          t: tt,
          fn: () => {
            setLast({
              dm: RMAC,
              sm,
              act: "To the gateway: " + (e1 ? "trunk port 6 only" : `flood in VLAN ${targetVl}, trunk included`),
              n: side.length + 1,
              names: side.map((i) => DEV[i].n).concat("Router").join(", "),
              dom: "",
            });
          },
          ti: "Another VLAN: send it to the gateway",
          x: `${DEV[b].n} is in VLAN ${vb}, a different subnet, so ${nm} addresses the frame to its default gateway, the router’s MAC (${sh(
            RMAC
          )}). ${
            e1
              ? "The switch knows the router is on trunk port 6."
              : `The switch has not learned the router’s MAC in VLAN ${targetVl} yet, so it floods inside VLAN ${targetVl} only, trunk included.`
          } On the trunk the frame carries an 802.1Q tag for VLAN ${targetVl}.`,
        });

        evs.push({
          t: t3 + dr,
          fn: () => {
            setTbl((prev) => {
              if (!findEntry(RMAC, vb, prev) && prev.length < CAP) {
                return [...prev, { mac: RMAC, port: 6, vl: vb }];
              }
              return prev;
            });
            setLast({
              dm,
              sm: RMAC,
              act: `Router → VLAN ${vb}: ` + (e2 ? `forward to port ${e2.port}` : `flood in VLAN ${vb}`),
              n: ports.length,
              names: names.join(", "),
              dom: "",
            });
          },
          ti: `The router sends a new frame into VLAN ${vb}`,
          x: `The router builds a fresh frame: source is its own MAC, destination is ${DEV[b].n}. It arrives tagged VLAN ${vb}, so the switch learns the router on port 6 for VLAN ${vb}, removes the tag and ${
            e2 ? `delivers one copy to port ${e2.port}.` : `floods it inside VLAN ${vb} only.`
          }`,
        });

        evs.push({ t: tmax + 100, dn: [3] });
        tEndRef.current = tmax + 700;
        return { msgs, sts, evs };
      }

      /* Same VLAN or Flat Network Forwarding / Flooding */
      const e = bc ? null : findEntry(dm, targetVl, tbl);
      const ports = bc ? domain(targetVl, a) : e ? [e.port - 1].filter((i) => !(i === 4 && shut)) : domain(targetVl, a);
      const act = bc ? "Flood (broadcast)" : e ? `Forward to port ${e.port}` : "Flood (unknown destination)";

      let tmax = d1 + 120;
      const names: string[] = [];
      ports.forEach((i) => {
        const d = dur(i);
        const ta = d1 + 120 + d;
        msgs.push({ label: bc ? "broadcast" : "frame", cls: bc ? "bc" : "rq", dev: i, t0: d1 + 120, d, rev: 1 });
        let x: string;
        let k: "ok" | "info" | "bad" | "mute";
        if (bc) {
          x = i === 5 ? "not forwarded" : "got broadcast";
          k = i === 5 ? "info" : "ok";
        } else if (i === b) {
          x = "got it";
          k = "ok";
        } else if (i === 4) {
          x = "sniffed!";
          k = "bad";
        } else {
          x = "discarded";
          k = "mute";
        }
        sts.push({ t: ta, dev: "d" + i, x, k });
        tmax = Math.max(tmax, ta);
        names.push(DEV[i].n);
      });

      sts.push({
        t: d1 + 120,
        dev: "sw",
        x: bc ? "FLOOD · BROADCAST" : e ? `FORWARD → P${e.port}` : "FLOOD · UNKNOWN",
        k: "info",
      });

      const sniff = !bc && !e && ports.indexOf(4) > -1 && b !== 4 ? ` The attacker receives a copy meant for ${DEV[b].n}.` : "";
      let ti: string;
      let xDesc: string;
      if (bc) {
        ti = "Broadcast: always flooded";
        xDesc =
          lt +
          (vl
            ? `It is flooded inside VLAN ${targetVl} only. The router receives it but does not forward it, so the VLAN is the broadcast domain.`
            : "ff:ff:ff:ff:ff:ff goes out of every other port. Every device here is in one broadcast domain.");
      } else if (e) {
        ti = "Known destination: one copy";
        xDesc = `${lt}Forward: ${DEV[b].n} is on port ${e.port}, so only that port gets a copy.`;
      } else {
        ti = "Unknown destination: flood";
        xDesc = `${lt}Forward: ${DEV[b].n} is not in the table, so the frame goes out of every other port. The others discard it.${sniff}`;
      }

      evs.push({ t: d1, fn: doLearn });
      evs.push({
        t: d1 + 120,
        fn: () => setLastInfo(act, ports.length, names.join(", "), bc ? (vl ? `VLAN ${targetVl} only` : "All ports, one domain") : ""),
        ti,
        x: xDesc,
      });

      const dn: number[] = [];
      if (!bc && e) dn.push(1);
      if (!bc && !e) dn.push(0);
      if (vl && bc) dn.push(3);
      evs.push({ t: tmax + 100, dn });

      if (!bc) setLastPair([a, b]);
      tEndRef.current = tmax + 700;
      return { msgs, sts, evs };
    },
    [domain, findEntry, mode, shut, tbl, vl]
  );

  /* --------------------------------------------------------------------------
     MAC Flooding Simulation Plan
     -------------------------------------------------------------------------- */
  const planFlood = useCallback(() => {
    if (shut) {
      setBanner({ title: "Port 5 is shut down", desc: "Press Clear table, or switch Port security, to bring it back." });
      return null;
    }
    const msgs: AnimMsg[] = [];
    const sts: AnimStatus[] = [];
    const evs: AnimEvent[] = [];
    const n = ps ? 2 : CAP;
    const gap = ps ? 600 : 320;
    const d = dur(4);

    evs.push({
      t: 0,
      ti: "MAC flood",
      x: "The attacker sends frames with made-up source MACs, so the switch keeps learning new addresses. Real entries expire after 300 s without traffic while the attacker keeps its fakes fresh, so this skips ahead to a table that holds only fakes.",
    });

    sts.push({ t: 0, dev: "d4", x: "flooding", k: "bad" });

    for (let j = 0; j < n; j++) {
      const t0 = j * gap;
      const mac = `de:ad:be:ef:00:0${j + 1}`;
      msgs.push({ label: "fake MAC", cls: "rs", dev: 4, t0, d, rev: 0 });

      if (!ps) {
        evs.push({
          t: t0 + d,
          fn: () => {
            setTbl((prev) => {
              const base = j === 0 ? prev.filter((e) => e.fake) : prev;
              return [...base, { mac, port: 5, vl: vlOf(4), fake: true }];
            });
            setLast({
              dm: "random (does not matter)",
              sm: mac,
              act: `Learn ${j + 1} of ${CAP}`,
              n: 0,
              names: "",
              dom: "",
            });
          },
        });
      } else if (j === 0) {
        evs.push({
          t: t0 + d,
          fn: () => {
            setTbl((prev) => [...prev, { mac, port: 5, vl: vlOf(4), fake: true }]);
            setLast({
              dm: "random (does not matter)",
              sm: mac,
              act: "Learn: first MAC on port 5",
              n: 0,
              names: "",
              dom: "",
            });
          },
        });
      } else {
        evs.push({
          t: t0 + d,
          fn: () => {
            setShut(true);
            setTbl((prev) => prev.filter((e) => e.port !== 5));
            setLast({
              dm: "random (does not matter)",
              sm: mac,
              act: "Violation: port 5 shut down",
              n: 0,
              names: "",
              dom: "",
            });
          },
          ti: "Port security shut port 5 down",
          x: "Port 5 may learn one MAC. The second fake MAC broke the rule, so the switch disabled the port and removed its entry. The table stays safe.",
          dn: [4],
        });
      }
    }

    const te = (n - 1) * gap + d;
    sts.push(
      { t: te, dev: "d4", x: ps ? "port shut down" : "table full", k: "bad" },
      { t: te, dev: "sw", x: ps ? "PORT 5 SHUT" : "TABLE FULL", k: "info" }
    );

    if (!ps) {
      evs.push({
        t: te + 80,
        ti: "MAC table full",
        x: "The table is full of fake MACs, so the switch can no longer place real devices. Now send a frame and watch the attacker receive it.",
      });
    }

    tEndRef.current = te + 700;
    return { msgs, sts, evs };
  }, [ps, shut, vlOf]);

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
        clockRef.current += dt;
        const now = clockRef.current;
        const hot: Record<string, boolean> = {};

        /* Update packet pill transforms */
        const visuals = msgsRef.current.map((m) => {
          const u = (now - m.t0) / m.d;
          const P = PT[m.dev];
          if (now >= m.t0 && u < 1) {
            const s = m.rev ? P.L - SA - (P.L - SA - DA) * u : DA + (P.L - SA - DA) * u;
            const q = atPoint(P, s);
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
            if (!m.rev) {
              if (u < 0.07) hot["d" + m.dev] = true;
              if (u > 0.93) hot.sw = true;
            } else {
              if (u < 0.07) hot.sw = true;
              if (u > 0.93) hot["d" + m.dev] = true;
            }
            return {
              transform: `translate(${q[0].toFixed(1)} ${q[1].toFixed(1)}) scale(${sc.toFixed(3)})`,
              opacity: o,
              display: "block",
            };
          }
          const defaultPos = DEV[m.dev];
          return {
            transform: `translate(${defaultPos.x} ${defaultPos.y}) scale(0.6)`,
            opacity: 0,
            display: "none",
          };
        });

        setPkVisuals(visuals);
        setActiveHot(hot);

        /* Update status chips */
        const newStatuses: Record<string, { text: string; k: string }> = {};
        DEV.forEach((_, i) => {
          const id = "d" + i;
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
          if (e.ti && e.x) setBanner({ title: e.ti, desc: e.x });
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
     User Actions & Playback Controls
     -------------------------------------------------------------------------- */
  const handleSend = useCallback(
    (a: number, b: number) => {
      setSel(null);
      const planned = planFrame(a, b);
      if (planned) runAnimation(planned);
    },
    [planFrame, runAnimation]
  );

  const handleSendFrame = useCallback(() => {
    let a: number;
    let b: number;
    if (sel !== null) {
      // User tapped a node: send from that node!
      a = sel;
      // Complementary receiver: 0 -> 2 (Guest 1), 1 -> 3 (Guest 2), 2 -> 0 (Staff 1), 3 -> 1 (Staff 2)
      b = a === 0 ? 2 : a === 1 ? 3 : a === 2 ? 0 : 1;
    } else if (lastPair) {
      // Reply or alternate between devices
      a = lastPair[1] < 4 ? lastPair[1] : 0;
      b = lastPair[0] < 4 ? lastPair[0] : 2;
    } else {
      // Default: Staff 1 (Node 0 on the left) to Guest 1 (Node 2)
      a = 0;
      b = 2;
    }
    handleSend(a, b);
  }, [handleSend, lastPair, sel]);

  const togglePlayPause = useCallback(() => {
    if (isPlaying) {
      // Pause active animation
      cancelAnimationFrame(animFrameRef.current);
      setIsPlaying(false);
      isPlayingRef.current = false;
      setIsPaused(true);
      isPausedRef.current = true;
    } else if (isPaused && activePlanRef.current && clockRef.current < tEndRef.current + 600) {
      // Resume from paused timestamp
      setIsPlaying(true);
      isPlayingRef.current = true;
      setIsPaused(false);
      isPausedRef.current = false;
      lastTimeRef.current = clock.now();
      animFrameRef.current = clock.frame(loopRef.current);
    } else {
      // Idle or completed: send a new frame from sender node
      setIsPaused(false);
      isPausedRef.current = false;
      handleSendFrame();
    }
  }, [handleSendFrame, isPaused, isPlaying]);

  const handleNodeClick = useCallback(
    (i: number) => {
      if (i >= 4) return; // Router & Attacker not selectable senders
      if (sel === null) {
        setSel(i);
        setBanner({ title: `From ${DEV[i].n}`, desc: "Now tap the device it should send to, or press Send Frame." });
      } else if (sel === i) {
        setSel(null);
        setBanner({ title: "Selection cleared", desc: "Tap a device to start a new frame." });
      } else {
        // User clicked sender `sel`, then clicked receiver `i`
        handleSend(sel, i);
      }
    },
    [handleSend, sel]
  );

  const handleBroadcast = useCallback(() => {
    // If a node is selected, broadcast from that node; otherwise broadcast from Staff 1 (node 0)
    const sender = sel !== null ? sel : 0;
    handleSend(sender, -1);
  }, [handleSend, sel]);

  const handleMacFlood = useCallback(() => {
    if (mode === "hub") {
      setBanner({
        title: "A MAC flood does nothing to a hub",
        desc: "The attack fills a switch’s MAC table until it floods like a hub. A hub has no table and already sends every frame to every port, so the attacker can read everything without it.",
        kind: "warn",
      });
      return;
    }
    setSel(null);
    const planned = planFlood();
    if (planned) runAnimation(planned);
    else stopRun();
  }, [mode, planFlood, runAnimation, stopRun]);

  const handleClearTable = useCallback(() => {
    setTbl([]);
    setShut(false);
    setLast(null);
    setLastPair(null);
    setSel(null);
    stopRun();
    setBanner({
      title: "Table cleared",
      desc: "The switch knows nothing again, so the next frame has to be flooded.",
    });
  }, [stopRun]);

  /* Mode switch */
  const handleModeChange = useCallback(
    (newMode: "switch" | "hub") => {
      setMode(newMode);
      setSel(null);
      stopRun();
      setBanner({
        title: newMode === "hub" ? "Hub" : "Switch",
        desc:
          newMode === "hub"
            ? "A hub repeats every frame out of every port. It has no MAC table, so it cannot do VLANs or port security." +
              (vl || ps
                ? ` Your ${vl && ps ? "VLAN and port security settings are" : vl ? "VLAN setting is" : "port security setting is"} paused until you switch back.`
                : "")
            : "A switch reads the destination MAC and keeps a table of which port each device is on." +
              (vl || ps
                ? ` Your ${vl && ps ? "VLAN and port security settings are" : vl ? "VLAN setting is" : "port security setting is"} active again.`
                : ""),
      });
    },
    [ps, stopRun, vl]
  );

  /* VLAN toggle */
  const handleVlanToggle = useCallback(
    (on: boolean) => {
      if (mode === "hub") {
        setBanner({
          title: "VLANs need a switch",
          desc: "A hub works at Layer 1. It repeats the signal out of every port without reading the frame, so it cannot read or add the 802.1Q VLAN tag or keep ports apart. Set Device to Switch to use VLANs.",
          kind: "warn",
        });
        return;
      }
      setVl(on);
      setTbl([]);
      setLast(null);
      setLastPair(null);
      setSel(null);
      stopRun();
      setBanner({
        title: on ? "VLANs on" : "VLANs off",
        desc: on
          ? "Staff ports are in VLAN 10 and guest ports in VLAN 20. Port 6 is a trunk to the router. The table was cleared."
          : "One flat network again. The table was cleared.",
      });
    },
    [mode, stopRun]
  );

  /* Port security toggle */
  const handlePsToggle = useCallback(
    (on: boolean) => {
      if (mode === "hub") {
        setBanner({
          title: "Port security needs a switch",
          desc: "Port security limits which MAC addresses a port may learn. A hub never reads MAC addresses and has no table, so there is nothing to limit. Set Device to Switch to use it.",
          kind: "warn",
        });
        return;
      }
      setPs(on);
      setShut(false);
      stopRun();
      setBanner({
        title: on ? "Port security on" : "Port security off",
        desc: on ? "Each port may now learn only one MAC address. Press MAC flood to test it." : "Ports may learn any number of MAC addresses.",
      });
    },
    [mode, stopRun]
  );

  /* Task click handler for interactive testing */
  const handleTaskClick = useCallback(
    (idx: number) => {
      if (idx === 0) {
        // Task 1: Learn and flood
        if (mode === "hub") setMode("switch");
        if (vl) setVl(false);
        handleClearTable();
        setTimeout(() => handleSend(0, 2), 120);
      } else if (idx === 1) {
        // Task 2: Forward to a known device
        if (mode === "hub") setMode("switch");
        if (vl) setVl(false);
        if (!tbl.some((r) => r.mac === DEV[0].mac)) {
          handleSend(0, 2);
          setTimeout(() => handleSend(2, 0), 1800);
        } else {
          handleSend(2, 0);
        }
      } else if (idx === 2) {
        // Task 3: Compare with a hub
        handleModeChange("hub");
        setTimeout(() => handleSend(0, 1), 120);
      } else if (idx === 3) {
        // Task 4: Split with VLANs
        if (mode === "hub") setMode("switch");
        handleVlanToggle(true);
        setTimeout(() => handleSend(0, -1), 200);
      } else if (idx === 4) {
        // Task 5: Stop a MAC flood
        if (mode === "hub") setMode("switch");
        handlePsToggle(true);
        setTimeout(() => handleMacFlood(), 200);
      }
    },
    [handleClearTable, handleMacFlood, handleModeChange, handlePsToggle, handleSend, handleVlanToggle, mode, tbl, vl]
  );

  /* Milestone progress */
  const firstUnfinished = done.findIndex((d) => !d);
  const allTasksDone = done.every(Boolean);
  const currentTip = allTasksDone ? "All five tasks done. Continue to the game." : TIPS[firstUnfinished];

  const hub = mode === "hub";
  const vlanActive = vl && !hub;

  return (
    <div className="vz71">
      {/* 1. Top CyberThulir Lesson Progress Tracker */}
      <StepTracker
        topicSlug={topicId}
        current="visualize"
        label={tracker.label || "NETWORKING · MODULE 07 · TOPIC 7.1"}
        exitHref={tracker.exitHref || "/learn/modules/networking#module-7"}
        progressPct={50}
        xp={done.filter(Boolean).length * 10}
      />

      {/* 2. Main Two-Column Layout */}
      <main className="vz71-app">
        {/* Left Column: Network Topology Simulator */}
        <section className="vz71-left">
          <div className="vz71-heading">
            <div className="vz71-eye">VISUALIZATION · TOPIC 7.1</div>
            <h1>How a switch moves frames</h1>
            <p className="vz71-sub">
              Send frames and watch the switch learn, forward and flood. Then compare it with a hub, split it into VLANs, and see how a MAC flood is stopped.
            </p>
          </div>

          <div className="vz71-sim">
            {/* Canvas Bar with Live Indicator & Centered Toolbar (Matches 4.1 & 4.2 Standard) */}
            <div className="vz71-canvas-bar">
              <span className="network-ready">
                <i />
                {isPlaying ? "Ready" : isPaused ? "PAUSED" : sel !== null ? "READY TO SEND" : "Ready"}
              </span>

              <div className="vz71-tools">
                <button className="network-viz-secondary"
                  type="button"
                 
                  onClick={handleClearTable}
                  aria-label="Clear table and replay"
                  title="Clear MAC table"
                >Replay</button>
                <button className="network-viz-primary"
                  type="button"
                 
                  onClick={handleSendFrame}
                  title="Send frame between devices"
                >Send</button>
              </div>

              <div className="vz71-pill mono">
                {(hub ? "HUB" : "SWITCH") + " · TABLE " + (hub ? "–" : `${tbl.length} / ${CAP}`) + " · VLANS " + (hub ? "N/A" : vl ? "ON" : "OFF")}
              </div>
            </div>

            {/* Interactive Control Bar */}
            <div className="vz71-controlbar">
              <div className="vz71-controlgroup">
                <span className="vz71-lb">DEVICE</span>
                <div className="vz71-chips">
                  <button
                    type="button"
                    className={`vz71-chip ${mode === "switch" ? "on" : ""}`}
                    onClick={() => handleModeChange("switch")}
                    aria-pressed={mode === "switch"}
                  >
                    Switch
                  </button>
                  <button
                    type="button"
                    className={`vz71-chip ${mode === "hub" ? "on" : ""}`}
                    onClick={() => handleModeChange("hub")}
                    aria-pressed={mode === "hub"}
                  >
                    Hub
                  </button>
                </div>
              </div>

              <div className="vz71-controlgroup">
                <span className="vz71-lb">VLANS</span>
                <div className="vz71-chips">
                  <button
                    type="button"
                    className={`vz71-chip ${!vl ? "on" : ""} ${hub ? "dis" : ""}`}
                    onClick={() => handleVlanToggle(false)}
                    aria-pressed={!vl}
                    aria-disabled={hub}
                    title={hub ? "Needs a switch: a hub cannot do this" : ""}
                  >
                    Off
                  </button>
                  <button
                    type="button"
                    className={`vz71-chip ${vl ? "on" : ""} ${hub ? "dis" : ""}`}
                    onClick={() => handleVlanToggle(true)}
                    aria-pressed={vl}
                    aria-disabled={hub}
                    title={hub ? "Needs a switch: a hub cannot do this" : ""}
                  >
                    On
                  </button>
                </div>
              </div>

              <div className="vz71-controlgroup">
                <span className="vz71-lb">PORT SECURITY</span>
                <div className="vz71-chips">
                  <button
                    type="button"
                    className={`vz71-chip ${!ps ? "on" : ""} ${hub ? "dis" : ""}`}
                    onClick={() => handlePsToggle(false)}
                    aria-pressed={!ps}
                    aria-disabled={hub}
                    title={hub ? "Needs a switch: a hub cannot do this" : ""}
                  >
                    Off
                  </button>
                  <button
                    type="button"
                    className={`vz71-chip ${ps ? "on" : ""} ${hub ? "dis" : ""}`}
                    onClick={() => handlePsToggle(true)}
                    aria-pressed={ps}
                    aria-disabled={hub}
                    title={hub ? "Needs a switch: a hub cannot do this" : ""}
                  >
                    On
                  </button>
                </div>
              </div>

              <div className="vz71-controlgroup">
                <span className="vz71-lb">ACTIONS</span>
                <div className="vz71-chips">
                  <button
                    type="button"
                    className="vz71-chip"
                    style={{ "--c": "#aa8aff" } as React.CSSProperties}
                    onClick={handleBroadcast}
                  >
                    <i />
                    Broadcast
                  </button>
                  <button
                    type="button"
                    className={`vz71-chip warn ${hub ? "dis" : ""}`}
                    style={{ "--c": "#ef6a5a" } as React.CSSProperties}
                    onClick={handleMacFlood}
                    aria-disabled={hub}
                    title={hub ? "Needs a switch: a hub has no MAC table to fill" : ""}
                  >
                    <i />
                    MAC flood
                  </button>
                </div>
              </div>

              <SpeedControl clock={clock} />
              <div className="vz71-controlgroup">
                <span className="vz71-lb">TAP A SENDER, THEN A RECEIVER</span>
              </div>
            </div>

            {/* Network SVG Topology Map */}
            <div className="vz71-netwrap">
              <svg
                id="vz71-map"
                viewBox="0 0 960 470"
                role="group"
                aria-label="Four office devices, an attacker and a router connected to one switch. Frames travel between them."
              >
                {/* VLAN Zones */}
                <g id="zones">
                  <g className={`zone ${vlanActive ? "on" : ""}`} id="z10">
                    <rect className="z10" x={12} y={70} width={220} height={300} rx={22} strokeDasharray="7 5" strokeWidth={1.6} />
                    <text className="zt" x={24} y={62} fill="#2f6fd8">
                      VLAN 10 · STAFF
                    </text>
                  </g>
                  <g className={`zone ${vlanActive ? "on" : ""}`} id="z20">
                    <rect className="z20" x={690} y={42} width={260} height={422} rx={22} strokeDasharray="7 5" strokeWidth={1.6} />
                    <text className="zt" x={702} y={34} fill="#c7700b">
                      VLAN 20 · GUESTS
                    </text>
                  </g>
                </g>

                {/* Cable Links */}
                <g id="links">
                  {DEV.map((d) => {
                    const p = `M${d.x} ${d.y}L${SWC[0]} ${SWC[1]}`;
                    return (
                      <React.Fragment key={`link-${d.id}`}>
                        <path className="lk" d={p} />
                        <path className="ln" d={p} />
                      </React.Fragment>
                    );
                  })}
                </g>

                {/* Central Switch / Hub Box */}
                <g id="sw">
                  <rect
                    id="swbox"
                    className={`swbox ${hub ? "hub" : ""}`}
                    x={SWC[0] - 80}
                    y={SWC[1] - 42}
                    width={160}
                    height={84}
                    rx={16}
                  />
                  <text id="swt1" className="swt1" x={SWC[0]} y={SWC[1] - 14}>
                    {hub ? "Hub" : "Switch"}
                  </text>
                  <text id="swt2" className="swt2" x={SWC[0]} y={SWC[1] + 2}>
                    {hub ? "Layer 1 · repeats signals" : "Layer 2 · reads MACs"}
                  </text>
                  <text id="st_sw" className="stsw" x={SWC[0]} y={SWC[1] + 28}>
                    {switchStatus}
                  </text>

                  {/* 6 Switch Ports */}
                  {DEV.map((d, i) => {
                    const dx = d.x - SWC[0];
                    const dy = d.y - SWC[1];
                    const l = Math.hypot(dx, dy);
                    const ux = dx / l;
                    const uy = dy / l;
                    const t = Math.min(80 / Math.abs(ux || 1e-9), 42 / Math.abs(uy || 1e-9));
                    const cx = SWC[0] + ux * t;
                    const cy = SWC[1] + uy * t;
                    const isShut = i === 4 && shut;
                    const portClass = vlanActive
                      ? i === 5
                        ? " tr"
                        : d.vl === 10
                        ? " v10"
                        : " v20"
                      : "";

                    return (
                      <g key={`port-${i}`}>
                        <circle className={`pcir${portClass}${isShut ? " shut" : ""}`} cx={cx} cy={cy} r={11} />
                        <text className="pnum" x={cx} y={cy}>
                          {i + 1}
                        </text>
                      </g>
                    );
                  })}
                </g>

                {/* Device Nodes */}
                <g id="nodes">
                  {DEV.map((d, i) => {
                    const isSelectable = i < 4;
                    const isSelected = sel === i;
                    const isHot = !!activeHot["d" + i];
                    const isShut = i === 4 && shut;
                    const nodeClass = `nodeg ${d.c}${isSelected ? " sel" : ""}${isHot ? " hot" : ""}${isShut ? " shut" : ""}`;
                    const status = liveStatuses["d" + i];

                    return (
                      <g
                        key={d.id}
                        className={nodeClass}
                        id={`n_${i}`}
                        transform={`translate(${d.x} ${d.y})`}
                        data-dev={isSelectable ? i : undefined}
                        tabIndex={isSelectable ? 0 : undefined}
                        role={isSelectable ? "button" : undefined}
                        aria-label={isSelectable ? `${d.n}, MAC ending ${d.mac.slice(-2)}` : undefined}
                        onClick={() => handleNodeClick(i)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            handleNodeClick(i);
                          }
                        }}
                      >
                        <circle className="ring" r={R} />
                        <circle className="body" r={R} />

                        {/* Node Icons */}
                        <g transform="scale(0.8)">
                          {d.c === "r" && (
                            <>
                              <circle className="ic" cx={0} cy={0} r={5} />
                              <path className="ic" d="M0 -8v-12M-4 -16l4 -4 4 4M0 8v12M-4 16l4 4 4 -4M-8 0h-12M-16 -4l-4 4 4 4M8 0h12M16 -4l4 4 -4 4" />
                            </>
                          )}
                          {d.c === "a" && (
                            <>
                              <path className="ic" d="M0 -16L16 12H-16Z" />
                              <path className="ic" d="M0 -5v8M0 8v1" />
                            </>
                          )}
                          {d.c !== "r" && d.c !== "a" && (
                            <>
                              <rect className="ic" x={-13} y={-12} width={26} height={17} rx={2} />
                              <path className="ic" d="M-18 12h36M-6 5v7M6 5v7" />
                            </>
                          )}
                        </g>

                        {/* Device Labels */}
                        {i === 5 ? (
                          <>
                            <text className="nname" x={0} y={R + 17}>
                              Router
                            </text>
                            <text className="nmac" x={0} y={R + 31}>
                              MAC {sh(d.mac)}
                            </text>
                            <text className={`stt ${status ? status.k : ""}`} x={0} y={R + 45}>
                              {status ? status.text : ""}
                            </text>
                            <text className={`vlt ${vlanActive ? "on" : ""}`} x={62} y={4} fill="#6b45d8" style={{ textAnchor: "start" }}>
                              TRUNK · ALL VLANS
                            </text>
                          </>
                        ) : (
                          <>
                            <text className="nname" x={0} y={R + 17}>
                              {d.n}
                            </text>
                            <text className="nmac" x={0} y={R + 31}>
                              MAC {sh(d.mac)}
                            </text>
                            <text className={`stt ${status ? status.k : ""}`} x={0} y={R + 45}>
                              {status ? status.text : ""}
                            </text>
                            <text
                              className={`vlt ${vlanActive ? "on" : ""}`}
                              x={0}
                              y={-R - 8}
                              fill={d.vl === 10 ? "#2f6fd8" : "#c7700b"}
                            >
                              VLAN {d.vl}
                            </text>
                          </>
                        )}
                      </g>
                    );
                  })}
                </g>

                {/* Animated Flying Frames */}
                <g id="mgl">
                  {msgsRef.current.map((m, k) => {
                    const visual = pkVisuals[k];
                    const w = m.label.length * 7.4 + 20;
                    const defaultPos = DEV[m.dev];
                    return (
                      <g
                        key={`frame-pk-${k}`}
                        className={`mg ${m.cls}`}
                        transform={visual?.transform || `translate(${defaultPos.x} ${defaultPos.y}) scale(0.6)`}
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
            <div className="vz71-legend" aria-hidden="true">
              <span>
                <i style={{ background: "#fff1bd", borderColor: "#f3b72e" }} />
                Frame
              </span>
              <span>
                <i style={{ background: "#f0eaff", borderColor: "#aa8aff" }} />
                Broadcast
              </span>
              <span>
                <i style={{ background: "#dcebff", borderColor: "#1764ed" }} />
                802.1Q tagged (trunk)
              </span>
              <span>
                <i style={{ background: "#ffe0dc", borderColor: "#ef6a5a" }} />
                Fake MAC
              </span>
            </div>

            {/* 5 Milestone Learning Tasks with Standard step-ic Icons */}
            <div className="vz71-stepsrow">
              <div
                className={`vz71-st ${done[0] ? "d" : ""}`}
                onClick={() => handleTaskClick(0)}
                title="Click to test Task 1: Learn and flood"
              >
                <span className="vz71-step-ic">
                  <Icon name={done[0] ? "ic-check" : "ic-radar"} size={13} />
                </span>
                <div>
                  <b>1. Learn and flood</b>
                  <span>Switch floods unknown unicast.</span>
                </div>
              </div>

              <div
                className={`vz71-st ${done[1] ? "d" : ""}`}
                onClick={() => handleTaskClick(1)}
                title="Click to test Task 2: Forward to a known device"
              >
                <span className="vz71-step-ic">
                  <Icon name={done[1] ? "ic-check" : "ic-radar"} size={13} />
                </span>
                <div>
                  <b>2. Forward to a known device</b>
                  <span>Direct unicast to learned port.</span>
                </div>
              </div>

              <div
                className={`vz71-st ${done[2] ? "d" : ""}`}
                onClick={() => handleTaskClick(2)}
                title="Click to test Task 3: Compare with a hub"
              >
                <span className="vz71-step-ic">
                  <Icon name={done[2] ? "ic-check" : "ic-radar"} size={13} />
                </span>
                <div>
                  <b>3. Compare with a hub</b>
                  <span>Layer 1 signal repetition.</span>
                </div>
              </div>

              <div
                className={`vz71-st ${done[3] ? "d" : ""}`}
                onClick={() => handleTaskClick(3)}
                title="Click to test Task 4: Split with VLANs"
              >
                <span className="vz71-step-ic">
                  <Icon name={done[3] ? "ic-check" : "ic-radar"} size={13} />
                </span>
                <div>
                  <b>4. Split with VLANs</b>
                  <span>Separate broadcast domains.</span>
                </div>
              </div>

              <div
                className={`vz71-st ${done[4] ? "d" : ""}`}
                onClick={() => handleTaskClick(4)}
                title="Click to test Task 5: Stop a MAC flood"
              >
                <span className="vz71-step-ic">
                  <Icon name={done[4] ? "ic-check" : "ic-radar"} size={13} />
                </span>
                <div>
                  <b>5. Stop a MAC flood</b>
                  <span>Port security shuts port down.</span>
                </div>
              </div>
            </div>

            {/* Pedagogical Tip */}
            <div className="vz71-tip">
              <b>TIP</b>
              <span>{currentTip}</span>
            </div>
          </div>
        </section>

        {/* Right Column: MAC Address Table & Last Frame Inspector */}
        <aside className="vz71-right">
          {/* MAC Address Table */}
          <section className="vz71-sidecard">
            <div className="vz71-sidehead">
              <b>MAC ADDRESS TABLE</b>
              <span className="vz71-hop">{hub ? "NO TABLE" : `${tbl.length} / ${CAP}`}</span>
            </div>
            <div id="tb">
              {hub ? (
                <div className="vz71-note">
                  A hub has no table. It repeats every frame out of every other port.
                </div>
              ) : (
                <>
                  <div className="vz71-tr2 th">
                    <b>MAC ADDRESS</b>
                    <i>PORT</i>
                    <u>VLAN</u>
                  </div>
                  {Array.from({ length: CAP }).map((_, k) => {
                    const e = tbl[k];
                    return e ? (
                      <div key={`entry-${k}`} className={`vz71-tr2 ${e.fake ? "fk" : ""}`}>
                        <b>{e.mac}</b>
                        <i>P{e.port}</i>
                        <u>{e.vl || "–"}</u>
                      </div>
                    ) : (
                      <div key={`empty-${k}`} className="vz71-tr2 em">
                        <b>–</b>
                        <i></i>
                        <u></u>
                      </div>
                    );
                  })}
                </>
              )}
            </div>
            <div className="vz71-tnote">Entries expire after about 300 s without traffic.</div>
          </section>

          {/* Last Frame Inspector */}
          <section className="vz71-sidecard">
            <div className="vz71-sidehead">
              <b>LAST FRAME</b>
            </div>
            <div className="vz71-hdr">
              <div className="vz71-hc">
                <span>Frame</span>
                <b>dst MAC · src MAC · IP packet</b>
              </div>
              {last ? (
                <>
                  <div className="vz71-hc">
                    <span>Destination MAC</span>
                    <b>{last.dm}</b>
                  </div>
                  <div className="vz71-hc">
                    <span>Source MAC</span>
                    <b>{last.sm}</b>
                  </div>
                  <div className={`vz71-hc ${/Violation|full/i.test(last.act) ? "bad" : ""}`}>
                    <span>Switch action</span>
                    <b>{last.act}</b>
                  </div>
                  {(last.n != null || last.names) && (
                    <>
                      <div className="vz71-hc">
                        <span>Copies sent</span>
                        <b>{last.n}</b>
                      </div>
                      <div className="vz71-hc">
                        <span>Reached</span>
                        <b>{last.names || "nobody"}</b>
                      </div>
                    </>
                  )}
                  {last.dom && (
                    <div className="vz71-hc">
                      <span>Broadcast domain</span>
                      <b>{last.dom}</b>
                    </div>
                  )}
                </>
              ) : (
                <div className="vz71-note">Send a frame to see how it is handled.</div>
              )}
            </div>
          </section>
          <SimulationLog event={switchStatus || banner.title} />
        </aside>
      </main>

      {/* 3. Footer Bar with Back and Continue (Exact Match to Old Visualizations) */}
      <footer className="vz71-foot">
        <Link href={stageHref({ id: topicId }, "concept")} className="btn vz71-back">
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
