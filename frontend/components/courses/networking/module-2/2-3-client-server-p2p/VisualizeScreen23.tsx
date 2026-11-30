"use client";

import { SpeedControl, usePlaybackClock } from "../../shared/playbackSpeed";
import React, { useState, useEffect, useRef, useCallback } from "react";
import Link from "next/link";
import { stageHref } from "@/lib/learn";
import type { TopicScreenProps } from "@/components/courses/networking/shared/topicScreen";
import { Icon } from "@/components/Icon";
import { StepTracker } from "@/components/courses/networking/shared/StepTracker";
import { StageContinue } from "@/components/courses/networking/shared/StageContinue";
import "./visualize23.css";
import "../../visualize-actions.css";

/* Device Metadata */
interface DeviceInfo {
  n: string;
  ip: string;
  x: number;
  y: number;
}

const DEV: Record<string, DeviceInfo> = {
  s: { n: "Server", ip: "192.168.1.10", x: 480, y: 75 },
  p1: { n: "Kevin’s PC", ip: "192.168.1.11", x: 130, y: 230 },
  p2: { n: "PC-2", ip: "192.168.1.12", x: 357, y: 230 },
  p3: { n: "PC-3", ip: "192.168.1.13", x: 603, y: 230 },
  p4: { n: "PC-4", ip: "192.168.1.14", x: 830, y: 230 },
};

const ID = ["s", "p1", "p2", "p3", "p4"] as const;
const PCS = ["p1", "p2", "p3", "p4"] as const;
type DevId = (typeof ID)[number];

const HOLD: Record<string, string> = {
  p1: "logo",
  p2: "fonts",
  p3: "brief",
  p4: "mockup",
};

const WANT: [string, string][] = [
  ["p1", "p3"],
  ["p2", "p1"],
  ["p3", "p4"],
  ["p4", "p2"],
];

const MODELS: Record<string, string> = {
  cs: "Client–server",
  p2p: "Peer-to-peer",
  hy: "Hybrid",
};

const TASK: Record<string, string> = {
  cs: "PROJECT FOLDER",
  p2p: "PROJECT FILES",
  hy: "PROJECT FILES",
};

const TIPS: Record<string, string> = {
  cs: "In Client–Server, every request funnels to a central machine. It is simple to manage, but if the server fails, all clients lose service immediately.",
  p2p: "In Peer-to-Peer, every node acts as both client and server. There is no central point of failure, but if a peer goes offline, its unique files become unreachable.",
  hy: "In a Hybrid network, the server maintains the directory list, while actual file payloads move directly between peers. Even if the directory goes down mid-transfer, peer downloads continue!",
};

const MILESTONES = [
  { id: 1, title: "1. Ask the server", desc: "Clients ask the server: all receive the folder" },
  { id: 2, title: "2. Lose the server", desc: "Server is down: all clients lose service" },
  { id: 3, title: "3. Lose a peer", desc: "A peer goes offline: its unique file is unavailable" },
  { id: 4, title: "4. Ask the directory", desc: "Server lists who has what, peers transfer files" },
  { id: 5, title: "5. Count the doors", desc: "Predict which architecture leaves the most doors open" },
];

/* Timing Constants (ms) */
const D_SMALL = 1400;
const D_FILE = 2400;
const THINK = 500;
const LOOK = 300;
const TO = 4500;
const GAP = 250;
const STAGGER = 250;
const R_TRIM = 50;

interface PathDef {
  a: string;
  b: string;
  peer: boolean;
  x0: number;
  y0: number;
  x2: number;
  y2: number;
  cx: number;
  cy: number;
  u0: number;
  u1: number;
}

interface SimMsg {
  f: string;
  t: string;
  label: string;
  desc: string;
  kind: "q" | "a" | "file";
  t0: number;
  d: number;
  pk: PathDef;
  rev: boolean;
  dir: number; // 0: request, 1: reply
  st: "ok" | "dead";
  no?: boolean;
  ss?: number;
}

interface DevStatusEvent {
  t: number;
  dev: string;
  x: string;
  k: "ok" | "bad" | "info";
}

interface MilestoneEvent {
  t: number;
  ti: string;
  x: string;
  dn: number[];
  k: "" | "bad" | "warn";
  ran?: string;
}

function bz(p: PathDef, t: number): [number, number] {
  const u = 1 - t;
  return [
    u * u * p.x0 + 2 * u * t * p.cx + t * t * p.x2,
    u * u * p.y0 + 2 * u * t * p.cy + t * t * p.y2,
  ];
}

function makePath(a: string, b: string, peer: boolean): PathDef {
  const A = DEV[a];
  const B = DEV[b];
  const bend = a === "p1" && b === "p3" ? -150 : a === "p4" && b === "p2" ? -200 : 0;
  const p: PathDef = {
    a,
    b,
    peer,
    x0: A.x,
    y0: A.y,
    x2: B.x,
    y2: B.y,
    cx: (A.x + B.x) / 2,
    cy: (A.y + B.y) / 2 + bend,
    u0: 0,
    u1: 1,
  };
  for (let i = 0; i <= 200; i++) {
    const q = bz(p, i / 200);
    if (Math.hypot(q[0] - p.x0, q[1] - p.y0) >= R_TRIM) {
      p.u0 = i / 200;
      break;
    }
  }
  for (let i = 200; i >= 0; i--) {
    const q = bz(p, i / 200);
    if (Math.hypot(q[0] - p.x2, q[1] - p.y2) >= R_TRIM) {
      p.u1 = i / 200;
      break;
    }
  }
  return p;
}

function listStrings(arr: string[]): string {
  if (arr.length < 2) return arr.join("");
  return arr.slice(0, -1).join(", ") + " and " + arr[arr.length - 1];
}

