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
import "./visualize33.css";
import "../../visualize-actions.css";

/* --- Constants & Types --- */
type SourceType = "phone" | "laptop";
type LineType = "dsl" | "cable" | "fibre" | "mobile";
type ModeType = "sep" | "gw";
type OffType = "none" | "modem" | "router" | "ap";

interface LineDef {
  dev: string;
  cap: string;
  carry: string;
  sig: string;
  pk: string;
}

const LINE: Record<LineType, LineDef> = {
  dsl: {
    dev: "DSL modem",
    cap: "Telephone copper",
    carry: "Electrical signal on copper",
    sig: "electrical signal",
    pk: "≋ COPPER",
  },
  cable: {
    dev: "Cable modem",
    cap: "Coaxial TV cable",
    carry: "Radio-frequency signal on coax",
    sig: "RF signal",
    pk: "≋ RF",
  },
  fibre: {
    dev: "ONT",
    cap: "Optical fibre",
    carry: "Pulses of light in fibre",
    sig: "light pulses",
    pk: "• • LIGHT",
  },
  mobile: {
    dev: "4G/5G modem",
    cap: "4G/5G radio",
    carry: "4G/5G radio to a tower",
    sig: "4G/5G radio",
    pk: "≋ 4G/5G",
  },
};

const IP = {
  phone: "192.168.1.23",
  laptop: "192.168.1.40",
  pub: "198.51.100.7",
  web: "203.0.113.80",
};

interface NodeDef {
  x: number;
  y: number;
  n: string;
  ic: string;
  k: "p" | "s" | "v" | "o";
  a: string[];
  edge?: boolean;
}

const ND: Record<string, NodeDef> = {
  phone: { x: 110, y: 190, n: "Phone", ic: "phone", k: "p", a: [IP.phone] },
  laptop: { x: 110, y: 450, n: "Laptop", ic: "laptop", k: "p", a: [IP.laptop] },
  ap: { x: 270, y: 190, n: "Access point", ic: "ap", k: "s", a: ["Wi-Fi: HomeNet"], edge: true },
  router: { x: 400, y: 320, n: "Router", ic: "router", k: "s", a: ["LAN 192.168.1.1", `WAN ${IP.pub}`], edge: true },
  modem: { x: 530, y: 320, n: "Modem", ic: "modem", k: "s", a: [], edge: true },
  isp: { x: 780, y: 320, n: "ISP", ic: "tower", k: "v", a: [] },
  web: { x: 1058, y: 320, n: "Website", ic: "server", k: "o", a: [IP.web] },
};

const RINGS = [
  { x: 24, y: 40, w: 580, h: 530, o: "s", t: "Your network · LAN" },
  { x: 200, y: 118, w: 384, h: 302, o: "g", t: "All-in-one gateway · one box", gw: true },
  { x: 664, y: 150, w: 236, h: 300, o: "v", t: "ISP network" },
  { x: 936, y: 150, w: 240, h: 300, o: "o", t: "Internet · website host" },
];

const LINKS: [string, string, string][] = [
  ["phone", "ap", "wifi"],
  ["laptop", "router", "eth"],
  ["ap", "router", "eth"],
  ["router", "modem", "eth"],
  ["modem", "isp", "line"],
  ["isp", "web", "net"],
];

const READS: Record<string, string> = {
  ap: "Wi-Fi frames and MAC addresses",
  router: "IP addresses",
  modem: "Signals on the line",
  isp: "IP addresses",
  web: "IP addresses",
  phone: "Its own IP address",
  laptop: "Its own IP address",
};

const K = 1.2;

interface Segment {
  a: string;
  b: string;
  m: string;
  s: string;
  d: string;
  chg: string;
  back: boolean;
  lab: string;
  dur: number;
}

interface BubblePlan {
  a: string;
  txt: string;
  kind: "ok" | "info" | "warn" | "bad";
  t0: number;
  t1: number;
  below: number;
  w: number;
}

interface ScenarioResult {
  path: string[];
  segs: Segment[];
  bubs: [string, string, "ok" | "info" | "warn" | "bad", number | string, number?][];
  block: boolean;
  failAt: string | null;
  start: number;
  turn: number;
  end: [string, string, ("bad" | "warn" | "ok")?];
  tip: string;
}

function getNodeName(id: string, line: LineType): string {
  if (id === "modem") return LINE[line].dev;
  return ND[id] ? ND[id].n : id;
}

function getPrivIP(src: SourceType): string {
  return IP[src];
}

function getOffs(mode: ModeType, off: OffType): Record<string, number> {
  const o: Record<string, number> = {};
  if (off === "none") return o;
  if (mode === "gw") {
    o.ap = o.router = o.modem = 1;
  } else {
    o[off] = 1;
  }
  return o;
}

function getMedium(a: string, b: string): string {
  for (let i = 0; i < LINKS.length; i++) {
    const l = LINKS[i];
    if ((l[0] === a && l[1] === b) || (l[0] === b && l[1] === a)) {
      return l[2];
    }
  }
  return "eth";
}

