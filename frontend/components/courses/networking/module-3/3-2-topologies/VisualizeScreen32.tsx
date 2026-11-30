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
import "./visualize32.css";
import "../../visualize-actions.css";

/* --- Constants & Types --- */
type TopologyType = "p2p" | "bus" | "star" | "ring" | "mesh" | "tree" | "hybrid";
type BreakType = "none" | "weak" | "one" | "custom";
type MessageType = "one" | "all";

interface TopologyDef {
  id: TopologyType;
  label: string;
  color: string;
}

const TOPO: TopologyDef[] = [
  { id: "p2p", label: "Point-to-point", color: "#7383a7" },
  { id: "bus", label: "Bus", color: "#f3b72e" },
  { id: "star", label: "Star", color: "#36b8f7" },
  { id: "ring", label: "Ring", color: "#aa8aff" },
  { id: "mesh", label: "Mesh", color: "#13c99a" },
  { id: "tree", label: "Tree", color: "#1764ed" },
  { id: "hybrid", label: "Hybrid", color: "#ec6fa9" },
];

const WEAK: Record<TopologyType, string> = {
  p2p: "The one link",
  bus: "The main cable",
  star: "The central device",
  ring: "A break in a single ring",
  mesh: "The cost of the many links",
  tree: "Links near the root",
  hybrid: "Depends on the parts",
};

const TIP: Record<TopologyType, string> = {
  p2p: "Two devices, one direct link. All of its speed belongs to the two ends, but if the link fails, both lose contact.",
  bus: "Every device sees every signal on the shared cable, and only the device a message is meant for should accept it. A terminator at each end stops signals bouncing back.",
  star: "All traffic passes through the centre. A switch normally sends a message only to the port it is meant for, but a broadcast still reaches everyone.",
  ring: "Each device links to two neighbours. In a single ring, data goes one way round, so the reply must travel the rest of the loop. A dual ring can send data the other way.",
  mesh: "If one link fails, traffic takes another path. A full mesh needs n × (n − 1) ÷ 2 links, so most real meshes are partial.",
  tree: "Stars arranged in layers. Links and switches near the top matter most: if one fails, everything below it loses its connection.",
  hybrid: "Each office here is a star, and the office switches are joined in a ring. Which failures it survives depends on which part breaks.",
};

const LET = "ABCDEFGH";
const HOP = 650;
const HOLD = 1700;

interface NodeDef {
  id: string;
  x: number;
  y: number;
  t: "dev" | "sw" | "tap" | "term";
  lb: string;
}

interface LinkDef {
  id: string;
  a: string;
  b: string;
  k: "n" | "bb" | "drop";
}

interface GraphData {
  N: NodeDef[];
  K: LinkDef[];
  devs: string[];
  m: {
    weak?: {
      node?: string;
      link?: string;
    };
  };
  by: Record<string, NodeDef>;
  lt: string;
}

interface Move {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  t0: number;
  t1: number;
  die?: boolean;
  cls: string;
  lab: string;
  linkId?: string;
}

interface EventItem {
  id: string;
  t: number;
  st: "src" | "seen" | "ok" | "bad" | "gbl";
}

interface PlanResult {
  title: string;
  text: string;
  kind?: "ok" | "warn" | "bad";
  fail?: boolean;
  half?: boolean;
  part?: boolean;
  reroute?: boolean | number;
}

interface PlanData {
  mv: Move[];
  ev: EventItem[];
  tEnd: number;
  s: string;
  t: string | null;
  res: PlanResult;
  empty?: boolean;
  seen?: string[];
  path?: string;
}