export function VisualizeScreen23({ topicId, continueHref, tracker }: TopicScreenProps) {
  const clock = usePlaybackClock();
  const [model, setModel] = useState<"cs" | "p2p" | "hy">("cs");
  const [on, setOn] = useState<Record<string, boolean>>({
    s: true,
    p1: true,
    p2: true,
    p3: true,
    p4: true,
  });

  const [selectedMsg, setSelectedMsg] = useState(0);
  const [paused, setPaused] = useState(false);
  const [simStatus, setSimStatus] = useState("Ready");
  const [statusKind, setStatusKind] = useState<"" | "warn" | "bad">("");
  const [doneMilestones, setDoneMilestones] = useState([false, false, false, false, false]);

  const [predictionActive, setPredictionActive] = useState(false);
  const [prediction, setPrediction] = useState<"cs" | "p2p" | "hy" | null>(null);

  const [inspectorInfo, setInspectorInfo] = useState({
    from: "Kevin’s PC",
    to: "Server",
    message: "GET folder",
    delivered: "Ready to send",
    deliveredKind: "",
  });

  const [logs, setLogs] = useState<{ id: string; at: string; text: string; color: string }[]>([
    { id: "init-0", at: "+0.00s", text: "Link ready: 4 studio PCs and 1 server online.", color: "#7ee0a8" },
    { id: "init-1", at: "+0.00s", text: "Ready. Select a model or tap nodes, then click Send Request.", color: "#38bdf8" },
  ]);

  const [stats, setStats] = useState({
    sent: 0,
    replies: 0,
    doors: 5,
  });

  // State refs for animation loop
  const tokRef = useRef(0);
  const t0Ref = useRef(0);
  const animFrameRef = useRef<number | null>(null);
  const pausedRef = useRef(false);
  const pauseTimeRef = useRef(0);

  const msgsRef = useRef<SimMsg[]>([]);
  const devStatusesRef = useRef<DevStatusEvent[]>([]);
  const milestonesRef = useRef<MilestoneEvent[]>([]);
  const msiRef = useRef(0);
  const tEndRef = useRef(0);
  const doneRef = useRef([false, false, false, false, false]);
  const ranRef = useRef<Record<string, number>>({ cs: 0, p2p: 0, hy: 0 });
  const cutSRef = useRef<number>(Infinity);
  const selectedMsgRef = useRef(0);
  const loggedRef = useRef<Set<string>>(new Set());

  const svgRef = useRef<SVGSVGElement | null>(null);
  const mglRef = useRef<SVGGElement | null>(null);
  const logScrollRef = useRef<HTMLDivElement | null>(null);

  // Active doors calculation
  const getDoors = useCallback((m: "cs" | "p2p" | "hy", currentOn: Record<string, boolean>) => {
    const activePcs = PCS.filter((p) => currentOn[p]).length;
    if (m === "cs") return currentOn.s ? 1 : 0;
    if (m === "p2p") return activePcs;
    return (currentOn.s ? 1 : 0) + activePcs;
  }, []);

  const appendLog = useCallback((text: string, color: string) => {
    const elapsed = t0Ref.current > 0 ? (clock.now() - t0Ref.current) / 1000 : 0;
    const at = `+${elapsed.toFixed(2)}s`;
    setLogs((prev) => [...prev.slice(-35), { id: `log-${Date.now()}-${Math.random()}`, at, text, color }]);
  }, []);

  // Update Inspector Card
  const updateInspector = useCallback((now: number, msgIdx?: number) => {
    const idx = msgIdx ?? selectedMsgRef.current;
    const msgs = msgsRef.current;
    const m = msgs[idx];

    if (!m) {
      setInspectorInfo({
        from: "–",
        to: "–",
        message: "No active message",
        delivered: "–",
        deliveredKind: "",
      });
      return;
    }

    const x = (now - m.t0) / m.d;
    let rd = "Not sent yet";
    let cl = "";

    if (now < m.t0) {
      rd = "Not sent yet";
    } else if (m.st === "dead" && x >= 0.85) {
      rd = "No (Host down)";
      cl = "bad";
    } else if (x < 1) {
      rd = "On its way";
    } else {
      rd = m.no ? "No (File missing)" : "Yes (Delivered)";
      cl = m.no ? "bad" : "ok";
    }

    setInspectorInfo({
      from: DEV[m.f]?.n || m.f,
      to: DEV[m.t]?.n || m.t,
      message: m.desc,
      delivered: rd,
      deliveredKind: cl,
    });
  }, []);

  // Construct network topologies
  const getTopology = useCallback(() => {
    const pt: Record<string, PathDef> = {};
    if (model !== "p2p") {
      PCS.forEach((p) => {
        pt[`s-${p}`] = makePath("s", p, false);
      });
    }
    if (model !== "cs") {
      WANT.forEach((w) => {
        pt[`${w[0]}-${w[1]}`] = makePath(w[0], w[1], true);
      });
    }
    return pt;
  }, [model]);

  // Plan simulation timeline
  const planSim = useCallback((cutOverride?: number) => {
    const cutS = cutOverride === undefined ? (on.s ? Infinity : 0) : cutOverride;
    cutSRef.current = cutS;

    const cutOf = (id: string) => (id === "s" ? cutS : on[id] ? Infinity : 0);
    const pt = getTopology();

    const msgs: SimMsg[] = [];
    const sts: DevStatusEvent[] = [];
    const ms: MilestoneEvent[] = [];
    const busy: Record<string, number> = {};

    let end = 0;
    let ok = 0;
    let doneT = 0;

    const ask = (o: {
      f: string;
      t: string;
      key: string;
      t0: number;
      label: string;
      desc: string;
      k1: "q" | "a" | "file";
      rlabel: string;
      rdesc: string;
      k2: "q" | "a" | "file";
      think?: number;
      no?: boolean;
    }) => {
      const pk = pt[o.key];
      if (!pk) return { end: 0, ok: false };
      const rev = pk.a !== o.f;
      const dq = o.k1 === "file" ? D_FILE : D_SMALL;
      const dr = o.k2 === "file" ? D_FILE : D_SMALL;
      const th = o.think || THINK;
      const ss = Math.max(o.t0 + dq, busy[o.t] || 0);
      const ra = ss + th;
      const targetUp = ra <= cutOf(o.t);

      const m1: SimMsg = {
        f: o.f,
        t: o.t,
        label: o.label,
        desc: o.desc || o.label,
        kind: o.k1,
        t0: o.t0,
        d: dq,
        pk,
        rev,
        dir: 0,
        st: targetUp ? "ok" : "dead",
      };
      msgs.push(m1);
      sts.push({ t: o.t0, dev: o.f, x: "waiting…", k: "info" });

      if (!targetUp) {
        sts.push({ t: o.t0 + TO, dev: o.f, x: "no answer", k: "bad" });
        return { end: o.t0 + TO, ok: false };
      }

      busy[o.t] = ra;
      m1.ss = ss;
      sts.push({ t: ss, dev: o.t, x: "answering", k: "info" });
      sts.push({ t: ra, dev: o.t, x: "answered", k: "ok" });

      msgs.push({
        f: o.t,
        t: o.f,
        label: o.rlabel,
        desc: o.rdesc || o.rlabel,
        kind: o.k2,
        t0: ra,
        d: dr,
        pk,
        rev: !rev,
        dir: 1,
        st: "ok",
        no: !!o.no,
      });
      sts.push({ t: ra + dr, dev: o.f, x: o.no ? "not available" : "got it", k: o.no ? "bad" : "ok" });
      return { end: ra + dr, ok: true };
    };

    if (model === "cs") {
      const as = PCS.filter((p) => on[p]);
      as.forEach((p, i) => {
        const r = ask({
          f: p,
          t: "s",
          key: `s-${p}`,
          t0: i * STAGGER,
          label: "GET folder",
          desc: "GET project folder",
          k1: "q",
          rlabel: "▤ folder",
          rdesc: "Project folder (file)",
          k2: "file",
        });
        if (r.ok) ok++;
        end = Math.max(end, r.end);
      });

      if (as.length) {
        ms.push({ t: D_SMALL, ti: "Many clients, one server", x: "Everyone asks the same server.", dn: [], k: "" });
        if (on.s) {
          ms.push({
            t: end,
            ti: "The server answered everyone",
            x: `${ok} client${ok > 1 ? "s" : ""} got the folder, one at a time.`,
            dn: [0],
            k: "",
            ran: "cs",
          });
        } else {
          ms.push({
            t: end,
            ti: "No answer: the server is down",
            x: "Every client lost the service.",
            dn: [1],
            k: "bad",
            ran: "cs",
          });
        }
      }
    } else if (model === "p2p") {
      let i = 0;
      WANT.forEach((w) => {
        if (!on[w[0]]) return;
        const it = HOLD[w[1]];
        const r = ask({
          f: w[0],
          t: w[1],
          key: `${w[0]}-${w[1]}`,
          t0: i++ * STAGGER,
          label: `GET ${it}`,
          desc: `GET ${it}`,
          k1: "q",
          rlabel: `▤ ${it}`,
          rdesc: `The ${it} (file)`,
          k2: "file",
        });
        end = Math.max(end, r.end);
      });

      if (msgs.length) {
        ms.push({ t: D_SMALL, ti: "Every peer asks and answers", x: "No server. PCs fetch from each other.", dn: [], k: "" });
        const off = PCS.filter((p) => !on[p]);
        if (off.length) {
          const items = off.map((p) => HOLD[p]);
          ms.push({
            t: end,
            ti: `The ${listStrings(items)}${items.length > 1 ? " are" : " is"} gone`,
            x: `${listStrings(off.map((p) => DEV[p].n))}${off.length > 1 ? " are" : " is"} off, and no one else has a copy.`,
            dn: [2],
            k: "warn",
            ran: "p2p",
          });
        } else {
          ms.push({
            t: end,
            ti: "Every peer answered",
            x: "Switch a PC off to see what goes missing.",
            dn: [],
            k: "",
            ran: "p2p",
          });
        }
      }
    } else {
      // Hybrid
      let i = 0;
      const files: { end: number; ok: boolean }[] = [];

      WANT.forEach((w) => {
        if (!on[w[0]]) return;
        const it = HOLD[w[1]];
        const hon = on[w[1]];
        const r = ask({
          f: w[0],
          t: "s",
          key: `s-${w[0]}`,
          t0: i++ * STAGGER,
          label: `who has ${it}?`,
          desc: `Who has the ${it}?`,
          k1: "q",
          rlabel: hon ? DEV[w[1]].n : "not online",
          rdesc: hon ? `${DEV[w[1]].n} has the ${it}` : `Nobody online has the ${it}`,
          k2: "a",
          no: !hon,
          think: LOOK,
        });
        end = Math.max(end, r.end);
        if (!r.ok || !hon) return;

        const t0 = r.end + GAP;
        const f = ask({
          f: w[0],
          t: w[1],
          key: `${w[0]}-${w[1]}`,
          t0,
          label: `GET ${it}`,
          desc: `GET ${it}`,
          k1: "q",
          rlabel: `▤ ${it}`,
          rdesc: `The ${it} (file)`,
          k2: "file",
        });
        end = Math.max(end, f.end);
        files.push(f);
      });

      const mid = cutS > 0 && cutS < Infinity;
      const off = PCS.filter((p) => !on[p]);
      if (mid) sts.push({ t: cutS, dev: "s", x: "switched off", k: "bad" });

      if (msgs.length) {
        if (cutS === 0) {
          ms.push({
            t: end,
            ti: "Nobody can find anything",
            x: "Without the server, no PC knows where to look.",
            dn: [],
            k: "bad",
            ran: "hy",
          });
        } else if (mid) {
          const after = files.filter((f) => f.ok && f.end > cutS).length;
          if (after) {
            ms.push({
              t: Math.max(end, cutS + 600),
              ti: "The files kept moving",
              x: `${after} file${after > 1 ? "s" : ""} arrived anyway. Files never pass through the server.`,
              dn: [],
              k: "",
              ran: "hy",
            });
          } else {
            ms.push({
              t: Math.max(end, cutS + 600),
              ti: "Too early",
              x: "Switch it off once files are moving.",
              dn: [],
              k: "warn",
              ran: "hy",
            });
          }
        } else if (off.length) {
          const items = off.map((p) => HOLD[p]);
          ms.push({
            t: end,
            ti: "The server knew straight away",
            x: `The ${listStrings(items)}${items.length > 1 ? " are" : " is"} not online.`,
            dn: [],
            k: "warn",
            ran: "hy",
          });
        } else {
          ms.push({
            t: end,
            ti: "Lookups by server, files by peers",
            x: "The server carried no files.",
            dn: [3],
            k: "",
            ran: "hy",
          });
        }
      }
    }

    if (!msgs.length) {
      ms.push({ t: 600, ti: "Nobody can ask", x: "Switch a device on.", dn: [], k: "warn" });
    }

    ms.forEach((m) => {
      doneT = Math.max(doneT, m.t);
    });

    // Check prediction for milestone 5
    if (prediction && !doneRef.current[4] && ms.some((m) => m.ran)) {
      const c = { cs: getDoors("cs", on), p2p: getDoors("p2p", on), hy: getDoors("hy", on) };
      const best = Math.max(c.cs, c.p2p, c.hy);
      const right = c[prediction] === best;
      ms.push({
        t: doneT + 1800,
        ti: right ? "You called it!" : "Not quite",
        x: `Doors open: Client–server ${c.cs}, Peer-to-peer ${c.p2p}, Hybrid ${c.hy}.`,
        dn: [4],
        k: right ? "" : "warn",
      });
    }

    msgs.sort((a, b) => a.t0 - b.t0);
    ms.sort((a, b) => a.t - b.t);

    msgsRef.current = msgs;
    devStatusesRef.current = sts;
    milestonesRef.current = ms;
    msiRef.current = 0;
    tEndRef.current = Math.max(doneT, ms.length ? ms[ms.length - 1].t : 0) + 1200;
  }, [getDoors, getTopology, model, on, prediction]);

  // Build SVG packet graphics
  const buildSvgElements = useCallback(() => {
    if (!mglRef.current) return;
    mglRef.current.innerHTML = "";
    msgsRef.current.forEach((m, k) => {
      const big = m.kind === "file";
      const h = big ? 32 : 22;
      const w = big ? Math.max(96, m.label.length * 8.2 + 28) : Math.max(64, m.label.length * 6.8 + 20);

      const g = document.createElementNS("http://www.w3.org/2000/svg", "g");
      g.setAttribute("class", "vz23-mg");
      g.setAttribute("data-m", `${k}`);
      g.style.display = "none";

      const pk = m.pk;
      const pu = m.rev ? pk.u1 : pk.u0;
      const q0 = bz(pk, pu);
      g.setAttribute("transform", `translate(${q0[0].toFixed(1)} ${q0[1].toFixed(1)}) scale(0.6)`);
      g.style.opacity = "0";

      const rect = document.createElementNS("http://www.w3.org/2000/svg", "rect");
      rect.setAttribute("x", `${-w / 2}`);
      rect.setAttribute("y", `${-h / 2}`);
      rect.setAttribute("width", `${w}`);
      rect.setAttribute("height", `${h}`);
      rect.setAttribute("rx", big ? "9" : "6");
      rect.setAttribute("data-m", `${k}`);

      const text = document.createElementNS("http://www.w3.org/2000/svg", "text");
      text.setAttribute("data-m", `${k}`);
      text.textContent = m.label;

      const bdg = document.createElementNS("http://www.w3.org/2000/svg", "g");
      bdg.setAttribute("class", "bdg");
      bdg.setAttribute("transform", `translate(${w / 2 - 6} ${-h / 2 + 1})`);

      const circle = document.createElementNS("http://www.w3.org/2000/svg", "circle");
      circle.setAttribute("r", "8");
      circle.setAttribute("fill", "#ef4444");
      circle.setAttribute("stroke", "#fff");
      circle.setAttribute("stroke-width", "1.5");

      const bText = document.createElementNS("http://www.w3.org/2000/svg", "text");
      bText.setAttribute("text-anchor", "middle");
      bText.setAttribute("dominant-baseline", "central");
      bText.setAttribute("fill", "#fff");
      bText.setAttribute("font-size", "10");
      bText.setAttribute("font-weight", "800");
      bText.textContent = "✕";

      bdg.appendChild(circle);
      bdg.appendChild(bText);

      g.appendChild(rect);
      g.appendChild(text);
      g.appendChild(bdg);

      g.addEventListener("click", () => {
        setSelectedMsg(k);
        selectedMsgRef.current = k;
        updateInspector(clock.now() - t0Ref.current, k);
      });

      mglRef.current?.appendChild(g);
    });
  }, [updateInspector]);

  // Frame rendering
  const renderFrame = useCallback(
    (now: number) => {
      const msgs = msgsRef.current;
      const ms = milestonesRef.current;
      const sts = devStatusesRef.current;
      const hot: Record<string, boolean> = {};

      let sentCount = 0;
      let replyCount = 0;

      if (mglRef.current) {
        const children = mglRef.current.children;
        msgs.forEach((m, k) => {
          const el = children[k] as SVGGElement | undefined;
          if (!el) return;

          let x = (now - m.t0) / m.d;
          let show = now >= m.t0 && x < 1;
          let cl = `vz23-mg ${m.dir ? "rp" : "rq"} ${m.kind === "file" ? "file" : "sm"}`;
          let frozen = false;

          if (now >= m.t0) sentCount++;
          if (m.dir && now >= m.t0 + m.d) replyCount++;

          if (m.st === "dead" && x >= 0.85) {
            if (now < m.t0 + m.d * 0.85 + 1400) {
              x = 0.85;
              show = true;
              frozen = true;
              cl += " dead";
            } else {
              show = false;
            }
          }

          if (m.no) cl += " no";
          if (k === selectedMsgRef.current) cl += " sel";

          if (show) {
            const u = Math.min(x, 1);
            const pk = m.pk;
            const pu = m.rev ? pk.u1 - (pk.u1 - pk.u0) * u : pk.u0 + (pk.u1 - pk.u0) * u;
            const q = bz(pk, pu);

            let s = 1;
            let op = 1;
            if (!frozen) {
              if (u < 0.12) {
                s = 0.6 + (0.4 * u) / 0.12;
                op = 0.4 + (0.6 * u) / 0.12;
              } else if (u > 0.82) {
                const z = (u - 0.82) / 0.18;
                s = 1 - 0.45 * z;
                op = 1 - 0.75 * z;
              }
            }

            el.setAttribute("transform", `translate(${q[0].toFixed(1)} ${q[1].toFixed(1)}) scale(${s.toFixed(3)})`);
            el.style.opacity = op.toFixed(2);
            el.setAttribute("class", cl);
            el.style.display = "block";

            if (u < 0.07) hot[m.f] = true;
            if (u > 0.93) hot[m.t] = true;
          } else {
            el.setAttribute("class", "vz23-mg");
            el.style.display = "none";
            const pk = m.pk;
            const pu = m.rev ? pk.u1 : pk.u0;
            const q0 = bz(pk, pu);
            el.setAttribute("transform", `translate(${q0[0].toFixed(1)} ${q0[1].toFixed(1)}) scale(0.6)`);
            el.style.opacity = "0";
          }
        });
      }

      // Update node states and queues
      ID.forEach((id) => {
        const nEl = document.getElementById(`vz23-n-${id}`);
        const stTextEl = document.getElementById(`vz23-st-${id}`);
        const qbEl = document.getElementById(`vz23-qb-${id}`);
        const qtEl = document.getElementById(`vz23-qt-${id}`);

        let b = null as DevStatusEvent | null;
        let bad = null as DevStatusEvent | null;
        sts.forEach((s) => {
          if (s.dev === id && s.t <= now) {
            if (!b || s.t >= b.t) b = s;
            if (s.k === "bad" && (!bad || s.t >= bad.t)) bad = s;
          }
        });
        if (bad) b = bad;

        let tx = b ? b.x : "";
        let k = b ? b.k : "";
        if (!b && model !== "cs" && on[id]) {
          if (id === "s") {
            if (model === "hy") {
              tx = "directory";
              k = "info";
            }
          } else {
            tx = `holds ${HOLD[id]}`;
            k = "info";
          }
        }

        if (stTextEl) {
          stTextEl.textContent = tx;
          stTextEl.setAttribute("fill", k === "bad" ? "#c83d48" : k === "ok" ? "#087b5e" : "#556285");
        }

        // Waiting queue count
        const wq = msgs.filter((m) => !m.dir && m.st === "ok" && m.t === id && now >= m.t0 + m.d && now < (m.ss || 0)).length;
        if (qbEl && qtEl) {
          if (wq > 0) {
            qbEl.style.display = "block";
            qtEl.textContent = `${wq} waiting`;
          } else {
            qbEl.style.display = "none";
          }
        }

        if (nEl) {
          if (hot[id]) nEl.classList.add("hot");
          else nEl.classList.remove("hot");
        }
      });

      // Milestones check
      while (msiRef.current < ms.length && now >= ms[msiRef.current].t) {
        const m2 = ms[msiRef.current++];
        setSimStatus(m2.ti);
        setStatusKind(m2.k === "bad" ? "bad" : m2.k === "warn" ? "warn" : "");

        const key = `m-${m2.t}-${m2.ti}`;
        if (!loggedRef.current.has(key)) {
          loggedRef.current.add(key);
          const color = m2.k === "bad" ? "#f87171" : m2.k === "warn" ? "#fbbf24" : "#7ee0a8";
          appendLog(`${m2.ti}: ${m2.x}`, color);
        }

        if (m2.dn.length) {
          const nextDone = [...doneRef.current];
          m2.dn.forEach((idx) => {
            nextDone[idx] = true;
          });
          doneRef.current = nextDone;
          setDoneMilestones(nextDone);
        }

        if (m2.ran) {
          ranRef.current[m2.ran] = 1;
        }
      }

      // Log in-transit events
      msgs.forEach((m, k) => {
        const k0 = `dispatch-${k}`;
        if (now >= m.t0 && !loggedRef.current.has(k0)) {
          loggedRef.current.add(k0);
          appendLog(`${DEV[m.f]?.n} → ${DEV[m.t]?.n}: ${m.label}`, m.dir ? "#34d399" : "#38bdf8");
        }
        const k1 = `arrival-${k}`;
        if (now >= m.t0 + m.d && !loggedRef.current.has(k1)) {
          loggedRef.current.add(k1);
          if (m.st === "dead") {
            appendLog(`${DEV[m.t]?.n}: host offline (request dropped)`, "#f87171");
          } else if (m.no) {
            appendLog(`${DEV[m.f]?.n}: peer reported ${m.label}`, "#fbbf24");
          } else {
            appendLog(`${DEV[m.t]?.n}: received ${m.label}`, "#7ee0a8");
          }
        }
      });

      setStats({
        sent: sentCount,
        replies: replyCount,
        doors: getDoors(model, on),
      });

      updateInspector(now);
    },
    [appendLog, getDoors, model, on, updateInspector]
  );

  // Reset to idle state
  const resetIdle = useCallback(
    (msg?: string) => {
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
      tokRef.current++;
      msgsRef.current = [];
      devStatusesRef.current = [];
      milestonesRef.current = [];
      msiRef.current = 0;
      tEndRef.current = 0;
      cutSRef.current = Infinity;
      pausedRef.current = false;
      setPaused(false);

      planSim();
      buildSvgElements();
      renderFrame(0);

      setSimStatus("Ready");
      setStatusKind("");
      loggedRef.current = new Set();
      setLogs([
        { id: `init-${Date.now()}-0`, at: "+0.00s", text: `Link ready: Model set to ${MODELS[model]}.`, color: "#7ee0a8" },
        { id: `init-${Date.now()}-1`, at: "+0.00s", text: msg || `Ready. ${model === "cs" ? "Every PC asks the server." : model === "p2p" ? "Each PC holds one file." : "Server lists who has what."}`, color: "#38bdf8" },
      ]);
    },
    [buildSvgElements, model, planSim, renderFrame]
  );

  // Start simulation
  const startSimulation = useCallback(() => {
    // Check if prediction is needed (when 2 models were tested and user switches to 3rd)
    const ranCount = Object.values(ranRef.current).reduce((a, b) => a + b, 0);
    if (!doneRef.current[4] && !prediction && ranCount >= 2 && !ranRef.current[model]) {
      setPredictionActive(true);
      setSimStatus("Prediction required");
      setStatusKind("warn");
      appendLog("Make a prediction: Pick which model leaves the most doors open.", "#fbbf24");
      return;
    }

    setPredictionActive(false);
    if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    const token = ++tokRef.current;
    pausedRef.current = false;
    setPaused(false);

    planSim();
    buildSvgElements();
    t0Ref.current = clock.now();
    setSimStatus("Sending");
    setStatusKind("");
    loggedRef.current = new Set();
    appendLog(`Starting simulation for ${MODELS[model]} architecture.`, "#38bdf8");

    const loop = () => {
      if (tokRef.current !== token) return;
      if (!pausedRef.current) {
        const now = clock.now() - t0Ref.current;
        renderFrame(now);
        if (now < tEndRef.current + 1200) {
          animFrameRef.current = clock.frame(loop);
        }
      }
    };
    animFrameRef.current = clock.frame(loop);
  }, [appendLog, buildSvgElements, model, planSim, prediction, renderFrame]);

  // Cut server mid-flight in Hybrid mode
  const cutServer = useCallback(() => {
    const now = clock.now() - t0Ref.current;
    setOn((prev) => ({ ...prev, s: false }));
    planSim(now);
    buildSvgElements();
    msiRef.current = milestonesRef.current.filter((m) => m.t <= now).length;
    appendLog("Server switched off mid-run! Watch files keep moving between peers.", "#f87171");
    setSimStatus("Server cut");
    setStatusKind("warn");
  }, [appendLog, buildSvgElements, planSim]);

  // Toggle node power
  const toggleNode = useCallback(
    (id: DevId) => {
      if (id === "s" && model === "p2p") return;
      const isRunning = msgsRef.current.length > 0 && clock.now() - t0Ref.current < tEndRef.current;
      if (id === "s" && model === "hy" && on.s && cutSRef.current === Infinity && isRunning) {
        cutServer();
        return;
      }
      setOn((prev) => {
        const next = { ...prev, [id]: !prev[id] };
        return next;
      });
      setTimeout(() => {
        resetIdle(`${DEV[id].n} is now ${!on[id] ? "online" : "offline"}.`);
      }, 50);
    },
    [cutServer, model, on, resetIdle]
  );

  // Toggle pause/play
  const togglePause = useCallback(() => {
    if (!t0Ref.current) return;
    const next = !paused;
    setPaused(next);
    pausedRef.current = next;
    if (next) {
      pauseTimeRef.current = clock.now();
      setSimStatus("Paused");
    } else {
      const pausedDuration = clock.now() - pauseTimeRef.current;
      t0Ref.current += pausedDuration;
      setSimStatus("Sending");
      const loop = () => {
        if (!pausedRef.current) {
          const now = clock.now() - t0Ref.current;
          renderFrame(now);
          if (now < tEndRef.current + 1200) {
            animFrameRef.current = clock.frame(loop);
          }
        }
      };
      animFrameRef.current = clock.frame(loop);
    }
  }, [paused, renderFrame]);

  // Initial mount
  useEffect(() => {
    resetIdle();
    return () => {
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Auto-scroll logs
  useEffect(() => {
    if (logScrollRef.current) {
      logScrollRef.current.scrollTop = logScrollRef.current.scrollHeight;
    }
  }, [logs]);

  const topologyPaths = getTopology();

  return (
    <div className="vz23">
      {/* 1. LMS Header with StepTracker */}
      <StepTracker
        current="visualize"
        label={tracker.label}
        exitHref={tracker.exitHref}
        progressPct={40}
        xp={tracker.xp}
      />

      {/* 2. Operations Console Layout */}
      <div className="vz23-main">
        {/* Left Stage */}
        <section className="vz23-stage">
          <header className="vz23-top">
            <div className="vz23-title">
              <div className="vz23-kicker">
                <i></i>
                VISUALIZATION · TOPIC 2.3
              </div>
              <h1>Who serves whom?</h1>

            </div>
          </header>

          {/* Canvas Card */}
          <div className="vz23-canvas">
            {/* Toolbar */}
            <div className="vz23-canvas-bar">
              <span className="network-ready">
                <i></i>
                {paused ? "Paused" : simStatus}
              </span>

              <div className="vz23-tools">
                <button className="network-viz-secondary" type="button" onClick={() => resetIdle()} title="Reset">Reset</button>
                <button className="network-viz-primary" type="button" onClick={startSimulation}>Send</button>
              </div>

              <span className="vz23-model-pill mono">
                {MODELS[model].toUpperCase()} · {TASK[model]}
              </span>
            </div>

            {/* Architectural Model Control Bar inside Main Diagram like 2.2 */}
            <div className="vz23-controlbar">
              <div className="vz23-cgrp">
                <span className="vz23-clbl">Topology</span>
                <div className="vz23-chips">
                  <button
                    type="button"
                    className={`vz23-chip ${model === "cs" ? "on" : ""}`}
                    style={{ ["--c" as string]: "#38bdf8" }}
                    onClick={() => {
                      setModel("cs");
                      resetIdle("Switched to Client–Server architecture.");
                    }}
                  >
                    <i></i>Client–server
                  </button>
                  <button
                    type="button"
                    className={`vz23-chip ${model === "p2p" ? "on" : ""}`}
                    style={{ ["--c" as string]: "#a78bfa" }}
                    onClick={() => {
                      setModel("p2p");
                      resetIdle("Switched to Peer-to-peer architecture.");
                    }}
                  >
                    <i></i>Peer-to-peer
                  </button>
                  <button
                    type="button"
                    className={`vz23-chip ${model === "hy" ? "on" : ""}`}
                    style={{ ["--c" as string]: "#34d399" }}
                    onClick={() => {
                      setModel("hy");
                      resetIdle("Switched to Hybrid directory architecture.");
                    }}
                  >
                    <i></i>Hybrid
                  </button>
                </div>
              </div>

              <div className="vz23-cgrp">
                <span className="vz23-clbl">Device Power</span>
                <div className="vz23-chips">
                  {ID.map((id) => (
                    <button
                      key={id}
                      type="button"
                      className={`vz23-node-sw ${on[id] ? "on" : "off"}`}
                      onClick={() => toggleNode(id)}
                      title={`Click to switch ${DEV[id].n} ${on[id] ? "off" : "on"}`}
                    >
                      {id === "s" ? "Server" : id.toUpperCase()}
                    </button>
                  ))}
                </div>
              </div>
              <SpeedControl clock={clock} />
            </div>

            {/* Interactive Prediction Prompt Banner if active */}
            {predictionActive && (
              <div className="vz23-pred-banner">
                <span><b>Which model leaves the most doors open?</b> Tap your prediction to test:</span>
                <div className="vz23-chips">
                  <button
                    type="button"
                    className="vz23-chip"
                    style={{ ["--c" as string]: "#38bdf8" }}
                    onClick={() => {
                      setPrediction("cs");
                      setPredictionActive(false);
                      startSimulation();
                    }}
                  >
                    <i></i>Client–server
                  </button>
                  <button
                    type="button"
                    className="vz23-chip"
                    style={{ ["--c" as string]: "#a78bfa" }}
                    onClick={() => {
                      setPrediction("p2p");
                      setPredictionActive(false);
                      startSimulation();
                    }}
                  >
                    <i></i>Peer-to-peer
                  </button>
                  <button
                    type="button"
                    className="vz23-chip"
                    style={{ ["--c" as string]: "#34d399" }}
                    onClick={() => {
                      setPrediction("hy");
                      setPredictionActive(false);
                      startSimulation();
                    }}
                  >
                    <i></i>Hybrid
                  </button>
                </div>
              </div>
            )}

            {/* SVG Network Map */}
            <div className="vz23-svg-wrap">
              <svg ref={svgRef} viewBox="0 0 960 360" className="vz23-svg">
                <defs>
                  <radialGradient id="vz23-aura-s" cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor="#10b981" stopOpacity="0.55" />
                    <stop offset="50%" stopColor="#10b981" stopOpacity="0.22" />
                    <stop offset="100%" stopColor="#10b981" stopOpacity="0" />
                  </radialGradient>
                  <radialGradient id="vz23-aura-p" cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.55" />
                    <stop offset="50%" stopColor="#38bdf8" stopOpacity="0.22" />
                    <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
                  </radialGradient>
                  <linearGradient id="vz23-tile" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stopColor="#ffffff" />
                    <stop offset="1" stopColor="#f1f5ff" />
                  </linearGradient>
                  <linearGradient id="vz23-sheen" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stopColor="#ffffff" stopOpacity=".35" />
                    <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
                  </linearGradient>
                  <filter id="vz23-shadow" x="-30%" y="-30%" width="160%" height="160%">
                    <feDropShadow dx="0" dy="6" stdDeviation="6" floodColor="#1e3a8a" floodOpacity=".14" />
                  </filter>
                </defs>

                {/* Topology Links */}
                <g id="vz23-links">
                  {Object.keys(topologyPaths).map((k) => {
                    const p = topologyPaths[k];
                    const d = `M${p.x0} ${p.y0} Q${p.cx} ${p.cy} ${p.x2} ${p.y2}`;
                    return (
                      <g key={k}>
                        <path className={`vz23-lk ${p.peer ? "pr" : ""}`} d={d} />
                        <path className={`vz23-ln ${p.peer ? "pr" : ""}`} d={d} />
                      </g>
                    );
                  })}
                </g>

                {/* Device Nodes */}
                <g id="vz23-nodes">
                  {ID.map((id) => {
                    const d = DEV[id];
                    const isServer = id === "s";
                    const isFaded = isServer && model === "p2p";
                    const isOff = !on[id];

                    return (
                      <g
                        key={id}
                        id={`vz23-n-${id}`}
                        className={`vz23-node ${isOff ? "off" : ""} ${isFaded ? "faded" : ""}`}
                        transform={`translate(${d.x} ${d.y})`}
                        onClick={() => toggleNode(id)}
                        role="button"
                        tabIndex={0}
                        {...{ title: `Click to switch ${d.n} ${on[id] ? "off" : "on"}` } /* SVGProps has no `title`; kept as the same DOM attribute */}
                      >
                        {/* Glow and Orbit Ring */}
                        <circle r="46" fill={isServer ? "url(#vz23-aura-s)" : "url(#vz23-aura-p)"} />
                        <circle
                          r="38"
                          fill="none"
                          stroke={isServer ? "#10b981" : "#38bdf8"}
                          strokeWidth="2"
                          strokeDasharray="3 6"
                          className="vz23-spin"
                        />
                        <circle r="36" fill="none" stroke={isServer ? "#10b981" : "#38bdf8"} className="ring" />

                        {/* Node Body Card */}
                        <circle
                          r="34"
                          fill="url(#vz23-tile)"
                          stroke={isServer ? "#10b981" : "#38bdf8"}
                          filter="url(#vz23-shadow)"
                          className="vz23-node-body"
                        />

                        {/* Node Icon */}
                        {isServer ? (
                          <g transform="translate(-14 -14) scale(1.15)">
                            <rect x="0" y="0" width="24" height="6.5" rx="2" fill="none" stroke="#059669" strokeWidth="1.8" />
                            <rect x="0" y="9.5" width="24" height="6.5" rx="2" fill="none" stroke="#059669" strokeWidth="1.8" />
                            <rect x="0" y="19" width="24" height="6.5" rx="2" fill="none" stroke="#059669" strokeWidth="1.8" />
                          </g>
                        ) : (
                          <g transform="translate(-15 -14) scale(1.2)">
                            <path
                              d="M4 4h16v11H4zM2 19h20l-2-4H4z"
                              fill="none"
                              stroke="#0284c7"
                              strokeWidth="1.7"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          </g>
                        )}

                        {/* Node Labels */}
                        <g transform="translate(0 52)">
                          <rect x="-56" y="-12" width="112" height="34" rx="10" fill="#fff" stroke="#dbe3f5" />
                          <text y="2" textAnchor="middle" fontSize={13} fontWeight={700} fill="#12224f">
                            {d.n}
                          </text>
                          <text y="15" textAnchor="middle" fontSize={11.5} fill="#64748b" fontFamily="Monaco, monospace">
                            {d.ip}
                          </text>
                        </g>

                        {/* Node Role / Status pill */}
                        <g transform="translate(0 86)">
                          <rect
                            x="-44"
                            y="-9"
                            width="88"
                            height="18"
                            rx="9"
                            fill={isOff ? "#fef2f2" : "#f1f5f9"}
                            stroke={isOff ? "#fca5a5" : "#cbd5e1"}
                          />
                          <text
                            id={`vz23-st-${id}`}
                            y="3.5"
                            textAnchor="middle"
                            fontSize={11.5}
                            fontWeight={400}
                            fill={isOff ? "#ef4444" : "#475569"}
                            fontFamily="Monaco, monospace"
                          >
                            {isOff ? "OFF" : isServer && model === "p2p" ? "NOT NEEDED" : "ONLINE"}
                          </text>
                        </g>

                        {/* Queue Badge */}
                        <g id={`vz23-qb-${id}`} className="vz23-qb" transform="translate(26 -40)" style={{ display: "none" }}>
                          <rect x="0" y="-10" width="76" height="20" rx="10" />
                          <text id={`vz23-qt-${id}`} x="38" y="1" textAnchor="middle"></text>
                        </g>
                      </g>
                    );
                  })}
                </g>

                {/* Dynamic Messages Layer */}
                <g ref={mglRef} id="vz23-mgl"></g>
              </svg>
            </div>

            {/* 5-Milestone Stepper under canvas */}
            <ol className="vz23-steps">
              {MILESTONES.map((m, i) => {
                const isDone = doneMilestones[i];
                return (
                  <li key={m.id} className={isDone ? "done" : "todo"} title={m.desc}>
                    <span className="vz23-step-ic">
                      <Icon name={isDone ? "ic-check" : "ic-radar"} size={13} />
                    </span>
                    <div>
                      <b>{m.title}</b>
                    </div>
                    <div className="vz23-step-bar">
                      <i style={{ width: isDone ? "100%" : "0%" }}></i>
                    </div>
                  </li>
                );
              })}
            </ol>
          </div>
        </section>

        {/* Right Console Sidebar */}
        <aside className="vz23-side">
          {/* Card 1: Message Inspector */}
          <div className="vz23-panel">
            <div className="vz23-ph">
              Message Inspector
              <span className="vz23-tag">MSG #{selectedMsg + 1}</span>
            </div>
            <dl className="vz23-fields">
              <div>
                <dt>From</dt>
                <dd><span>{inspectorInfo.from}</span></dd>
              </div>
              <div>
                <dt>To</dt>
                <dd><span>{inspectorInfo.to}</span></dd>
              </div>
              <div>
                <dt>Message</dt>
                <dd><span>{inspectorInfo.message}</span></dd>
              </div>
              <div>
                <dt>Delivered?</dt>
                <dd><em className={inspectorInfo.deliveredKind}>{inspectorInfo.delivered}</em></dd>
              </div>
            </dl>
          </div>

          {/* Card 2: Protocol Event Log */}
          <div className="vz23-panel vz23-term">
            <div className="vz23-ph">
              Protocol Event Log
              <span className="vz23-live" style={{ width: "auto", minWidth: 0, padding: "2px 8px", fontSize: 11 }}>
                <i></i>live
              </span>
            </div>
            <div className="vz23-log mono" ref={logScrollRef}>
              {logs.map((l) => (
                <div key={l.id}>
                  <span className="at">{l.at}</span>
                  <span style={{ color: l.color }}>{l.text}</span>
                </div>
              ))}
            </div>
            <div className="vz23-stats mono">
              <div>Sent: <b>{stats.sent}</b></div>
              <div>Replies: <b>{stats.replies}</b></div>
              <div>Doors: <b>{stats.doors}</b></div>
            </div>
          </div>

          {/* Card 3: Bulb Note */}
          <div className="vz23-note">
            <Icon name="ic-bulb" size={16} style={{ stroke: "#d97706", flex: "none" }} />
            <p>{TIPS[model]}</p>
          </div>
        </aside>
      </div>

      {/* 3. Footer Bar */}
      <footer className="vz23-foot">
        <Link href={stageHref({ id: topicId }, "concept")} className="btn vz23-back">
          <Icon name="ic-arrow-l" size={14} style={{ stroke: "currentColor" }} />Back to Concept
        </Link>
        <StageContinue
          topicId={topicId}
          stage="visualize"
          href={continueHref}
          style={{ background: "linear-gradient(120deg,#1d4ed8,#38bdf8)", color: "#fff" }}
          disabled={!doneMilestones.every(Boolean)}
        >
          Continue to Game<Icon name="ic-arrow" size={15} style={{ stroke: "#fff" }} />
        </StageContinue>
      </footer>
    </div>
  );
}

export default VisualizeScreen23;