function buildScenario(src: SourceType, line: LineType, mode: ModeType, off: OffType): ScenarioResult {
  const me = getPrivIP(src);
  const L = LINE[line];
  const dv = src === "phone" ? "phone" : "laptop";
  const out = src === "phone"
    ? ["phone", "ap", "router", "modem", "isp", "web"]
    : ["laptop", "router", "modem", "isp", "web"];
  const full = out.concat(out.slice(0, -1).reverse());
  const turn = out.length - 1;

  const of = getOffs(mode, off);
  let stop = -1;
  for (let i = 1; i < full.length; i++) {
    if (of[full[i]]) {
      stop = i;
      break;
    }
  }
  const path = stop < 0 ? full : full.slice(0, stop + 1);
  const block = stop >= 0;
  const failAt = block ? path[path.length - 1] : null;

  const segs: Segment[] = [];
  let passedR = false;
  let passedRB = false;
  for (let i = 0; i < path.length - 1; i++) {
    const a = path[i];
    const b = path[i + 1];
    const back = i >= turn;
    const m = getMedium(a, b);
    let s = "";
    let d = "";
    let chg = "";

    if (!back) {
      if (a === "router") {
        passedR = true;
        chg = "s";
      }
      s = passedR ? IP.pub : me;
      d = IP.web;
    } else {
      if (a === "router") {
        passedRB = true;
        chg = "d";
      }
      s = IP.web;
      d = passedRB ? me : IP.pub;
    }

    let lab = back ? "REPLY" : "REQUEST";
    if (m === "line") lab = L.pk;

    segs.push({
      a,
      b,
      m,
      s,
      d,
      chg,
      back,
      lab,
      dur: (back ? 750 : 1150) * (m === "line" ? 1.3 : 1),
    });
  }

  function say(id: string, back: boolean): [string, "info" | "warn"] | null {
    if (id === "ap") return back ? ["Ethernet in, Wi-Fi radio out", "info"] : ["Wi-Fi radio in, Ethernet out", "info"];
    if (id === "router") return back ? [`NAT: back to ${me}`, "warn"] : [`NAT: ${me} → ${IP.pub}`, "warn"];
    if (id === "modem") return back ? [`${L.sig.charAt(0).toUpperCase() + L.sig.slice(1)} → bits`, "info"] : [`Bits → ${L.sig}`, "info"];
    if (id === "isp") return back ? [`Forwarded to ${IP.pub}`, "info"] : ["Forwarded towards the website", "info"];
    if (id === "web") return [`Reply goes to ${IP.pub}`, "info"];
    return null;
  }

  const bubs: [string, string, "ok" | "info" | "warn" | "bad", number | string, number?][] = [];
  path.forEach((id, k) => {
    if (k === 0) return;
    if (block && k === path.length - 1) return;
    if (k === path.length - 1) {
      bubs.push([id, "Page loaded", "ok", "main"]);
      return;
    }
    const q = say(id, k > turn);
    if (q) bubs.push([id, q[0], q[1], k, 1500]);
  });

  let end: [string, string, ("bad" | "warn" | "ok")?];
  if (block) {
    const f = failAt!;
    if (mode === "gw") {
      bubs.push([f, "Gateway off: all four jobs stop", "bad", "main"]);
      end = [
        "One box, one failure",
        `The modem, router, switch and access point share one box. Switching it off stopped every job at once, so even the ${dv} has nowhere to go.`,
        "bad",
      ];
    } else if (f === "ap") {
      bubs.push([f, "Access point off: no Wi-Fi to join", "bad", "main"]);
      end = [
        "No Wi-Fi to join",
        "With the access point off, the phone cannot reach the LAN at all. A device on a cable would still work.",
        "bad",
      ];
    } else if (f === "router") {
      bubs.push([f, "Router off: no path to other networks", "bad", "main"]);
      end = [
        "No path out of the LAN",
        "The router is off, so nothing forwards traffic to other networks. New devices also stop getting addresses, because the router ran DHCP.",
        "bad",
      ];
    } else {
      bubs.push([f, `${L.dev} off: no link to the ISP`, "bad", "main"]);
      end = [
        "No link to the ISP",
        `The router sent the request out of its WAN side, but nothing converted it for the ${L.cap.toLowerCase()}. Devices inside the LAN can still reach each other.`,
        "bad",
      ];
    }
  } else if (src === "laptop" && off === "ap") {
    end = [
      "Wired still works",
      "The access point was off, but the laptop never needed it. Only Wi-Fi devices lose access when an access point fails.",
      "ok",
    ];
  } else {
    end = [
      "Request delivered and answered",
      `${src === "phone" ? "The access point joined the phone to the LAN, the " : "The "}router swapped the private address for its public one, and the ${L.dev} converted the bits into ${L.sig}. The reply came back the same way.`,
      "ok",
    ];
  }

  let tip = "";
  if (mode === "gw" && off !== "none") {
    tip = "In an all-in-one gateway the jobs are still separate, but they share one power supply and one case. Larger networks keep them in separate boxes so one failure does not take out the rest.";
  } else if (off === "modem") {
    tip = "A modem only converts. When it is off, nothing inside the LAN breaks, but nothing can cross the edge either.";
  } else if (off === "router") {
    tip = "The router is the default gateway: devices send it anything meant for another network. Without it, the request has nowhere to go.";
  } else if (off === "ap") {
    tip = src === "phone"
      ? "Now try sending from the laptop with the access point still off."
      : "The access point is only the wireless doorway. Wired devices plug into the LAN directly, so they never pass through it.";
  } else if (mode === "gw") {
    tip = "The route is the same as with separate devices. Each job still happens, but inside one box. Now switch one part off.";
  } else {
    tip = `Watch the source address in the inspector. It changes once, at the router, and changes back on the way home. The website only ever sees ${IP.pub}.`;
  }

  return {
    path,
    segs,
    bubs,
    block,
    failAt,
    start: 500,
    turn,
    end,
    tip,
  };
}

function whereAt(times: number[], now: number) {
  const n = times.length;
  if (now < times[0]) return { st: "wait" as const, i: 0, f: 0 };
  for (let i = 0; i < n - 1; i++) {
    if (now < times[i + 1]) {
      return { st: "go" as const, i, f: (now - times[i]) / (times[i + 1] - times[i]) };
    }
  }
  return { st: "end" as const, i: n - 2, f: 1 };
}

function easeCurve(f: number): number {
  return f < 0.5 ? 2 * f * f : 1 - Math.pow(-2 * f + 2, 2) / 2;
}