export function VisualizeScreen32({ topicId, continueHref, tracker }: TopicScreenProps) {
  const clock = usePlaybackClock();
  /* State */
  const [tp, setTp] = useState<TopologyType>("star");
  const [n, setN] = useState<number>(6);
  const [dual, setDual] = useState<boolean>(false);
  const [full, setFull] = useState<boolean>(true);
  const [brk, setBrk] = useState<BreakType>("none");
  const [bc, setBc] = useState<boolean>(false); // broadcast
  const [failed, setFailed] = useState<Record<string, number>>({});
  const [cut, setCut] = useState<Record<string, number>>({});
  const [msgNo, setMsgNo] = useState<number>(1);
  const [runs, setRuns] = useState<Record<string, number>>({});
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [isMobile, setIsMobile] = useState<boolean>(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(max-width: 820px)");
    setIsMobile(mq.matches);
    const handler = (e: MediaQueryListEvent) => setIsMobile(e.matches);
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, []);

  /* Animation & Simulation Refs */
  const kRef = useRef<number>(0);
  const curRef = useRef<PlanData | null>(null);
  const t0Ref = useRef<number>(0);
  const lastTRef = useRef<number>(0);
  const pausedRef = useRef<boolean>(false);
  const endedRef = useRef<boolean>(false);
  const lastPairRef = useRef<[string, string] | null>(null);
  const animFrameRef = useRef<number>(0);

  /* Reactive UI Mirror */
  const [banner, setBanner] = useState<{ title: string; text: string; kind?: "ok" | "warn" | "bad" }>({
    title: "Ready to test",
    text: "Pick a topology and send messages, or click devices/links to break them.",
    kind: "ok",
  });
  const [activeLinks, setActiveLinks] = useState<Record<string, boolean>>({});
  const [nodeState, setNodeState] = useState<Record<string, { st: string; tag: string; hot: boolean }>>({});
  const [packetList, setPacketList] = useState<
    Array<{ x: number; y: number; lab: string; cls: string; dead?: boolean; key: string }>
  >([]);
  const [inspectorData, setInspectorData] = useState<{
    hopBadge: string;
    fields: Array<{ label: string; val: string; wide?: boolean; kind?: string }>;
  }>({
    hopBadge: "MESSAGE 1",
    fields: [],
  });

  /* Calculate Layout */
  const G = useMemo<GraphData>(() => {
    const N: NodeDef[] = [];
    const K: LinkDef[] = [];
    const devs: string[] = [];
    const m: { weak?: { node?: string; link?: string } } = {};

    const isFit = tp === "ring" || tp === "star" || tp === "mesh";
    const centerNodeX = isFit && isMobile ? 240 : 480;
    const centerNodeY = isFit && isMobile ? 200 : 220;
    const rx = isFit && isMobile ? 165 : 300;
    const ry = isFit && isMobile ? 145 : 150;

    function node(id: string, x: number, y: number, t: "dev" | "sw" | "tap" | "term", lb?: string) {
      N.push({ id, x, y, t, lb: lb || id });
      if (t === "dev") devs.push(id);
    }
    function link(a: string, b: string, kd: "n" | "bb" | "drop" = "n") {
      K.push({ id: `${a}-${b}`, a, b, k: kd });
    }
    function ell(i: number, c: number): [number, number] {
      const a = -Math.PI / 2 + (i * 2 * Math.PI) / c;
      return [centerNodeX + rx * Math.cos(a), centerNodeY + ry * Math.sin(a)];
    }

    let i: number;
    let p: [number, number];

    if (tp === "p2p") {
      node("A", 250, 220, "dev");
      node("B", 710, 220, "dev");
      link("A", "B");
      m.weak = { link: "A-B" };
    } else if (tp === "bus") {
      node("T1", 80, 220, "term");
      let prev = "T1";
      for (i = 0; i < n; i++) {
        const x = 150 + i * (660 / (n - 1));
        node(`P${i}`, x, 220, "tap");
        node(LET[i], x, i % 2 ? 335 : 105, "dev");
        link(prev, `P${i}`, "bb");
        link(LET[i], `P${i}`, "drop");
        prev = `P${i}`;
      }
      node("T2", 880, 220, "term");
      link(prev, "T2", "bb");
      m.weak = { link: `P${Math.floor(n / 2) - 1}-P${Math.floor(n / 2)}` };
    } else if (tp === "star") {
      node("SW", centerNodeX, centerNodeY, "sw", "Switch");
      for (i = 0; i < n; i++) {
        p = ell(i, n);
        node(LET[i], p[0], p[1], "dev");
        link(LET[i], "SW");
      }
      m.weak = { node: "SW" };
    } else if (tp === "ring") {
      for (i = 0; i < n; i++) {
        p = ell(i, n);
        node(LET[i], p[0], p[1], "dev");
      }
      for (i = 0; i < n; i++) link(LET[i], LET[(i + 1) % n]);
      m.weak = { link: `${LET[0]}-${LET[1]}` };
    } else if (tp === "mesh") {
      for (i = 0; i < n; i++) {
        p = ell(i, n);
        node(LET[i], p[0], p[1], "dev");
      }
      const seen: Record<string, number> = {};
      function ml(a: number, b: number) {
        const x = Math.min(a, b);
        const y = Math.max(a, b);
        const key = `${x}_${y}`;
        if (a === b || seen[key]) return;
        seen[key] = 1;
        link(LET[x], LET[y]);
      }
      for (i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
          if (full) ml(i, j);
        }
      }
      if (!full) {
        for (i = 0; i < n; i++) {
          ml(i, (i + 1) % n);
          if (i % 2 === 0) ml(i, (i + 2) % n);
        }
      }
      const w = `A-${LET[Math.floor(n / 2)]}`;
      m.weak = { link: K.some((l) => l.id === w) ? w : "A-B" };
    } else if (tp === "tree") {
      node("R", 480, 62, "sw", "Root switch");
      ([
        [200, "S1"],
        [480, "S2"],
        [760, "S3"],
      ] as [number, string][]).forEach((q) => {
        node(q[1], q[0], 200, "sw", "Floor switch");
        link("R", q[1]);
      });
      [120, 280, 400, 560, 680, 840].forEach((x, idx) => {
        node(LET[idx], x, 345, "dev");
        link(`S${1 + Math.floor(idx / 2)}`, LET[idx]);
      });
      m.weak = { link: "R-S1" };
    } else {
      // hybrid
      node("O1", 480, 150, "sw", "Office switch");
      node("O2", 265, 300, "sw", "Office switch");
      node("O3", 695, 300, "sw", "Office switch");
      link("O1", "O2");
      link("O2", "O3");
      link("O3", "O1");
      ([
        [370, 55, "O1"],
        [590, 55, "O1"],
        [95, 250, "O2"],
        [175, 380, "O2"],
        [865, 250, "O3"],
        [785, 380, "O3"],
      ] as [number, number, string][]).forEach((q, idx) => {
        node(LET[idx], q[0], q[1], "dev");
        link(LET[idx], q[2]);
      });
      m.weak = { node: "O2" };
    }

    const by: Record<string, NodeDef> = {};
    N.forEach((x) => {
      by[x.id] = x;
    });

    const L = K.filter((l) => l.k !== "drop").length;
    let lt = "";
    if (tp === "bus") lt = "1 SHARED CABLE";
    else if (tp === "mesh" && full) lt = `${n}×${n - 1}÷2 = ${L} LINKS`;
    else if (tp === "ring" && dual) lt = `2 RINGS OF ${L} LINKS`;
    else lt = `${L}${L === 1 ? " LINK" : " LINKS"}`;

    return { N, K, devs, m, by, lt };
  }, [tp, n, dual, full, isMobile]);

  /* Graph Helpers */
  const lk = useCallback(
    (a: string, b: string): LinkDef | null => {
      for (let i = 0; i < G.K.length; i++) {
        const l = G.K[i];
        if ((l.a === a && l.b === b) || (l.a === b && l.b === a)) return l;
      }
      return null;
    },
    [G]
  );

  const nb = useCallback(
    (u: string): [string, LinkDef][] => {
      const r: [string, LinkDef][] = [];
      G.K.forEach((l) => {
        if (l.a === u) r.push([l.b, l]);
        else if (l.b === u) r.push([l.a, l]);
      });
      return r;
    },
    [G]
  );

  const bfs = useCallback(
    (s: string, t: string, useBreak: boolean): string[] | null => {
      const prev: Record<string, string> = {};
      const q = [s];
      prev[s] = s;
      while (q.length) {
        const u = q.shift()!;
        if (u === t) break;
        nb(u).forEach(([v, l]) => {
          if (prev[v] !== undefined) return;
          if (useBreak && (cut[l.id] || failed[v])) return;
          prev[v] = u;
          q.push(v);
        });
      }
      if (prev[t] === undefined) return null;
      const p = [t];
      while (p[0] !== s) p.unshift(prev[p[0]]);
      return p;
    },
    [nb, cut, failed]
  );

  const cw = useCallback(
    (a: string, b: string): string[] => {
      const d = G.devs;
      let i = d.indexOf(a);
      const p = [a];
      do {
        i = (i + 1) % d.length;
        p.push(d[i]);
      } while (d[i] !== b);
      return p;
    },
    [G]
  );

  const clear = useCallback(
    (p: string[]): boolean => {
      for (let i = 0; i < p.length - 1; i++) {
        const l = lk(p[i], p[i + 1]);
        if (!l || cut[l.id] || failed[p[i + 1]]) return false;
      }
      return true;
    },
    [lk, cut, failed]
  );

  const busCut = useCallback((): boolean => {
    return tp === "bus" && G.K.some((l) => l.k === "bb" && cut[l.id]);
  }, [tp, G, cut]);

  const single = useCallback((): boolean => {
    return tp === "ring" && !dual;
  }, [tp, dual]);

  const nBreaks = useCallback((): number => {
    return Object.keys(cut).length + Object.keys(failed).length;
  }, [cut, failed]);

  const talk = useCallback(
    (a: string, b: string): boolean => {
      if (failed[a] || failed[b]) return false;
      if (busCut()) return false;
      if (single()) return clear(cw(a, b)) && clear(cw(b, a));
      return !!bfs(a, b, true);
    },
    [failed, busCut, single, clear, cw, bfs]
  );

  /* Connected Pair Stats */
  const pairStats = useMemo(() => {
    const d = G.devs;
    const tot = (d.length * (d.length - 1)) / 2;
    let ok = 0;
    for (let i = 0; i < d.length; i++) {
      for (let j = i + 1; j < d.length; j++) {
        if (talk(d[i], d[j])) ok++;
      }
    }
    return { ok, tot, pct: tot ? Math.round((ok / tot) * 100) : 0 };
  }, [G, talk]);

  /* Task Progress Calculation */
  const tasksDone = useMemo<[boolean, boolean, boolean, boolean]>(() => {
    const t0 = !!runs["star-centre"];
    const t1 = !!runs["bus-cut"];
    const t2 = !!runs["ring-ok"] && !!runs["mesh-ok"];
    const t3 = !!runs["bus-one"] && !!runs["star-one"];
    return [t0, t1, t2, t3];
  }, [runs]);

  const allDone = tasksDone[0] && tasksDone[1] && tasksDone[2] && tasksDone[3];
  const totalXp = allDone ? 40 : 0;

  /* Helper text for plan */
  const okText = useCallback(
    (p: string[]): string => {
      const m = p.map((v) => G.by[v]?.lb || v).join(" → ");
      const map: Record<string, string> = {
        p2p: "Straight down the one link.",
        star: `Through the centre: ${m}. The switch sent it only to ${p[p.length - 1]}.`,
        mesh: p.length === 2 ? "Straight down a direct link." : `Across ${p.length - 1} links: ${m}.`,
        tree: `Up to a shared switch, then back down: ${m}.`,
        hybrid: `Through the office switches: ${m}.`,
        ring: `Passed from neighbour to neighbour: ${m}.`,
      };
      return map[tp] || m;
    },
    [G, tp]
  );

  const failText = useCallback(
    (w: { t: number; dead?: string; at?: number }, p: string[]): PlanResult => {
      const d = w.dead;
      const x = d ? G.by[d] : null;
      if (tp === "p2p") {
        return {
          title: "Both ends lost contact",
          text: "The only link is down, so the two devices cannot reach each other.",
          kind: "bad",
          fail: true,
        };
      }
      if (tp === "star" && failed.SW) {
        return {
          title: "The whole star stops",
          text: "Every message passes through the centre, and it is down. That is a single point of failure.",
          kind: "bad",
          fail: true,
        };
      }
      if (tp === "tree" && x && (x.t === "sw" || (lk(p[w.at ?? 0], d!) || ({} as LinkDef)).a === "R")) {
        return {
          title: "Cut off below the break",
          text: "A link near the root is down, so everything below it loses its connection. Devices in the same branch can still talk.",
          kind: "bad",
          fail: true,
        };
      }
      if (tp === "hybrid" && failed.O2) {
        return {
          title: "One office cut off",
          text: "That office’s switch is down, so its devices are cut off. The other offices keep working through the ring.",
          kind: "warn",
          fail: true,
        };
      }
      return {
        title: "Message lost",
        text: "Every path to the destination passes through a broken part.",
        kind: "bad",
        fail: true,
      };
    },
    [tp, failed, G, lk]
  );

  /* Message Planning */
  const plan = useCallback(
    (pair?: [string, string]): PlanData => {
      const P: PlanData = {
        mv: [],
        ev: [],
        tEnd: 0,
        s: "",
        t: null,
        res: { title: "", text: "" },
      };

      const alive = G.devs.filter((d) => !failed[d]);
      if (alive.length < 2) {
        P.res = {
          title: "Nobody to talk to",
          text: "Fewer than two devices are working. Fix something to send again.",
          kind: "warn",
          fail: true,
        };
        P.empty = true;
        return P;
      }

      let s: string;
      let t: string;
      if (pair && !failed[pair[0]] && !failed[pair[1]]) {
        s = pair[0];
        t = pair[1];
      } else {
        s = alive[kRef.current % alive.length];
        t = alive[(kRef.current + Math.floor(alive.length / 2)) % alive.length];
        kRef.current++;
      }

      lastPairRef.current = [s, t];
      P.s = s;
      P.t = bc ? null : t;
      P.ev.push({ id: s, t: 0, st: "src" });

      const t0 = 250;

      function mv(
        a: string,
        b: string,
        ta: number,
        dur: number,
        die: boolean,
        cls = "",
        lab = bc ? "ALL" : "MSG"
      ): number {
        const A = G.by[a];
        const B = G.by[b];
        const f = die ? (failed[b] ? 0.8 : 0.5) : 1;
        const l = lk(a, b);
        P.mv.push({
          x1: A.x,
          y1: A.y,
          x2: A.x + (B.x - A.x) * f,
          y2: A.y + (B.y - A.y) * f,
          t0: ta,
          t1: ta + dur * f,
          die,
          cls,
          lab,
          linkId: l ? l.id : undefined,
        });
        return ta + dur * f;
      }

      function walk(
        p: string[],
        ta: number,
        cls = "",
        lab = bc ? "ALL" : "MSG"
      ): { t: number; dead?: string; at?: number } {
        for (let i = 0; i < p.length - 1; i++) {
          const l = lk(p[i], p[i + 1]);
          const bad = !l || !!cut[l.id] || !!failed[p[i + 1]];
          ta = mv(p[i], p[i + 1], ta, HOP, bad, cls, lab);
          if (bad) return { t: ta, dead: p[i + 1], at: i };
          const x = G.by[p[i + 1]];
          if (x.t === "dev" && i < p.length - 2) {
            P.ev.push({ id: x.id, t: ta, st: "seen" });
          }
        }
        return { t: ta };
      }

      function flood(): { tm: Record<string, number>; reached: string[] } {
        const tm: Record<string, number> = {};
        const q = [s];
        tm[s] = t0;
        const reached: string[] = [];
        while (q.length) {
          const u = q.shift()!;
          nb(u).forEach(([v, l]) => {
            if (tm[v] !== undefined) return;
            const vx = G.by[v];
            if (vx.t === "term") return;
            const dur = tp === "bus" ? HOP * 0.45 : HOP;
            if (cut[l.id] || failed[v]) {
              mv(u, v, tm[u], dur, true);
              tm[v] = -1;
              return;
            }
            tm[v] = mv(u, v, tm[u], dur, false);
            q.push(v);
            if (vx.t === "dev") reached.push(v);
          });
        }
        return { tm, reached };
      }

      let R: PlanResult = { title: "", text: "" };

      if (tp === "bus") {
        const f = flood();
        const bad = busCut();
        f.reached.forEach((v) => {
          P.ev.push({ id: v, t: f.tm[v], st: bad ? "gbl" : bc || v === t ? "ok" : "seen" });
        });
        if (!bc && f.reached.indexOf(t) < 0) {
          P.ev.push({ id: t, t: t0 + HOP * 3, st: "bad" });
        }
        P.seen = f.reached;
        P.path = "Everyone on the cable";
        if (bad) {
          R = {
            title: "The whole bus stops",
            text: "The cut leaves open cable ends with no terminator, so signals bounce back and garble everything, even for devices on the same side.",
            kind: "bad",
            fail: true,
          };
        } else {
          R = bc
            ? {
              title: "Broadcast delivered",
              text: "Every device on the shared cable received it.",
              kind: "ok",
            }
            : {
              title: "Delivered, and everyone saw it",
              text: `The signal ran along the whole cable. Every device saw it, but only ${t} accepted it.`,
              kind: "ok",
            };
        }
      } else if (bc && single()) {
        const p = cw(s, s);
        const w = walk(p, t0, "", "ALL");
        const got: string[] = [];
        for (let i = 1; i < p.length - 1; i++) {
          if (w.at !== undefined && i > w.at) break;
          got.push(p[i]);
        }
        P.ev = P.ev.filter((e) => e.st !== "seen");
        got.forEach((v, idx) => {
          P.ev.push({ id: v, t: t0 + (idx + 1) * HOP, st: "ok" });
        });
        G.devs.forEach((v) => {
          if (v !== s && got.indexOf(v) < 0 && !failed[v]) {
            P.ev.push({ id: v, t: w.t, st: "bad" });
          }
        });
        P.seen = got;
        P.path = "Once around the loop";
        R = w.dead
          ? {
            title: "The loop is broken",
            text: "The broadcast goes one way round a single ring, so it stops at the break. A dual ring could go the other way.",
            kind: "bad",
            fail: true,
          }
          : {
            title: "Broadcast went round the loop",
            text: `Each device passed it to its neighbour until it came back to ${s}.`,
            kind: "ok",
          };
      } else if (bc) {
        const f2 = flood();
        f2.reached.forEach((v) => {
          P.ev.push({ id: v, t: f2.tm[v], st: "ok" });
        });
        const miss = G.devs.filter((v) => v !== s && !failed[v] && f2.reached.indexOf(v) < 0);
        miss.forEach((v) => {
          P.ev.push({ id: v, t: t0 + HOP * 3, st: "bad" });
        });
        P.seen = f2.reached;
        P.path = "Copied to every link";
        R = miss.length
          ? {
            title: "Some devices missed it",
            text: `${miss.length > 1 ? miss.slice(0, -1).join(", ") + " and " + miss[miss.length - 1] : miss[0]
              } could not be reached because of the break.`,
            kind: "warn",
            fail: true,
            part: f2.reached.length > 0,
          }
          : {
            title: "Broadcast delivered",
            text: "A broadcast reaches every device, even through a switch.",
            kind: "ok",
          };
      } else if (single()) {
        const p1 = cw(s, t);
        const w1 = walk(p1, t0);
        if (w1.dead) {
          P.ev.push({ id: t, t: w1.t, st: "bad" });
          R = {
            title: "Stopped at the break",
            text: "Data goes one way round a single ring, so this message cannot get past the break.",
            kind: "bad",
            fail: true,
          };
        } else {
          P.ev.push({ id: t, t: w1.t, st: "ok" });
          const p2 = cw(t, s);
          const w2 = walk(p2, w1.t + 200, "rpl", "REPLY");
          if (w2.dead) {
            R = {
              title: "Delivered, but the reply is stuck",
              text: "The reply must carry on round the loop, and it hits the break. In a single ring, one break stops two-way traffic.",
              kind: "warn",
              fail: true,
              half: true,
            };
          } else {
            R = {
              title: "Delivered and answered",
              text: `The message went one way round to ${t}, and the reply carried on round the rest of the loop.`,
              kind: "ok",
            };
          }
        }
        P.path = p1.join(" → ");
        P.seen = w1.dead ? [] : p1.slice(1);
      } else {
        const ok = bfs(s, t, true);
        const intact = bfs(s, t, false);
        if (ok) {
          const w3 = walk(ok, t0);
          P.ev.push({ id: t, t: w3.t, st: "ok" });
          P.path = ok.map((v) => G.by[v]?.lb || v).join(" → ");
          P.seen = ok.slice(1).filter((v) => G.by[v]?.t === "dev");
          const rr = nBreaks() > 0 && (!intact || ok.length > intact.length || !clear(intact));
          R = rr
            ? {
              title: "Rerouted around the break",
              text: `The direct path is broken, so the message took another path to ${t}.`,
              kind: "ok",
              reroute: 1,
            }
            : nBreaks() > 0
              ? {
                title: "Not affected by the break",
                text: `This path does not use the broken part, so ${t} still gets the message.`,
                kind: "ok",
              }
              : {
                title: "Delivered",
                text: okText(ok),
                kind: "ok",
              };
        } else {
          const intactPath = intact || [s, t];
          const w4 = walk(intactPath, t0);
          P.ev.push({ id: t, t: w4.t + HOP * 0.4, st: "bad" });
          P.path = intactPath.map((v) => G.by[v]?.lb || v).join(" → ");
          P.seen = [];
          R = failText(w4, intactPath);
        }
      }

      P.res = R;
      P.tEnd = 0;
      P.mv.forEach((m) => {
        P.tEnd = Math.max(P.tEnd, m.t1);
      });
      P.ev.forEach((e) => {
        P.tEnd = Math.max(P.tEnd, e.t);
      });
      P.tEnd += 300;

      return P;
    },
    [G, failed, cut, bc, single, cw, nb, tp, busCut, bfs, clear, nBreaks, okText, failText, lk]
  );

  /* Credit & Run Tracking */
  const recordCredit = useCallback(
    (curPlan: PlanData) => {
      const R = curPlan.res;
      setRuns((prev) => {
        const next = { ...prev };
        if (tp === "star" && failed.SW) next["star-centre"] = 1;
        if (busCut()) next["bus-cut"] = 1;
        if (!bc && !R.fail && nBreaks() > 0 && Object.keys(cut).length > 0) {
          if (tp === "ring" && dual) next["ring-ok"] = 1;
          if (tp === "mesh") next["mesh-ok"] = 1;
        }
        if (!bc && !R.fail && tp === "bus") next["bus-one"] = 1;
        if (!bc && !R.fail && tp === "star") next["star-one"] = 1;
        return next;
      });
    },
    [tp, failed, busCut, bc, nBreaks, cut, dual]
  );

  /* Inspector Data Updater */
  const updateInspector = useCallback(
    (curPlan: PlanData, fin: boolean, currentMsgNo: number) => {
      const R = curPlan.res;
      if (curPlan.empty) {
        setInspectorData({
          hopBadge: `MESSAGE ${currentMsgNo}`,
          fields: [
            {
              label: "STATUS",
              val: "Waiting for two working devices",
              wide: true,
              kind: "warn",
            },
          ],
        });
        return;
      }

      const seen = (curPlan.seen || []).filter((v) => v !== curPlan.s);
      let sb = "";
      if (tp === "bus") {
        sb = busCut() ? "Garbled for everyone" : `Everyone on the cable (${seen.length})`;
      } else if (bc) {
        sb = `Every device it reaches (${seen.length})`;
      } else if (!seen.length) {
        sb = "Nobody";
      } else {
        const rel = seen.filter((v) => v !== curPlan.t);
        sb = rel.length ? `${rel.join(", ")} passed it on; ${curPlan.t} accepted it` : `Only ${curPlan.t}`;
      }

      const resLabel = fin
        ? R.half
          ? "Delivered, reply lost"
          : R.part
            ? `Reached ${(curPlan.seen || []).length} of ${G.devs.length - 1}`
            : R.fail
              ? "Not delivered"
              : R.reroute
                ? "Delivered, rerouted"
                : "Delivered"
        : "Travelling…";

      const resKind = fin ? (R.fail ? "bad" : "ok") : "";

      const topoLabel = TOPO.find((t) => t.id === tp)?.label || tp;

      setInspectorData({
        hopBadge: `MESSAGE ${currentMsgNo}`,
        fields: [
          { label: "TOPOLOGY", val: topoLabel },
          { label: "LINKS", val: G.lt.toLowerCase() },
          { label: "MESSAGE", val: bc ? `${curPlan.s} → everyone` : `${curPlan.s} → ${curPlan.t}`, wide: true },
          { label: "PATH", val: curPlan.path || "Direct", wide: true },
          {
            label: "SEEN BY",
            val: fin ? sb : "…",
            wide: true,
            kind: fin && tp === "bus" && !bc ? "warn" : "",
          },
          { label: "RESULT", val: resLabel, wide: true, kind: resKind },
        ],
      });
    },
    [tp, busCut, bc, G]
  );

  /* Send Message */
  const handleSend = useCallback(
    (pair?: [string, string]) => {
      const curPlan = plan(pair);
      curRef.current = curPlan;
      t0Ref.current = clock.now();
      lastTRef.current = 0;
      endedRef.current = false;
      setIsPaused(false);
      pausedRef.current = false;
      const nextMsgNo = msgNo + 1;
      setMsgNo(nextMsgNo);

      if (curPlan.empty) {
        setBanner({
          title: curPlan.res.title,
          text: curPlan.res.text,
          kind: "warn",
        });
      } else {
        setBanner({
          title: "Sending",
          text: bc ? `${curPlan.s} sends to everyone.` : `${curPlan.s} sends to ${curPlan.t}.`,
          kind: "ok",
        });
      }

      updateInspector(curPlan, false, nextMsgNo);
    },
    [plan, msgNo, bc, updateInspector]
  );

  /* Play / Pause Toggle */
  const handleTogglePlay = useCallback(() => {
    setIsPaused((prev) => {
      const next = !prev;
      pausedRef.current = next;
      return next;
    });
  }, []);

  /* Replay */
  const handleReplay = useCallback(() => {
    if (lastPairRef.current) {
      handleSend(lastPairRef.current);
    } else {
      handleSend();
    }
  }, [handleSend]);

  /* Reset & Apply Break */
  const applyBreakPreset = useCallback(
    (targetBrk: BreakType) => {
      setBrk(targetBrk);
      const newFailed: Record<string, number> = {};
      const newCut: Record<string, number> = {};
      if (targetBrk === "weak") {
        if (G.m.weak?.node) newFailed[G.m.weak.node] = 1;
        else if (G.m.weak?.link) newCut[G.m.weak.link] = 1;
      } else if (targetBrk === "one") {
        if (G.devs[1]) newFailed[G.devs[1]] = 1;
      }
      setFailed(newFailed);
      setCut(newCut);
      setTimeout(() => handleSend(), 50);
    },
    [G, handleSend]
  );

  /* Toggle Link/Node by click */
  const toggleLink = useCallback(
    (linkId: string) => {
      setCut((prev) => {
        const next = { ...prev };
        if (next[linkId]) delete next[linkId];
        else next[linkId] = 1;
        return next;
      });
      setBrk("custom");
      setTimeout(() => handleSend(), 50);
    },
    [handleSend]
  );

  const toggleNode = useCallback(
    (nodeId: string) => {
      setFailed((prev) => {
        const next = { ...prev };
        if (next[nodeId]) delete next[nodeId];
        else next[nodeId] = 1;
        return next;
      });
      setBrk("custom");
      setTimeout(() => handleSend(), 50);
    },
    [handleSend]
  );

  /* Task Shortcut Helper */
  const handleTaskClick = useCallback(
    (taskIdx: number) => {
      if (taskIdx === 0) {
        // Stop the star: switch to star, break centre
        setTp("star");
        setBrk("weak");
        setFailed({ SW: 1 });
        setCut({});
        setTimeout(() => handleSend(), 50);
      } else if (taskIdx === 1) {
        // Cut the bus: switch to bus, cut main cable
        setTp("bus");
        setBrk("weak");
        setFailed({});
        setCut({ [`P${Math.floor(n / 2) - 1}-P${Math.floor(n / 2)}`]: 1 });
        setTimeout(() => handleSend(), 50);
      } else if (taskIdx === 2) {
        // Survive a break: mesh or dual ring with 1 break
        setTp("mesh");
        setFull(true);
        setBrk("weak");
        setFailed({});
        setCut({ "A-B": 1 });
        setTimeout(() => handleSend(), 50);
      } else if (taskIdx === 3) {
        // Who sees it: Unicast on bus or star
        setBc(false);
        setBrk("none");
        setFailed({});
        setCut({});
        setTimeout(() => handleSend(), 50);
      }
    },
    [handleSend, n]
  );

  /* Animation Frame Loop */
  useEffect(() => {
    let animId: number;

    const loop = (ts: number) => {
      if (pausedRef.current) {
        if (lastTRef.current) {
          t0Ref.current += ts - lastTRef.current;
        }
        lastTRef.current = ts;
        animId = clock.frame(loop);
        return;
      }

      lastTRef.current = ts;

      if (curRef.current) {
        const now = clock.now() - t0Ref.current;
        const cur = curRef.current;

        // Active links
        const nextActiveLinks: Record<string, boolean> = {};
        cur.mv.forEach((m) => {
          if (now >= m.t0 && !m.die && m.linkId) {
            nextActiveLinks[m.linkId] = true;
          }
        });
        setActiveLinks(nextActiveLinks);

        // Node states
        const nextSt: Record<string, string> = {};
        const nextHot: Record<string, boolean> = {};
        cur.ev.forEach((e) => {
          if (now >= e.t) {
            nextSt[e.id] = e.st;
            if (now < e.t + 450) nextHot[e.id] = true;
          }
        });

        const nextNodeState: Record<string, { st: string; tag: string; hot: boolean }> = {};
        G.N.forEach((x) => {
          if (x.t === "tap" || x.t === "term") return;
          const st = nextSt[x.id] || "";
          let tg = "";
          if (!failed[x.id]) {
            if (st === "ok") tg = bc ? "GOT IT" : "ACCEPTED";
            else if (st === "seen") tg = "SAW IT";
            else if (st === "gbl") tg = "GARBLED";
            else if (st === "bad") tg = "NO MESSAGE";
          }
          nextNodeState[x.id] = { st, tag: tg, hot: !!nextHot[x.id] };
        });
        setNodeState(nextNodeState);

        // Packets
        const nextPackets: Array<{ x: number; y: number; lab: string; cls: string; dead?: boolean; key: string }> = [];
        cur.mv.forEach((m, idx) => {
          const show = now >= m.t0 && now < m.t1;
          const dead = m.die && now >= m.t1 && now < m.t1 + 1300;
          if (!show && !dead) return;
          const f = show ? (now - m.t0) / (m.t1 - m.t0) : 1;
          const x = m.x1 + (m.x2 - m.x1) * f;
          const y = m.y1 + (m.y2 - m.y1) * f;
          nextPackets.push({
            x,
            y,
            lab: dead ? "✕" : m.lab,
            cls: m.cls,
            dead,
            key: `pk-${idx}-${m.t0}`,
          });
        });
        setPacketList(nextPackets);

        // Completion check
        if (!endedRef.current && now >= cur.tEnd) {
          endedRef.current = true;
          if (!cur.empty) {
            setBanner({
              title: cur.res.title,
              text: cur.res.text,
              kind: cur.res.kind || "ok",
            });
            updateInspector(cur, true, msgNo);
            recordCredit(cur);
          }
        }

        // Auto restart next run
        if (now >= cur.tEnd + HOLD) {
          handleSend();
        }
      }
      animId = clock.frame(loop);
    };

    animId = clock.frame(loop);
    animFrameRef.current = animId;

    return () => cancelAnimationFrame(animId);
  }, [G, failed, bc, updateInspector, recordCredit, handleSend, msgNo]);

  /* Parent Window Integration */
  const emit = useCallback(
    (type: string) => {
      const m = {
        source: "cyberthulir-viz",
        topic: "3.2",
        type,
        xp: totalXp,
      };
      try {
        if (typeof window !== "undefined" && window.parent !== window) {
          const o =
            (location.ancestorOrigins && location.ancestorOrigins[0]) ||
            (document.referrer ? new URL(document.referrer).origin : "*");
          window.parent.postMessage(m, o);
        }
      } catch (e) { }
      if (typeof document !== "undefined") {
        document.dispatchEvent(new CustomEvent(`viz:${type}`, { detail: m }));
      }
    },
    [totalXp]
  );

  /* Initialize simulation on first load or when changing topology */
  useEffect(() => {
    kRef.current = 0;
    handleSend();
  }, [tp, n, dual, full]);

  return (
    <div className="vz32">
      {/* 1. Established Top Header & Stage Tracker */}
      <StepTracker
        current="visualize"
        label={tracker.label}
        exitHref={tracker.exitHref}
        progressPct={40}
        xp={tracker.xp}
      />

      {/* 2. Main Two-Column Application Layout */}
      <main className="vz32-app">
        <section className="vz32-left">
          <div className="vz32-heading">
            <div className="vz32-eye">VISUALIZATION · TOPIC 3.2</div>
            <h1>Break the network</h1>
            <p className="vz32-sub">
              Pick a topology and watch messages travel. Then break something: use the Break chips, or click any link or
              device to break or fix it.
            </p>
          </div>

          <div className="vz32-sim">
            {/* Canvas Bar with Live Indicator & Central Play/Pause/Replay Tools */}
            <div className="vz32-canvas-bar">
              <span className="network-ready">
                <i />
                {isPaused ? "PAUSED" : "Ready"}
              </span>
              <div className="vz32-tools">
                <button className="network-viz-secondary"
                  type="button"
                 
                  onClick={handleReplay}
                  aria-label="Replay last run"
                  title="Replay last run"
                >Replay</button>
                <button className="network-viz-primary" type="button" onClick={() => handleSend()}>Send</button>
              </div>
              <div className="vz32-pill mono">
                {tp.toUpperCase()} · {G.devs.length} DEVICES · {G.lt}
              </div>
            </div>

            {/* Control Bar */}
            <div className="vz32-controlbar">
              <div className="vz32-controlgroup">
                <span className="lb">TOPOLOGY</span>
                <div className="vz32-chips">
                  {TOPO.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      className={`vz32-chip ${tp === t.id ? "on" : ""}`}
                      style={{ ["--c" as string]: t.color }}
                      onClick={() => setTp(t.id)}
                      aria-pressed={tp === t.id}
                    >
                      <i />
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              {["bus", "star", "ring", "mesh"].includes(tp) && (
                <div className="vz32-controlgroup">
                  <span className="lb">DEVICES</span>
                  <div className="vz32-chips">
                    {[4, 6, 8].map((val) => (
                      <button
                        key={val}
                        type="button"
                        className={`vz32-chip ${n === val ? "on" : ""}`}
                        style={{ ["--c" as string]: "#36b8f7" }}
                        onClick={() => setN(val)}
                        aria-pressed={n === val}
                      >
                        <i />
                        {val}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {tp === "ring" && (
                <div className="vz32-controlgroup">
                  <span className="lb">RING</span>
                  <div className="vz32-chips">
                    <button
                      type="button"
                      className={`vz32-chip ${!dual ? "on" : ""}`}
                      style={{ ["--c" as string]: "#aa8aff" }}
                      onClick={() => setDual(false)}
                      aria-pressed={!dual}
                    >
                      <i />
                      Single
                    </button>
                    <button
                      type="button"
                      className={`vz32-chip ${dual ? "on" : ""}`}
                      style={{ ["--c" as string]: "#13c99a" }}
                      onClick={() => setDual(true)}
                      aria-pressed={dual}
                    >
                      <i />
                      Dual
                    </button>
                  </div>
                </div>
              )}

              {tp === "mesh" && (
                <div className="vz32-controlgroup">
                  <span className="lb">MESH</span>
                  <div className="vz32-chips">
                    <button
                      type="button"
                      className={`vz32-chip ${full ? "on" : ""}`}
                      style={{ ["--c" as string]: "#13c99a" }}
                      onClick={() => setFull(true)}
                      aria-pressed={full}
                    >
                      <i />
                      Full
                    </button>
                    <button
                      type="button"
                      className={`vz32-chip ${!full ? "on" : ""}`}
                      style={{ ["--c" as string]: "#f3b72e" }}
                      onClick={() => setFull(false)}
                      aria-pressed={!full}
                    >
                      <i />
                      Partial
                    </button>
                  </div>
                </div>
              )}

              <div className="vz32-controlgroup">
                <span className="lb">BREAK</span>
                <div className="vz32-chips">
                  <button
                    type="button"
                    className={`vz32-chip ${brk === "none" ? "on" : ""}`}
                    style={{ ["--c" as string]: "#13c99a" }}
                    onClick={() => applyBreakPreset("none")}
                    aria-pressed={brk === "none"}
                  >
                    <i />
                    Nothing
                  </button>
                  <button
                    type="button"
                    className={`vz32-chip ${brk === "weak" ? "on" : ""}`}
                    style={{ ["--c" as string]: "#ed626b" }}
                    onClick={() => applyBreakPreset("weak")}
                    aria-pressed={brk === "weak"}
                  >
                    <i />
                    The weak point
                  </button>
                  <button
                    type="button"
                    className={`vz32-chip ${brk === "one" ? "on" : ""}`}
                    style={{ ["--c" as string]: "#f3b72e" }}
                    onClick={() => applyBreakPreset("one")}
                    aria-pressed={brk === "one"}
                  >
                    <i />
                    One device
                  </button>
                </div>
              </div>

              <div className="vz32-controlgroup">
                <span className="lb">MESSAGE</span>
                <div className="vz32-chips">
                  <button
                    type="button"
                    className={`vz32-chip ${!bc ? "on" : ""}`}
                    style={{ ["--c" as string]: "#36b8f7" }}
                    onClick={() => {
                      setBc(false);
                      setTimeout(() => handleSend(), 50);
                    }}
                    aria-pressed={!bc}
                  >
                    <i />
                    To one device
                  </button>
                  <button
                    type="button"
                    className={`vz32-chip ${bc ? "on" : ""}`}
                    style={{ ["--c" as string]: "#f3b72e" }}
                    onClick={() => {
                      setBc(true);
                      setTimeout(() => handleSend(), 50);
                    }}
                    aria-pressed={bc}
                  >
                    <i />
                    Broadcast
                  </button>
                </div>
              </div>
              <SpeedControl clock={clock} />
            </div>

            {/* Network Diagram Container */}
            <div className={`vz32-netwrap ${["ring", "star", "mesh"].includes(tp) ? "vz32-fit" : ""}`}>
              <svg
                id="vz32-map"
                viewBox={["ring", "star", "mesh"].includes(tp) && isMobile ? "0 0 480 400" : "0 0 960 440"}
                role="group"
                aria-label="Network diagram"
              >
                {/* Links */}
                <g id="vz32-lks">
                  {G.K.map((l) => {
                    const A = G.by[l.a];
                    const B = G.by[l.b];
                    const isCut = !!cut[l.id];
                    const isOn = !!activeLinks[l.id];

                    let r2Line = null;
                    if (tp === "ring" && dual) {
                      const dx = B.x - A.x;
                      const dy = B.y - A.y;
                      const L = Math.hypot(dx, dy);
                      let ox = (-dy / L) * 7;
                      let oy = (dx / L) * 7;
                      const ringCenterX = isMobile ? 240 : 480;
                      const ringCenterY = isMobile ? 200 : 220;
                      const cx = ringCenterX - (A.x + B.x) / 2;
                      const cy = ringCenterY - (A.y + B.y) / 2;
                      if (ox * cx + oy * cy < 0) {
                        ox = -ox;
                        oy = -oy;
                      }
                      r2Line = (
                        <line
                          key={`${l.id}-r2`}
                          className={`vz32-lk r2 ${isCut ? "cut" : ""}`}
                          x1={A.x + ox}
                          y1={A.y + oy}
                          x2={B.x + ox}
                          y2={B.y + oy}
                        />
                      );
                    }

                    return (
                      <React.Fragment key={l.id}>
                        {r2Line}
                        <line
                          className={`vz32-lk ${l.k === "bb" ? "bb" : ""} ${isOn ? "on" : ""} ${isCut ? "cut" : ""}`}
                          x1={A.x}
                          y1={A.y}
                          x2={B.x}
                          y2={B.y}
                        />
                        <line
                          className="vz32-hit"
                          x1={A.x}
                          y1={A.y}
                          x2={B.x}
                          y2={B.y}
                          tabIndex={0}
                          role="button"
                          aria-label={`${l.k === "bb" ? "Main cable" : "Link"} ${A.t === "tap" ? "" : A.lb} to ${B.t === "tap" ? "" : B.lb
                            }. Press to break or fix.`}
                          onClick={() => toggleLink(l.id)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              toggleLink(l.id);
                            }
                          }}
                        />
                        <line className="vz32-hfx" x1={A.x} y1={A.y} x2={B.x} y2={B.y} />
                      </React.Fragment>
                    );
                  })}
                </g>

                {/* Broken Link Cuts Indicators */}
                <g id="vz32-cuts">
                  {G.K.map((l) => {
                    if (!cut[l.id]) return null;
                    const A = G.by[l.a];
                    const B = G.by[l.b];
                    const cx = (A.x + B.x) / 2;
                    const cy = (A.y + B.y) / 2;
                    return (
                      <g key={`cut-${l.id}`} className="vz32-cutx" transform={`translate(${cx} ${cy})`}>
                        <circle r={9} />
                        <path d="M-3.5-3.5l7 7M3.5-3.5l-7 7" />
                      </g>
                    );
                  })}
                </g>

                {/* Nodes */}
                <g id="vz32-nds">
                  {G.N.map((x) => {
                    if (x.t === "tap") return null;
                    if (x.t === "term") {
                      return (
                        <React.Fragment key={x.id}>
                          <rect className="vz32-term" x={x.x - 6} y={x.y - 16} width={12} height={32} rx={3} />
                          <text className="vz32-termt" x={x.x} y={x.y + 32}>
                            END
                          </text>
                        </React.Fragment>
                      );
                    }

                    const isDead = !!failed[x.id];
                    const st = nodeState[x.id]?.st || "";
                    const tg = nodeState[x.id]?.tag || "";
                    const isHot = !!nodeState[x.id]?.hot;
                    const r = x.t === "sw" ? 24 : 22;

                    return (
                      <g
                        key={x.id}
                        className={`vz32-nd ${x.t} ${isDead ? "dead" : st ? ` ${st}` : ""} ${isHot ? "hot" : ""}`}
                        transform={`translate(${x.x} ${x.y})`}
                        tabIndex={0}
                        role="button"
                        aria-label={`${x.lb}. Press to break or fix.`}
                        onClick={() => toggleNode(x.id)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            toggleNode(x.id);
                          }
                        }}
                      >
                        <circle className="ring" r={r} />
                        <circle className="body" r={r} />
                        {x.t === "dev" ? (
                          <>
                            <rect className="vz32-ic" x="-10" y="-9" width="20" height="13" rx="2" />
                            <path className="vz32-ic" d="M-14 8h28" />
                          </>
                        ) : (
                          <>
                            <rect className="vz32-ic" x="-13" y="-7" width="26" height="14" rx="3" />
                            <path className="vz32-ic" d="M-7 0h.1M-2.3 0h.1M2.3 0h.1M7 0h.1" />
                          </>
                        )}
                        <g className="xb" transform="translate(17 -17)">
                          <circle r={8} />
                          <path d="M-3-3l6 6M3-3l-6 6" />
                        </g>
                        <text className="vz32-nname" y={x.t === "sw" ? 42 : 40}>
                          {x.lb}
                        </text>
                        {tg && (
                          <text className={`vz32-tag ${st}`} y="-30">
                            {tg}
                          </text>
                        )}
                      </g>
                    );
                  })}
                </g>

                {/* Animated Packets */}
                <g id="vz32-pks">
                  {packetList.map((pk) => {
                    const w = 12 + pk.lab.length * 7;
                    return (
                      <g
                        key={pk.key}
                        className={`vz32-pk ${pk.cls} ${pk.dead ? "dead" : ""}`}
                        transform={`translate(${pk.x.toFixed(1)} ${pk.y.toFixed(1)})`}
                      >
                        <rect x={-w / 2} y={-10} width={w} height={20} rx={7} />
                        <text>{pk.lab}</text>
                      </g>
                    );
                  })}
                </g>
              </svg>
            </div>

            {/* Legend */}
            <div className="vz32-legend">
              <span style={{ ["--f" as string]: "#1764ed", ["--b" as string]: "#0f4fc4" }}>
                <i />
                Sender
              </span>
              <span style={{ ["--f" as string]: "#e5fbf4", ["--b" as string]: "#26c999" }}>
                <i />
                Accepted it
              </span>
              <span style={{ ["--f" as string]: "#fff7e5", ["--b" as string]: "#eab54b" }}>
                <i />
                Saw it, not for them
              </span>
              <span style={{ ["--f" as string]: "#fff0f0", ["--b" as string]: "#ed626b" }}>
                <i />
                Could not get it
              </span>
              <span style={{ ["--f" as string]: "#eef1f6", ["--b" as string]: "#b8c2d4" }}>
                <i />
                Broken
              </span>
            </div>

            {/* Tasks and Banner in a single row */}
            <div className="vz32-stepsrow">
              {/* <div className="vz32-ban" role="status" aria-live="polite">
                <i
                  style={{
                    background:
                      banner.kind === "bad"
                        ? "linear-gradient(135deg,#e5484f,#f58a8f)"
                        : banner.kind === "warn"
                          ? "linear-gradient(135deg,#e0a21f,#f5c96d)"
                          : "linear-gradient(135deg,#1764ed,#34baf3)",
                  }}
                >
                  {banner.kind === "bad" || banner.kind === "warn" ? "!" : "✓"}
                </i>
                <div>
                  <b>{banner.title}</b>
                  <span>{banner.text}</span>
                </div>
              </div> */}

              {/* Task 1 */}
              <div
                className={`vz32-st ${tasksDone[0] ? "d" : ""}`}
                onClick={() => handleTaskClick(0)}
                title="Click to test Task 1"
              >
                <span className="vz32-step-ic">
                  <Icon name={tasksDone[0] ? "ic-check" : "ic-radar"} size={13} />
                </span>
                <div>
                  <b>1. Stop the star</b>
                  <span>Break the central switch.</span>
                </div>
              </div>

              {/* Task 2 */}
              <div
                className={`vz32-st ${tasksDone[1] ? "d" : ""}`}
                onClick={() => handleTaskClick(1)}
                title="Click to test Task 2"
              >
                <span className="vz32-step-ic">
                  <Icon name={tasksDone[1] ? "ic-check" : "ic-radar"} size={13} />
                </span>
                <div>
                  <b>2. Cut the bus</b>
                  <span>Break the shared main cable.</span>
                </div>
              </div>

              {/* Task 3 */}
              <div
                className={`vz32-st ${tasksDone[2] ? "d" : ""}`}
                onClick={() => handleTaskClick(2)}
                title="Click to test Task 3"
              >
                <span className="vz32-step-ic">
                  <Icon name={tasksDone[2] ? "ic-check" : "ic-radar"} size={13} />
                </span>
                <div>
                  <b>3. Survive a break</b>
                  <span>Deliver after a link breaks.</span>
                </div>
              </div>

              {/* Task 4 */}
              <div
                className={`vz32-st ${tasksDone[3] ? "d" : ""}`}
                onClick={() => handleTaskClick(3)}
                title="Click to test Task 4"
              >
                <span className="vz32-step-ic">
                  <Icon name={tasksDone[3] ? "ic-check" : "ic-radar"} size={13} />
                </span>
                <div>
                  <b>4. Who sees it?</b>
                  <span>Send to one on bus & star.</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Right Column: Sidecards */}
        <aside className="vz32-right">
          <section className="vz32-sidecard">
            <div className="vz32-sidehead">
              <b>MESSAGE INSPECTOR</b>
              <span className="vz32-hop">{inspectorData.hopBadge}</span>
            </div>
            <div className="vz32-hdr">
              {inspectorData.fields.map((f, i) => (
                <div key={i} className={`vz32-hc ${f.wide ? "w2" : ""} ${f.kind ? f.kind : ""}`}>
                  <span>{f.label}</span>
                  <b>{f.val}</b>
                </div>
              ))}
            </div>
          </section>

          <section className="vz32-sidecard">
            <div className="vz32-sidehead">
              <b>STILL CONNECTED</b>
            </div>
            <div className="vz32-big">
              {pairStats.ok} of {pairStats.tot}
              <small>device pairs can talk</small>
            </div>
            <div className={`vz32-gauge ${pairStats.ok < pairStats.tot ? "lo" : ""}`}>
              <i className="vz32-gauge-bar" style={{ width: `${pairStats.pct}%` }} />
            </div>
            <div className="vz32-note">
              Main weak point:{" "}
              <b>{tp === "ring" && dual ? "Two breaks (a dual ring survives one)" : WEAK[tp]}</b>
            </div>
          </section>

          <section className="vz32-sidecard vz32-tipc">
            <div className="vz32-sidehead">
              <b>TIP</b>
            </div>
            <p>{TIP[tp]}</p>
          </section>
          <SimulationLog event={banner.title + " — " + banner.text} />
        </aside>
      </main>

      {/* 3. Footer Navigation Bar */}
      <footer className="vz32-foot">
        <Link href={stageHref({ id: topicId }, "concept")} className="btn vz32-back">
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
          disabled={!allDone}
        >
          Continue to Game
          <Icon name="ic-arrow" size={15} style={{ stroke: "#fff" }} />
        </StageContinue>
      </footer>
    </div>
  );
}

export default VisualizeScreen32;