export function VisualizeScreen33({ topicId, continueHref, tracker }: TopicScreenProps) {
  const clock = usePlaybackClock();
  /* State */
  const [src, setSrc] = useState<SourceType>("phone");
  const [line, setLine] = useState<LineType>("cable");
  const [mode, setMode] = useState<ModeType>("sep");
  const [off, setOff] = useState<OffType>("none");

  const [isDemo, setIsDemo] = useState<boolean>(true);
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [runs, setRuns] = useState<Record<string, number>>({});
  const [tasksDone, setTasksDone] = useState<[boolean, boolean, boolean, boolean]>([false, false, false, false]);

  const [activeHopIndex, setActiveHopIndex] = useState<number>(0);
  const [totalHops, setTotalHops] = useState<number>(1);
  const [isReplyHop, setIsReplyHop] = useState<boolean>(false);

  const [inspectorFields, setInspectorFields] = useState<
    { label: string; val: string; wide?: boolean; kind?: string }[]
  >([]);

  const [activeAddress, setActiveAddress] = useState<{ val: string; isSource: boolean; isPub: boolean }>({
    val: IP.phone,
    isSource: true,
    isPub: false,
  });

  const [natRow, setNatRow] = useState<{ inside: string; outside: string; hit: boolean } | null>(null);
  const [currentTip, setCurrentTip] = useState<string>("");

  /* Map rendering refs */
  const svgRef = useRef<SVGSVGElement | null>(null);
  const tokenRef = useRef<number>(0);
  const t0Ref = useRef<number>(0);
  const lastTRef = useRef<number>(0);
  const pausedRef = useRef<boolean>(false);
  const endedRef = useRef<boolean>(false);
  const animFrameRef = useRef<number>(0);

  /* Helper to post message to parent */
  const emitMessage = useCallback((type: string, xpGain?: number) => {
    const xp = xpGain !== undefined ? xpGain : tasksDone.every(Boolean) ? 40 : 0;
    const m = { source: "cyberthulir-viz", topic: "3.3", type, xp };
    try {
      if (typeof window !== "undefined" && window.parent !== window) {
        const o =
          (location.ancestorOrigins && location.ancestorOrigins[0]) ||
          (document.referrer ? new URL(document.referrer).origin : "*");
        window.parent.postMessage(m, o);
      }
    } catch {
      // ignore cross-origin error
    }
    if (typeof document !== "undefined") {
      document.dispatchEvent(new CustomEvent("viz:" + type, { detail: m }));
    }
  }, [tasksDone]);

  /* Task credit calculations */
  const checkCredit = useCallback(
    (curPlan: ScenarioResult, currentRuns: Record<string, number>) => {
      const ok = !curPlan.block;
      const nextRuns = { ...currentRuns };

      if (ok && off === "none") {
        nextRuns["src:" + src] = 1;
        nextRuns["line:" + line] = 1;
      }
      if (curPlan.block && mode === "sep" && (off === "modem" || off === "router")) {
        nextRuns["fail:" + off] = 1;
      }
      if (src === "laptop" && off === "ap") {
        if (mode === "sep" && ok) nextRuns["ap:sep"] = 1;
        if (mode === "gw" && curPlan.block) nextRuns["ap:gw"] = 1;
      }

      const linesCount = Object.keys(nextRuns).filter((k) => k.startsWith("line:")).length;
      const t1 = Boolean(nextRuns["src:phone"] && nextRuns["src:laptop"]);
      const t2 = linesCount >= 2;
      const t3 = Boolean(nextRuns["fail:modem"] && nextRuns["fail:router"]);
      const t4 = Boolean(nextRuns["ap:sep"] && nextRuns["ap:gw"]);

      setRuns(nextRuns);
      const nextTasksDone: [boolean, boolean, boolean, boolean] = [t1, t2, t3, t4];
      setTasksDone(nextTasksDone);

      if (t1 && t2 && t3 && t4 && !tasksDone.every(Boolean)) {
        emitMessage("complete", 40);
      }
    },
    [off, src, line, mode, tasksDone, emitMessage]
  );

  /* Helper to determine exact icon stroke color */
  const getIconStroke = useCallback(
    (id: string) => {
      const isOff = Boolean(getOffs(mode, off)[id]);
      if (isOff) return "#e34b59";
      const k = ND[id]?.k;
      if (k === "p") return "#d64f8f";
      if (k === "s") return "#16a9ed";
      if (k === "o") return "#19c796";
      if (k === "v") return "#9671f4";
      return "#16a9ed";
    },
    [mode, off]
  );

  /* Start a simulation run */
  const startSimulation = useCallback(
    (auto: boolean) => {
      tokenRef.current += 1;
      const tok = tokenRef.current;
      setIsDemo(auto);
      setIsPaused(false);
      pausedRef.current = false;
      endedRef.current = false;

      const plan = buildScenario(src, line, mode, off);
      setCurrentTip(plan.tip);

      const times: number[] = [plan.start];
      let tAccum = plan.start;
      plan.segs.forEach((s) => {
        tAccum += s.dur;
        times.push(tAccum);
      });
      const endOfPath = times[times.length - 1];
      const runEnd = endOfPath + (plan.block ? 900 : 0);

      const bubblePlans: BubblePlan[] = plan.bubs.map((b) => {
        const t0 = b[3] === "main" ? endOfPath : times[b[3] as number];
        const dur = b[4] ? b[4] : 1e12;
        const below = b[0] === "router" ? 92 : b[0] === "modem" ? 72 : 0;
        const txt = b[1];
        const w = Math.max(120, txt.length * 6.9 + 28);
        return {
          a: b[0],
          txt,
          kind: b[2],
          t0,
          t1: t0 + dur,
          below,
          w,
        };
      });

      let maxEnd = runEnd;
      bubblePlans.forEach((b) => {
        if (b.t1 >= 1e11) {
          maxEnd = Math.max(maxEnd, b.t0 + 600);
        }
      });

      setTotalHops(plan.segs.length);
      setActiveHopIndex(0);

      t0Ref.current = clock.now();
      lastTRef.current = clock.now();

      const loop = (ts: number) => {
        if (tok !== tokenRef.current) return;

        if (pausedRef.current) {
          if (lastTRef.current) {
            t0Ref.current += ts - lastTRef.current;
          }
          lastTRef.current = ts;
          animFrameRef.current = clock.frame(loop);
          return;
        }
        lastTRef.current = ts;

        const now = ts - t0Ref.current;
        const cur = whereAt(times, now);
        const si = cur.i;
        const s = plan.segs[si] || plan.segs[plan.segs.length - 1];
        const blocked = plan.block && cur.st === "end";

        // SVG Dynamic updates if mounted
        const svg = svgRef.current;
        if (svg) {
          // Node hot pulse
          const hot: Record<string, boolean> = {};
          times.forEach((t, i) => {
            if (i > 0 && now >= t && now < t + 420) {
              hot[plan.path[i]] = true;
            }
          });

          const ofMap = getOffs(mode, off);
          const usedNodes: Record<string, boolean> = {};
          plan.path.forEach((p) => {
            usedNodes[p] = true;
          });

          Object.keys(ND).forEach((id) => {
            const el = svg.querySelector(`#nd-${id}`);
            if (el) {
              const node = ND[id];
              let cls = `nd ${ofMap[id] ? "x" : node.k}`;
              if (!usedNodes[id] && !ofMap[id] && !node.edge) {
                cls += " idle";
              }
              if (hot[id]) cls += " hot";
              el.setAttribute("class", cls);
            }
          });

          // Links
          LINKS.forEach((l, idx) => {
            const el = svg.querySelector(`#lk-${idx}`);
            if (el) {
              let c = `lk${l[2] === "wifi" ? " w" : ""}${l[2] === "line" ? ` ${line}` : ""}`;
              const matchSeg = (l[0] === s.a && l[1] === s.b) || (l[0] === s.b && l[1] === s.a);
              let isUsed = false;
              for (let i = 0; i < plan.path.length - 1; i++) {
                const a = plan.path[i];
                const b = plan.path[i + 1];
                if ((a === l[0] && b === l[1]) || (a === l[1] && b === l[0])) {
                  isUsed = true;
                }
              }

              if (cur.st === "go" && matchSeg) {
                c += " on";
              } else if (blocked && matchSeg) {
                c += " dead";
              } else if (!isUsed) {
                c += " idle";
              }
              el.setAttribute("class", c);
            }
          });

          // Packet
          const pkEl = svg.querySelector("#vz33-packet") as SVGGElement | null;
          if (pkEl) {
            let x: number, y: number, cl = "pk", lab = s.lab;
            if (cur.st === "wait") {
              const P = ND[plan.path[0]];
              x = P.x;
              y = P.y;
            } else if (cur.st === "go") {
              const A = ND[s.a];
              const B = ND[s.b];
              const f = easeCurve(cur.f);
              x = A.x + (B.x - A.x) * f;
              y = A.y + (B.y - A.y) * f;
            } else {
              const Z = ND[plan.path[plan.path.length - 1]];
              x = Z.x;
              y = Z.y;
              if (blocked) {
                cl += " dead";
                lab = "REQUEST";
              } else {
                lab = "REPLY";
              }
            }

            if (cur.st === "end" && !blocked && now > endOfPath + 1600) {
              pkEl.style.display = "none";
            } else {
              pkEl.style.display = "";
              pkEl.setAttribute(
                "transform",
                `translate(${x.toFixed(1)} ${(y - 34 * K).toFixed(1)}) scale(${K})`
              );
              pkEl.setAttribute("class", cl);

              const pr = pkEl.querySelector("rect");
              const pt = pkEl.querySelector("text.pk-label");
              const pb = pkEl.querySelector("g.bdg");
              if (pt && pt.textContent !== lab) {
                pt.textContent = lab;
                const w = 16 + lab.length * 7.4;
                if (pr) {
                  pr.setAttribute("x", (-w / 2).toString());
                  pr.setAttribute("width", w.toString());
                }
                if (pb) {
                  pb.setAttribute("transform", `translate(${w / 2} -11)`);
                }
              }
            }
          }

          // Speech Bubbles
          const usedB: [number, number, number][] = [];
          bubblePlans.forEach((b, bIdx) => {
            const bEl = svg.querySelector(`#bub-${bIdx}`) as SVGGElement | null;
            if (bEl) {
              if (now < b.t0 || now > b.t1) {
                bEl.style.display = "none";
                return;
              }
              const p = ND[b.a];
              const bw = b.w * K;
              let bx = Math.max(bw / 2 + 8, Math.min(1200 - bw / 2 - 8, p.x));
              let by = b.below ? p.y + b.below * K : p.y - 78 * K;

              usedB.forEach((u) => {
                if (Math.abs(u[0] - bx) < (u[2] + bw) / 2 && Math.abs(u[1] - by) < 34 * K) {
                  by = b.below ? u[1] + 36 * K : u[1] - 36 * K;
                }
              });
              by = Math.max(22, by);
              usedB.push([bx, by, bw]);

              bEl.setAttribute("transform", `translate(${bx.toFixed(1)} ${by.toFixed(1)}) scale(${K})`);
              bEl.style.display = "";
            }
          });
        }

        // Inspector updates
        setActiveHopIndex(si);
        setIsReplyHop(s.back);

        const carryMap: Record<string, string> = {
          wifi: "Wi-Fi radio",
          eth: "Ethernet frame on a cable",
          net: "Packets across the internet",
          line: LINE[line].carry,
        };
        const inLan =
          ND[s.a].k !== "v" && ND[s.a].k !== "o" && ND[s.b].k !== "v" && ND[s.b].k !== "o";
        const trafficInfo = blocked
          ? [`Stopped: ${mode === "gw" ? "the gateway" : getNodeName(plan.path[plan.path.length - 1], line)} is off`, "bad"]
          : s.m === "line"
            ? ["Crossing the edge", "warn"]
            : inLan
              ? ["Inside your LAN", "ok"]
              : ["Outside your network", ""];

        setInspectorFields([
          { label: "HOP", val: `${getNodeName(s.a, line)} → ${getNodeName(s.b, line)}`, wide: true },
          { label: "CARRIED AS", val: carryMap[s.m] || s.m, wide: true },
          {
            label: "SOURCE",
            val: s.s,
            kind: s.chg === "s" && cur.st !== "wait" ? "chg" : "",
          },
          {
            label: "DESTINATION",
            val: s.d,
            kind: s.chg === "d" && cur.st !== "wait" ? "chg" : "",
          },
          { label: "RECEIVER WORKS WITH", val: READS[s.b] || "Bits & frames", wide: true },
          { label: "TRAFFIC", val: trafficInfo[0], kind: trafficInfo[1], wide: true },
        ]);

        const curVal = s.back ? s.d : s.s;
        const isPub = curVal === IP.pub;
        setActiveAddress({
          val: curVal,
          isSource: !s.back,
          isPub,
        });

        const rIdx = plan.path.indexOf("router");
        const natOn =
          rIdx > -1 &&
          rIdx < plan.path.length - 1 &&
          (cur.st === "end" || (cur.st === "go" && cur.i >= rIdx));
        const isNatHit = cur.st === "go" && s.back && s.a === "router";

        if (natOn) {
          setNatRow({
            inside: getPrivIP(src),
            outside: IP.pub,
            hit: isNatHit,
          });
        } else {
          setNatRow(null);
        }

        // Check completion
        if (!endedRef.current && now >= maxEnd) {
          endedRef.current = true;
          if (!auto) {
            checkCredit(plan, runs);
          }
        }

        if (now < maxEnd + 2600) {
          animFrameRef.current = clock.frame(loop);
        } else if (auto) {
          setTimeout(() => {
            if (tokenRef.current === tok) {
              startSimulation(true);
            }
          }, 400);
        }
      };

      animFrameRef.current = clock.frame(loop);
    },
    [src, line, mode, off, checkCredit, runs]
  );

  /* Send button click */
  const handleSend = useCallback(
    (auto = false) => {
      startSimulation(auto);
    },
    [startSimulation]
  );

  /* Play / Pause Toggle */
  const handleTogglePlay = useCallback(() => {
    setIsPaused((prev) => {
      const next = !prev;
      pausedRef.current = next;
      return next;
    });
  }, []);

  /* Trigger simulation when controls change */
  useEffect(() => {
    startSimulation(true);
    return () => {
      cancelAnimationFrame(animFrameRef.current);
    };
  }, [src, line, mode, off, startSimulation]);

  /* Task card auto-configurator helper */
  const handleTaskClick = useCallback(
    (taskIdx: number) => {
      if (taskIdx === 0) {
        // Task 1: Two ways in (Phone vs Laptop)
        if (!runs["src:phone"]) {
          setSrc("phone");
          setOff("none");
        } else {
          setSrc("laptop");
          setOff("none");
        }
      } else if (taskIdx === 1) {
        // Task 2: Same job, new signal
        setOff("none");
        if (!runs["line:dsl"]) setLine("dsl");
        else if (!runs["line:fibre"]) setLine("fibre");
        else setLine("cable");
      } else if (taskIdx === 2) {
        // Task 3: Find what breaks
        setMode("sep");
        if (!runs["fail:modem"]) setOff("modem");
        else setOff("router");
      } else if (taskIdx === 3) {
        // Task 4: One box, one failure
        setSrc("laptop");
        setOff("ap");
        if (!runs["ap:sep"]) setMode("sep");
        else setMode("gw");
      }
      setTimeout(() => {
        handleSend(false);
      }, 50);
    },
    [runs, handleSend]
  );

  /* Current active scenario for route strip and static elements */
  const activePlan = useMemo(() => {
    return buildScenario(src, line, mode, off);
  }, [src, line, mode, off]);

  const allDone = tasksDone.every(Boolean);

  const pillText = useMemo(() => {
    const srcName = getNodeName(src, line).toUpperCase();
    const lineName = line === "cable" ? "CABLE" : line === "dsl" ? "DSL" : line === "fibre" ? "FIBRE" : "MOBILE";
    const offText =
      off === "none"
        ? ""
        : mode === "gw"
          ? "GATEWAY OFF"
          : `${off === "ap" ? "AP" : off.toUpperCase()} OFF`;

    if (offText) {
      return `${srcName} → WEBSITE · ${lineName} · ${offText}`;
    }
    return `${srcName} → WEBSITE · ${lineName}`;
  }, [src, line, mode, off]);

  return (
    <div className="vz33">
      {/* 1. Header with Course Navigation & Step Tracker */}
      <StepTracker
        current="visualize"
        label={tracker.label}
        exitHref={tracker.exitHref}
        progressPct={40}
        xp={tracker.xp}
      />

      {/* 2. Main Two-Column Application Layout */}
      <main className="vz33-app">
        {/* Left Column: Heading & Interactive Simulation Card */}
        <section className="vz33-left">
          <div className="vz33-heading">
            <div className="vz33-eye">VISUALIZATION · TOPIC 3.3</div>
            <h1>Follow a request through the edge</h1>
            <p className="vz33-sub">
              Send a request from inside your network to a website. Watch the access point, router and modem each do one job,
              then switch one off and see what breaks.
            </p>
          </div>

          <div className="vz33-sim">
            {/* Canvas Bar with Live Indicator & Toolbar matching previous visualizations */}
            <div className="vz33-canvas-bar">
              <span className="network-ready">
                <i />
                {isPaused ? "PAUSED" : isDemo ? "Ready" : "Ready"}
              </span>

              <div className="vz33-tools">
                <button className="network-viz-secondary"
                  type="button"
                 
                  onClick={() => handleSend(false)}
                  aria-label="Replay last run"
                  title="Replay last run"
                >Replay</button>
                <button className="network-viz-primary"
                  type="button"
                 
                  onClick={() => handleSend(false)}
                >Send</button>
              </div>

              <div className="vz33-pill mono">{pillText}</div>
            </div>

            {/* Simulation Controls */}
            <div className="vz33-controlbar">
              {/* FROM */}
              <div className="vz33-controlgroup">
                <span className="vz33-lb">FROM</span>
                <div className="vz33-chips">
                  <button
                    type="button"
                    className={`vz33-chip ${src === "phone" ? "on" : ""}`}
                    style={{ "--c": "#ec6fa9" } as React.CSSProperties}
                    onClick={() => setSrc("phone")}
                  >
                    <i />
                    Phone on Wi-Fi
                  </button>
                  <button
                    type="button"
                    className={`vz33-chip ${src === "laptop" ? "on" : ""}`}
                    style={{ "--c": "#d64f8f" } as React.CSSProperties}
                    onClick={() => setSrc("laptop")}
                  >
                    <i />
                    Laptop on a cable
                  </button>
                </div>
              </div>

              {/* ISP LINE */}
              <div className="vz33-controlgroup">
                <span className="vz33-lb">ISP LINE</span>
                <div className="vz33-chips">
                  <button
                    type="button"
                    className={`vz33-chip ${line === "dsl" ? "on" : ""}`}
                    style={{ "--c": "#e08a2c" } as React.CSSProperties}
                    onClick={() => setLine("dsl")}
                  >
                    <i />
                    DSL
                  </button>
                  <button
                    type="button"
                    className={`vz33-chip ${line === "cable" ? "on" : ""}`}
                    style={{ "--c": "#94a3b8" } as React.CSSProperties}
                    onClick={() => setLine("cable")}
                  >
                    <i />
                    Cable
                  </button>
                  <button
                    type="button"
                    className={`vz33-chip ${line === "fibre" ? "on" : ""}`}
                    style={{ "--c": "#28b8f4" } as React.CSSProperties}
                    onClick={() => setLine("fibre")}
                  >
                    <i />
                    Fibre
                  </button>
                  <button
                    type="button"
                    className={`vz33-chip ${line === "mobile" ? "on" : ""}`}
                    style={{ "--c": "#aa8aff" } as React.CSSProperties}
                    onClick={() => setLine("mobile")}
                  >
                    <i />
                    Mobile
                  </button>
                </div>
              </div>

              {/* EDGE */}
              <div className="vz33-controlgroup">
                <span className="vz33-lb">EDGE</span>
                <div className="vz33-chips">
                  <button
                    type="button"
                    className={`vz33-chip ${mode === "sep" ? "on" : ""}`}
                    style={{ "--c": "#36b8f7" } as React.CSSProperties}
                    onClick={() => setMode("sep")}
                  >
                    <i />
                    Separate devices
                  </button>
                  <button
                    type="button"
                    className={`vz33-chip ${mode === "gw" ? "on" : ""}`}
                    style={{ "--c": "#f0b84a" } as React.CSSProperties}
                    onClick={() => setMode("gw")}
                  >
                    <i />
                    All-in-one gateway
                  </button>
                </div>
              </div>

              {/* SWITCH OFF */}
              <div className="vz33-controlgroup">
                <span className="vz33-lb">SWITCH OFF</span>
                <div className="vz33-chips">
                  <button
                    type="button"
                    className={`vz33-chip ${off === "none" ? "on" : ""}`}
                    style={{ "--c": "#13c99a" } as React.CSSProperties}
                    onClick={() => setOff("none")}
                  >
                    <i />
                    Nothing
                  </button>
                  <button
                    type="button"
                    className={`vz33-chip offc ${off === "modem" ? "on" : ""}`}
                    style={{ "--c": "#f87171" } as React.CSSProperties}
                    onClick={() => setOff("modem")}
                  >
                    <i />
                    Modem
                  </button>
                  <button
                    type="button"
                    className={`vz33-chip offc ${off === "router" ? "on" : ""}`}
                    style={{ "--c": "#f87171" } as React.CSSProperties}
                    onClick={() => setOff("router")}
                  >
                    <i />
                    Router
                  </button>
                  <button
                    type="button"
                    className={`vz33-chip offc ${off === "ap" ? "on" : ""}`}
                    style={{ "--c": "#f87171" } as React.CSSProperties}
                    onClick={() => setOff("ap")}
                  >
                    <i />
                    Access point
                  </button>
                </div>
              </div>
              <SpeedControl clock={clock} />
            </div>

            {/* Network SVG Map Scroll Container */}
            <div className="vz33-netwrap">
              <svg
                id="vz33-map"
                ref={svgRef}
                viewBox="0 0 1200 600"
                role="img"
                aria-label="Map of your network, the ISP and a website"
              >
                {/* Rings */}
                <g id="rings">
                  {RINGS.map((r, i) => {
                    if (r.gw && mode !== "gw") return null;
                    return (
                      <g key={i} className={`rg ${r.o}`}>
                        <rect x={r.x} y={r.y} width={r.w} height={r.h} rx={26} />
                        <text x={r.x + 16} y={r.y + 26}>
                          {r.t}
                        </text>
                      </g>
                    );
                  })}
                </g>

                {/* Deco */}
                <g id="deco">
                  <line className="edge vz33-edge" x1={632} y1={30} x2={632} y2={580} />
                  <text className="edgel vz33-edgel" x={640} y={56}>
                    THE EDGE
                  </text>
                  <text className="lcap vz33-lcap" x={655} y={290}>
                    {LINE[line].cap}
                  </text>
                  <text className="lcap vz33-lcap" x={190} y={172}>
                    Wi-Fi
                  </text>
                </g>

                {/* Links */}
                <g id="links">
                  {LINKS.map((l, i) => {
                    const aNode = ND[l[0]];
                    const bNode = ND[l[1]];
                    return (
                      <line
                        key={i}
                        id={`lk-${i}`}
                        className={`lk ${l[2] === "wifi" ? "w" : ""} ${l[2] === "line" ? line : ""}`}
                        x1={aNode.x}
                        y1={aNode.y}
                        x2={bNode.x}
                        y2={bNode.y}
                      />
                    );
                  })}
                </g>

                {/* Nodes with Direct Presentation Attributes (Guaranteed Visibility) */}
                <g id="nodes">
                  {Object.keys(ND).map((id) => {
                    const n = ND[id];
                    const stColor = getIconStroke(id);

                    return (
                      <g
                        key={id}
                        id={`nd-${id}`}
                        className={`nd ${n.k}`}
                        transform={`translate(${n.x} ${n.y}) scale(${K})`}
                      >
                        <circle className="ring" r={22} />
                        <circle className="body" r={22} />

                        {/* Phone */}
                        {n.ic === "phone" && (
                          <g className="vz33-ic-g">
                            <path
                              className="vz33-ic"
                              d="M-3.5 -11 h7 a2.5 2.5 0 0 1 2.5 2.5 v17 a2.5 2.5 0 0 1 -2.5 2.5 h-7 a2.5 2.5 0 0 1 -2.5 -2.5 v-17 a2.5 2.5 0 0 1 2.5 -2.5 z M-2 7 h4"
                              fill="none"
                              stroke={stColor}
                              strokeWidth={2}
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              style={{ stroke: stColor, fill: "none", strokeWidth: 2 }}
                            />
                          </g>
                        )}

                        {/* Laptop */}
                        {n.ic === "laptop" && (
                          <g className="vz33-ic-g">
                            <path
                              className="vz33-ic"
                              d="M-8 -9 h16 a2 2 0 0 1 2 2 v9 a2 2 0 0 1 -2 2 h-16 a2 2 0 0 1 -2 -2 v-9 a2 2 0 0 1 2 -2 z M-14 8 h28"
                              fill="none"
                              stroke={stColor}
                              strokeWidth={2}
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              style={{ stroke: stColor, fill: "none", strokeWidth: 2 }}
                            />
                          </g>
                        )}

                        {/* Access Point */}
                        {n.ic === "ap" && (
                          <g className="vz33-ic-g">
                            <circle
                              className="vz33-ic"
                              cy={7}
                              r={2}
                              fill="none"
                              stroke={stColor}
                              strokeWidth={2}
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              style={{ stroke: stColor, fill: "none", strokeWidth: 2 }}
                            />
                            <path
                              className="vz33-ic"
                              d="M-5 2.5a7 7 0 0 1 10 0M-9.5 -2.5a13.5 13.5 0 0 1 19 0M-13.5 -7.5a19.5 19.5 0 0 1 27 0"
                              fill="none"
                              stroke={stColor}
                              strokeWidth={2}
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              style={{ stroke: stColor, fill: "none", strokeWidth: 2 }}
                            />
                          </g>
                        )}

                        {/* Router */}
                        {n.ic === "router" && (
                          <g className="vz33-ic-g" transform="scale(.72)">
                            <circle
                              className="vz33-ic"
                              r={5}
                              fill="none"
                              stroke={stColor}
                              strokeWidth={2}
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              style={{ stroke: stColor, fill: "none", strokeWidth: 2 }}
                            />
                            <path
                              className="vz33-ic"
                              d="M0 -8v-12M-4 -16l4 -4 4 4M0 8v12M-4 16l4 4 4 -4M-8 0h-12M-16 -4l-4 4 4 4M8 0h12M16 -4l4 4 -4 4"
                              fill="none"
                              stroke={stColor}
                              strokeWidth={2}
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              style={{ stroke: stColor, fill: "none", strokeWidth: 2 }}
                            />
                          </g>
                        )}

                        {/* Modem */}
                        {n.ic === "modem" && (
                          <g className="vz33-ic-g">
                            <path
                              className="vz33-ic"
                              d="M-9 -7 h18 a3 3 0 0 1 3 3 v8 a3 3 0 0 1 -3 3 h-18 a3 3 0 0 1 -3 -3 v-8 a3 3 0 0 1 3 -3 z M-7.5 0q1.9-4.5 3.75 0t3.75 0 3.75 0 3.75 0"
                              fill="none"
                              stroke={stColor}
                              strokeWidth={2}
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              style={{ stroke: stColor, fill: "none", strokeWidth: 2 }}
                            />
                          </g>
                        )}

                        {/* ISP Tower */}
                        {n.ic === "tower" && (
                          <g className="vz33-ic-g">
                            <circle
                              className="vz33-ic"
                              cy={-6}
                              r={2.5}
                              fill="none"
                              stroke={stColor}
                              strokeWidth={2}
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              style={{ stroke: stColor, fill: "none", strokeWidth: 2 }}
                            />
                            <path
                              className="vz33-ic"
                              d="M0 -3L-6 12M0 -3L6 12M-4 6h8M-8 -12a9 9 0 0 0 0 12M8 -12a9 9 0 0 1 0 12"
                              fill="none"
                              stroke={stColor}
                              strokeWidth={2}
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              style={{ stroke: stColor, fill: "none", strokeWidth: 2 }}
                            />
                          </g>
                        )}

                        {/* Server / Website */}
                        {n.ic === "server" && (
                          <g className="vz33-ic-g" transform="scale(.72)">
                            <path
                              className="vz33-ic"
                              d="M-13 -20 h26 a3 3 0 0 1 3 3 v6 a3 3 0 0 1 -3 3 h-26 a3 3 0 0 1 -3 -3 v-6 a3 3 0 0 1 3 -3 z M-9 -14 h.1"
                              fill="none"
                              stroke={stColor}
                              strokeWidth={2}
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              style={{ stroke: stColor, fill: "none", strokeWidth: 2 }}
                            />
                            <path
                              className="vz33-ic"
                              d="M-13 -4 h26 a3 3 0 0 1 3 3 v6 a3 3 0 0 1 -3 3 h-26 a3 3 0 0 1 -3 -3 v-6 a3 3 0 0 1 3 -3 z M-9 2 h.1"
                              fill="none"
                              stroke={stColor}
                              strokeWidth={2}
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              style={{ stroke: stColor, fill: "none", strokeWidth: 2 }}
                            />
                            <path
                              className="vz33-ic"
                              d="M-13 12 h26 a3 3 0 0 1 3 3 v6 a3 3 0 0 1 -3 3 h-26 a3 3 0 0 1 -3 -3 v-6 a3 3 0 0 1 3 -3 z M-9 18 h.1"
                              fill="none"
                              stroke={stColor}
                              strokeWidth={2}
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              style={{ stroke: stColor, fill: "none", strokeWidth: 2 }}
                            />
                          </g>
                        )}

                        <text className="nname" y={38}>
                          {getNodeName(id, line)}
                        </text>
                        {n.a.map((addrStr, addrIdx) => (
                          <text key={addrIdx} className="naddr" y={52 + addrIdx * 12}>
                            {addrStr}
                          </text>
                        ))}
                      </g>
                    );
                  })}
                </g>

                {/* Animated Packet */}
                <g id="pks">
                  <g id="vz33-packet" className="pk" style={{ display: "none" }}>
                    <rect x={-35} y={-12} width={70} height={24} rx={8} />
                    <text className="pk-label" y={0} textAnchor="middle" dominantBaseline="central" />
                    <g className="bdg" transform="translate(35 -11)">
                      <circle r={8} />
                      <text textAnchor="middle" dominantBaseline="central">
                        ✕
                      </text>
                    </g>
                  </g>
                </g>

                {/* Speech Bubbles */}
                <g id="bubs">
                  {activePlan.bubs.map((b, bIdx) => {
                    const txt = b[1];
                    const w = Math.max(120, txt.length * 6.9 + 28);
                    return (
                      <g key={bIdx} id={`bub-${bIdx}`} className={`bub ${b[2]}`} style={{ display: "none" }}>
                        <rect x={-w / 2} y={-14} width={w} height={28} rx={14} />
                        <text y={1} textAnchor="middle" dominantBaseline="central">
                          {txt}
                        </text>
                      </g>
                    );
                  })}
                </g>
              </svg>
            </div>

            {/* Legend */}
            <div className="vz33-legend" aria-label="What each colour means">
              <span style={{ "--f": "#fff0f6", "--b": "#ec6fa9" } as React.CSSProperties}>
                <i />
                Your devices
              </span>
              <span style={{ "--f": "#e8f5ff", "--b": "#36b8f7" } as React.CSSProperties}>
                <i />
                Edge devices
              </span>
              <span style={{ "--f": "#f0eaff", "--b": "#aa8aff" } as React.CSSProperties}>
                <i />
                Your ISP
              </span>
              <span style={{ "--f": "#e5fbf4", "--b": "#4cdbb0" } as React.CSSProperties}>
                <i />
                Website host
              </span>
              <span style={{ "--f": "#fff0f0", "--b": "#ed626b" } as React.CSSProperties}>
                <i />
                Switched off
              </span>
            </div>

            {/* Route Strip */}
            <div className="vz33-cap">ROUTE</div>
            <div className="vz33-conv">
              {activePlan.path.map((nodeId, idx) => {
                const isArrived = idx <= activeHopIndex;
                const isCur = idx === activeHopIndex + 1;
                const isBlocked = activePlan.block && idx === activePlan.path.length - 1;
                let c = "vz33-cv";
                if (isArrived) c += " ok";
                if (isCur) c += " cur";
                if (isBlocked) c = "vz33-cv bad";

                const isTurnaround = idx === activePlan.turn + 1;

                return (
                  <React.Fragment key={idx}>
                    {idx > 0 && (
                      <span className={`vz33-arw ${isTurnaround ? "rt" : ""}`}>
                        {isTurnaround ? "↩" : "→"}
                      </span>
                    )}
                    <span className={c}>{getNodeName(nodeId, line)}</span>
                  </React.Fragment>
                );
              })}
            </div>

            {/* Milestone Steps Row */}
            <div className="vz33-stepsrow">
              {/* Task 1 */}
              <div
                className={`vz33-st ${tasksDone[0] ? "d" : ""}`}
                onClick={() => handleTaskClick(0)}
                title="Click to test Task 1"
              >
                <span className="vz33-step-ic">
                  <Icon name={tasksDone[0] ? "ic-check" : "ic-radar"} size={13} />
                </span>
                <div>
                  <b>1. Two ways in</b>
                  <span>Send from phone & laptop.</span>
                </div>
              </div>

              {/* Task 2 */}
              <div
                className={`vz33-st ${tasksDone[1] ? "d" : ""}`}
                onClick={() => handleTaskClick(1)}
                title="Click to test Task 2"
              >
                <span className="vz33-step-ic">
                  <Icon name={tasksDone[1] ? "ic-check" : "ic-radar"} size={13} />
                </span>
                <div>
                  <b>2. Same job, new signal</b>
                  <span>Send over 2 ISP lines.</span>
                </div>
              </div>

              {/* Task 3 */}
              <div
                className={`vz33-st ${tasksDone[2] ? "d" : ""}`}
                onClick={() => handleTaskClick(2)}
                title="Click to test Task 3"
              >
                <span className="vz33-step-ic">
                  <Icon name={tasksDone[2] ? "ic-check" : "ic-radar"} size={13} />
                </span>
                <div>
                  <b>3. Find what breaks</b>
                  <span>Send with modem & router off.</span>
                </div>
              </div>

              {/* Task 4 */}
              <div
                className={`vz33-st ${tasksDone[3] ? "d" : ""}`}
                onClick={() => handleTaskClick(3)}
                title="Click to test Task 4"
              >
                <span className="vz33-step-ic">
                  <Icon name={tasksDone[3] ? "ic-check" : "ic-radar"} size={13} />
                </span>
                <div>
                  <b>4. One box, one failure</b>
                  <span>AP off: separate then gateway.</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Right Column: Sidecards */}
        <aside className="vz33-right">
          {/* Hop Inspector */}
          <section className="vz33-sidecard">
            <div className="vz33-sidehead">
              <b className="vz33-sidehead-b" style={{ fontFamily: "var(--font-jetbrains-mono), 'JetBrains Mono', monospace", fontWeight: 800 }}>
                HOP INSPECTOR
              </b>
              <span className="vz33-hop">
                {isReplyHop ? "REPLY · " : ""}HOP {Math.min(activeHopIndex + 1, totalHops)} OF {totalHops}
              </span>
            </div>
            <div className="vz33-hdr">
              {inspectorFields.map((f, i) => (
                <div key={i} className={`vz33-hc ${f.wide ? "w2" : ""} ${f.kind ? f.kind : ""}`}>
                  <span>{f.label}</span>
                  <b>{f.val}</b>
                </div>
              ))}
            </div>
          </section>

          {/* Addresses & NAT */}
          <section className="vz33-sidecard">
            <div className="vz33-sidehead">
              <b className="vz33-sidehead-b" style={{ fontFamily: "var(--font-jetbrains-mono), 'JetBrains Mono', monospace", fontWeight: 800 }}>
                ADDRESSES
              </b>
              <span className={`vz33-hop ${activeAddress.isPub ? "pub" : ""}`}>
                {activeAddress.isPub ? "PUBLIC" : "PRIVATE"}
              </span>
            </div>
            <div className="vz33-addrv">
              {activeAddress.val}
              <small>{activeAddress.isSource ? "source" : "destination"}</small>
            </div>
            <div className="vz33-natt">
              <div className="vz33-th">
                <span>INSIDE (PRIVATE)</span>
                <span>OUTSIDE (PUBLIC)</span>
              </div>
              {natRow ? (
                <div className={`vz33-tr ${natRow.hit ? "hit" : ""}`}>
                  <span>{natRow.inside}</span>
                  <span>{natRow.outside}</span>
                </div>
              ) : (
                <div className="vz33-em">Empty. Nothing has left the LAN yet.</div>
              )}
            </div>
            <div className="vz33-note">
              192.168.x.x is a private range that works only inside a LAN. The addresses here are examples.
            </div>
          </section>

          {/* Contextual Tip */}
          <section className="vz33-sidecard vz33-tipc">
            <div className="vz33-sidehead">
              <b className="vz33-sidehead-b" style={{ fontFamily: "var(--font-jetbrains-mono), 'JetBrains Mono', monospace", fontWeight: 800 }}>
                TIP
              </b>
            </div>
            <p>{currentTip || activePlan.tip}</p>
          </section>
          <SimulationLog event={"Hop " + (activeHopIndex + 1) + " of " + totalHops} />
        </aside>
      </main>

      {/* 3. Footer Navigation Bar */}
      <footer className="vz33-foot">
        <Link href={stageHref({ id: topicId }, "concept")} className="btn vz33-back">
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

export default VisualizeScreen33;
