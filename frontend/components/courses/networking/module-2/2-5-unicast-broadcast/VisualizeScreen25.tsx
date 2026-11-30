"use client";

import { SpeedControl, usePlaybackClock } from "../../shared/playbackSpeed";
import React, { useState, useEffect, useRef, useCallback } from "react";
import Link from "next/link";
import { stageHref } from "@/lib/learn";
import type { TopicScreenProps } from "@/components/courses/networking/shared/topicScreen";
import { Icon } from "@/components/Icon";
import { StepTracker } from "@/components/courses/networking/shared/StepTracker";
import { StageContinue } from "@/components/courses/networking/shared/StageContinue";
import "./visualize25.css";
import "../../visualize-actions.css";

/* ===================== Network Model Constants ===================== */
const A = ["a1", "a2", "a3", "a4", "a5", "a6"];
const B = ["b1", "b2", "b3", "b4", "b5", "b6"];
const HOSTS = [...A, ...B];

const IP: Record<string, string> = {
  snd: "192.168.1.10",
  a1: "192.168.1.11",
  a2: "192.168.1.12",
  a3: "192.168.1.13",
  a4: "192.168.1.20",
  a5: "192.168.1.21",
  a6: "192.168.1.66",
  b1: "192.168.2.31",
  b2: "192.168.2.32",
  b3: "192.168.2.33",
  b4: "192.168.2.34",
  b5: "192.168.2.35",
  b6: "192.168.2.36",
};

const short = (id: string) => "." + IP[id].split(".")[3];
const GROUP = "239.1.1.1";
const STREAM = 5; // 5 Mbps per stream

const LAY = {
  wide: {
    vb: "0 0 1000 480",
    pos: {
      snd: [95, 240],
      swA: [225, 240],
      rt: [500, 240],
      swB: [775, 240],
      a1: [125, 140],
      a2: [225, 85],
      a3: [325, 140],
      a4: [125, 340],
      a5: [225, 395],
      a6: [325, 340],
      b1: [675, 140],
      b2: [775, 85],
      b3: [875, 140],
      b4: [675, 340],
      b5: [775, 395],
      b6: [875, 340],
    } as Record<string, [number, number]>,
    lanA: [20, 20, 410, 440] as [number, number, number, number],
    lanB: [570, 20, 410, 440] as [number, number, number, number],
    tA: [38, 48] as [number, number],
    tB: [588, 48] as [number, number],
  },
  tall: {
    vb: "0 0 400 800",
    pos: {
      snd: [44, 180],
      swA: [200, 180],
      rt: [200, 400],
      swB: [200, 620],
      a1: [84, 78],
      a2: [200, 62],
      a3: [316, 78],
      a4: [70, 280],
      a5: [140, 306],
      a6: [314, 288],
      b1: [70, 520],
      b2: [140, 494],
      b3: [314, 512],
      b4: [84, 722],
      b5: [200, 736],
      b6: [316, 722],
    } as Record<string, [number, number]>,
    lanA: [8, 12, 384, 340] as [number, number, number, number],
    lanB: [8, 450, 384, 340] as [number, number, number, number],
    tA: [18, 32] as [number, number],
    tB: [18, 470] as [number, number],
  },
};

// Enlarged node radii for high visibility and prominence
const R = (id: string) =>
  id === "snd" ? 30 : id === "rt" ? 30 : id === "swA" || id === "swB" ? 26 : 26;

const route = (h: string) =>
  A.includes(h) ? ["snd", "swA", h] : ["snd", "swA", "rt", "swB", h];

/* Timing Constants */
const SPEED = 1.3;
const T = 0.9 * SPEED;
const STAG = 0.5 * SPEED;
const GAP = 1.8 * SPEED;

type TaskKey = "stream" | "find";
type MethodKey = "uni" | "multi" | "bcast";

const MILESTONES = [
  { id: "m1", title: "1. One copy each", desc: "One copy per viewer" },
  { id: "m2", title: "2. One copy per link", desc: "Multicast delivery" },
  { id: "m3", title: "3. Everyone checks", desc: "Broadcast to all" },
  { id: "m4", title: "4. Ask everyone nearby", desc: "ARP query to LAN" },
];

interface Leg {
  a: string;
  b: string;
  t0: number;
  d: number;
  kind: string;
  copy?: boolean;
  drop?: boolean;
  el?: SVGGElement;
}

interface NodeStatusEvent {
  t: number;
  node: string;
  text: string;
  cls: string;
  check?: number;
  reach?: number;
  ans?: number;
  fired?: number;
}

interface MilestoneMsg {
  t: number;
  ti: string;
  x: string;
  k: "" | "warn" | "bad";
}

interface LogEntry {
  t: number;
  text: string;
  cls: string;
  k: "u" | "m" | "b" | "g";
}

interface SimulationRun {
  m: MethodKey;
  task: TaskKey;
  copies: number;
  checked: Set<string>;
  reached: Set<string>;
  want: string[];
  atk: boolean;
  nosend?: boolean;
  closed?: number;
  auto?: boolean;
}

interface MethodResult {
  c: number;
  k: number;
  r: number;
  n: number;
}

export function VisualizeScreen25({ topicId, continueHref, tracker }: TopicScreenProps) {
  const clock = usePlaybackClock();
  /* ===================== Interactive States ===================== */
  const [task, setTask] = useState<TaskKey>("stream");
  const [method, setMethod] = useState<MethodKey>("uni");
  const [strangerAtk, setStrangerAtk] = useState<boolean>(false);
  const [paused, setPaused] = useState<boolean>(false);
  const [want, setWant] = useState<Set<string>>(
    () => new Set(["a2", "a5", "b1", "b3", "b5"])
  );
  const [milestones, setMilestones] = useState<boolean[]>([
    false,
    false,
    false,
    false,
  ]);
  const [banner, setBanner] = useState<{
    title: string;
    text: string;
    kind: "" | "warn" | "bad";
  }>({
    title: "Pick a method and watch who gets a copy",
    text: "Adjust settings above to see packet paths.",
    kind: "",
  });

  /* Comparison results */
  const [results, setResults] = useState<Partial<Record<MethodKey, MethodResult>>>({});

  /* Packet Log */
  const [logLines, setLogLines] = useState<
    { id: number; time: string; text: string; cls: string }[]
  >([]);
  const logContainerRef = useRef<HTMLDivElement>(null);
  const nextLogId = useRef(0);

  /* Layout mode */
  const [isTall, setIsTall] = useState<boolean>(false);

  /* SVG & Animation Loop Refs */
  const svgMapRef = useRef<SVGSVGElement | null>(null);
  const pksGroupRef = useRef<SVGGElement | null>(null);
  const lkcTextRef = useRef<SVGTextElement | null>(null);

  /* Internal Simulation Run Engine Refs */
  const legsRef = useRef<Leg[]>([]);
  const stsRef = useRef<NodeStatusEvent[]>([]);
  const logsRef = useRef<LogEntry[]>([]);
  const msRef = useRef<MilestoneMsg[]>([]);
  const msiRef = useRef<number>(0);
  const liRef = useRef<number>(0);
  const tEndRef = useRef<number>(0);
  const runRef = useRef<SimulationRun | null>(null);

  const clkRef = useRef<number>(0);
  const lastTRef = useRef<number>(0);
  const runStartRef = useRef<number>(0);
  const nextAtRef = useRef<number | null>(null);
  const animFrameId = useRef<number | null>(null);

  /* Synchronized state refs for tick loop */
  const taskRef = useRef(task);
  taskRef.current = task;
  const methodRef = useRef(method);
  methodRef.current = method;
  const strangerAtkRef = useRef(strangerAtk);
  strangerAtkRef.current = strangerAtk;
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const wantRef = useRef(want);
  wantRef.current = want;

  // Responsive layout listener
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 640px)");
    setIsTall(mq.matches);
    const handler = (e: MediaQueryListEvent) => setIsTall(e.matches);
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, []);

  // Scroll log terminal on new lines
  useEffect(() => {
    if (logContainerRef.current) {
      logContainerRef.current.scrollTop = logContainerRef.current.scrollHeight;
    }
  }, [logLines]);

  /* Helper: Mark Milestone */
  const markMilestone = useCallback((idx: number) => {
    setMilestones((prev) => {
      if (prev[idx]) return prev;
      const next = [...prev];
      next[idx] = true;
      return next;
    });
  }, []);

  /* Helper: Append Log Line */
  const appendLog = useCallback((text: string, cls: string) => {
    const timeStr = `${clkRef.current.toFixed(1)}s`;
    setLogLines((prev) => [
      ...prev.slice(-30),
      { id: nextLogId.current++, time: timeStr, text, cls },
    ]);
  }, []);

  /* Node base status helper */
  const getBaseStatus = useCallback(
    (h: string) => {
      if (h === "a6" && strangerAtkRef.current) return ["stranger", "vz25-ns bad"];
      if (taskRef.current === "stream" && wantRef.current.has(h)) {
        return methodRef.current === "multi"
          ? ["joined group", "vz25-ns grp"]
          : ["viewer", "vz25-ns grp"];
      }
      return ["", "vz25-ns"];
    },
    []
  );

  /* ===================== Simulation Planner ===================== */
  const planSimulation = useCallback(() => {
    legsRef.current = [];
    stsRef.current = [];
    logsRef.current = [];
    msRef.current = [];
    msiRef.current = 0;
    liRef.current = 0;
    tEndRef.current = 0;

    const currentWant = [...wantRef.current];
    const sTask = taskRef.current;
    const sMethod = methodRef.current;
    const sAtk = strangerAtkRef.current;

    const rRun: SimulationRun = {
      m: sMethod,
      task: sTask,
      copies: 0,
      checked: new Set(),
      reached: new Set(),
      want: currentWant,
      atk: sAtk,
    };
    runRef.current = rRun;

    const leg = (
      a: string,
      b: string,
      t: number,
      kind: string,
      o: { copy?: boolean; drop?: boolean } = {}
    ) => {
      legsRef.current.push({ a, b, t0: t, d: T, kind, ...o });
      return t + T;
    };

    const at = (
      t: number,
      node: string,
      text: string,
      cls: string,
      o: { check?: number; reach?: number; ans?: number } = {}
    ) => {
      stsRef.current.push({ t, node, text, cls, ...o });
    };

    const log = (
      t: number,
      text: string,
      cls: string,
      k: "u" | "m" | "b" | "g"
    ) => {
      logsRef.current.push({ t, text, cls, k });
    };

    let end = 0;

    if (sTask === "stream") {
      const ws = [...currentWant].sort(
        (x, y) => HOSTS.indexOf(x) - HOSTS.indexOf(y)
      );
      const wa = ws.filter((h) => A.includes(h));
      const wb = ws.filter((h) => B.includes(h));

      if (!ws.length) {
        rRun.nosend = true;
        msRef.current.push({
          t: 0.3,
          ti: "No viewers",
          x: "Tap a device to add one.",
          k: "warn",
        });
        tEndRef.current = 1.5;
        return;
      }

      if (sMethod === "uni") {
        ws.forEach((h, i) => {
          let t = i * STAG;
          const r = route(h);
          log(
            t,
            `192.168.1.10 → ${IP[h]}  UDP  stream, copy ${i + 1} of ${ws.length}`,
            "u",
            "u"
          );
          for (let k = 0; k < r.length - 1; k++) {
            t = leg(r[k], r[k + 1], t, "uni", { copy: k === 0 });
          }
          at(t, h, "received", "vz25-ns ok", { check: 1, reach: 1 });
          end = Math.max(end, t);
        });
        msRef.current.push({
          t: end + 0.2,
          ti: "One copy for every viewer",
          x: `${ws.length} copies for ${ws.length} viewers.`,
          k: "",
        });
      } else if (sMethod === "multi") {
        log(0, `192.168.1.10 → ${GROUP}  UDP  stream to the group`, "m", "m");
        const t = leg("snd", "swA", 0, "multi", { copy: true });
        at(
          t,
          "swA",
          wa.length + (wb.length ? 1 : 0) > 1
            ? `copied ×${wa.length + (wb.length ? 1 : 0)}`
            : "passed on",
          "vz25-ns info"
        );
        wa.forEach((h) => {
          const e = leg("swA", h, t, "multi");
          at(e, h, "received", "vz25-ns ok", { check: 1, reach: 1 });
          end = Math.max(end, e);
        });
        if (wb.length) {
          let u = leg("swA", "rt", t, "multi");
          at(u, "rt", "passed one copy", "vz25-ns info");
          u = leg("rt", "swB", u, "multi");
          at(
            u,
            "swB",
            wb.length > 1 ? `copied ×${wb.length}` : "passed on",
            "vz25-ns info"
          );
          wb.forEach((h) => {
            const e = leg("swB", h, u, "multi");
            at(e, h, "received", "vz25-ns ok", { check: 1, reach: 1 });
            end = Math.max(end, e);
          });
        }
        msRef.current.push({
          t: end + 0.2,
          ti: "Copies only where the paths split",
          x: "One copy sent. Switches copy it only where needed.",
          k: "",
        });
      } else {
        log(
          0,
          "192.168.1.10 → 192.168.1.255  UDP  stream to everyone (ff:ff:ff:ff:ff:ff)",
          "b",
          "b"
        );
        const t = leg("snd", "swA", 0, "bcast", { copy: true });
        at(t, "swA", "flooded ×7", "vz25-ns info");
        A.forEach((h) => {
          const e = leg("swA", h, t, "bcast");
          const w = wantRef.current.has(h);
          at(
            e,
            h,
            w
              ? "received"
              : h === "a6" && sAtk
                ? "listening"
                : "checked, dropped",
            w
              ? "vz25-ns ok"
              : h === "a6" && sAtk
                ? "vz25-ns bad"
                : "vz25-ns warn",
            { check: 1, reach: w ? 1 : 0 }
          );
          end = Math.max(end, e);
        });
        const r = leg("swA", "rt", t, "bcast", { drop: true });
        at(r, "rt", "stopped it", "vz25-ns bad");
        wb.forEach((h) => at(r + 0.2, h, "missed", "vz25-ns bad"));
        end = Math.max(end, r + 0.2);
        msRef.current.push({
          t: end + 0.3,
          ti: "Everyone had to check it",
          x:
            "Every device on network A got it. The router stopped it." +
            (sAtk ? " The stranger heard it too." : ""),
          k: "warn",
        });
      }
    } else {
      // Task === 'find' (ARP resolution)
      if (sMethod !== "bcast") {
        msRef.current.push(
          sMethod === "uni"
            ? {
              t: 0.2,
              ti: "Unicast needs an address",
              x: "Try Broadcast to ask everyone.",
              k: "warn",
            }
            : {
              t: 0.2,
              ti: "No group to ask",
              x: "Try Broadcast to ask everyone.",
              k: "warn",
            }
        );
        tEndRef.current = 1.5;
        rRun.nosend = true;
        return;
      }
      log(
        0,
        "192.168.1.10 → ff:ff:ff:ff:ff:ff  ARP  Who has 192.168.1.20? Tell 192.168.1.10",
        "b",
        "b"
      );
      const t = leg("snd", "swA", 0, "bcast", { copy: true });
      at(t, "swA", "flooded ×7", "vz25-ns info");
      A.forEach((h) => {
        const e = leg("swA", h, t, "bcast");
        at(
          e,
          h,
          h === "a4"
            ? "that’s me"
            : h === "a6" && sAtk
              ? "lying"
              : "checked, dropped",
          h === "a4" ? "vz25-ns ok" : h === "a6" && sAtk ? "vz25-ns bad" : "vz25-ns warn",
          { check: 1 }
        );
      });
      const r = leg("swA", "rt", t, "bcast", { drop: true });
      at(r, "rt", "stopped it", "vz25-ns bad");
      const ans: number[] = [];
      if (sAtk) {
        let u = t + T + 0.15;
        log(
          u,
          "de:ad:be:ef:00:66 → 192.168.1.10  ARP  192.168.1.20 is at de:ad:be:ef:00:66",
          "s",
          "u"
        );
        u = leg("a6", "swA", u, "spoof");
        u = leg("swA", "snd", u, "spoof");
        ans.push(u);
        at(u, "snd", "answer 1 (false)", "vz25-ns bad", { ans: 1 });
      }
      let u = t + T + (sAtk ? 0.6 : 0.3);
      log(
        u,
        "192.168.1.20 → 192.168.1.10  ARP  192.168.1.20 is at 3c:22:fb:1a:20:07",
        "r",
        "u"
      );
      u = leg("a4", "swA", u, "reply");
      u = leg("swA", "snd", u, "reply");
      ans.push(u);
      at(u, "snd", sAtk ? "2 answers!" : "got the answer", sAtk ? "vz25-ns bad" : "vz25-ns ok", {
        ans: 1,
      });
      end = Math.max(...ans);
      msRef.current.push(
        sAtk
          ? {
            t: end + 0.3,
            ti: "Two answers came back",
            x: "The stranger answered with a lie.",
            k: "bad",
          }
          : {
            t: end + 0.3,
            ti: "Asked everyone, one answered",
            x: "Everyone checked it, only .20 replied.",
            k: "",
          }
      );
    }

    msRef.current.forEach((m) => {
      tEndRef.current = Math.max(tEndRef.current, m.t);
    });
    tEndRef.current += 0.6;
  }, []);

  /* Reset Meters */
  const resetMeters = useCallback(() => { }, []);

  /* Update Live Meters */
  const updateMeters = useCallback((_now: number) => { }, []);

  /* Send Execution */
  const sendSimulation = useCallback(
    (auto: boolean) => {
      // Remove any existing active packet elements
      if (pksGroupRef.current) {
        pksGroupRef.current.innerHTML = "";
      }
      legsRef.current.forEach((l) => {
        delete l.el;
      });

      if (!auto) {
        resetMeters();
        const mLabel =
          methodRef.current === "uni"
            ? "Unicast"
            : methodRef.current === "multi"
              ? "Multicast"
              : "Broadcast";
        appendLog(
          `— ${taskRef.current === "stream" ? "Stream" : "Find .20"
          } · ${mLabel}${strangerAtkRef.current ? " · stranger on" : ""} —`,
          "hd"
        );
      }

      planSimulation();
      if (runRef.current) {
        runRef.current.auto = auto;
      }
      runStartRef.current = clkRef.current;
      nextAtRef.current = null;

      if (auto || runRef.current?.nosend) return;

      if (taskRef.current === "stream") {
        setBanner({
          title: "Sending",
          text:
            methodRef.current === "uni"
              ? "One copy per viewer."
              : methodRef.current === "multi"
                ? "One copy to the group."
                : "One copy to everyone.",
          kind: "",
        });
      } else {
        setBanner({
          title: "Asking everyone",
          text: "Who has .20?",
          kind: "",
        });
      }
    },
    [appendLog, planSimulation, resetMeters]
  );

  /* Restart simulation */
  const restartSimulation = useCallback(() => {
    if (pksGroupRef.current) {
      pksGroupRef.current.innerHTML = "";
    }
    legsRef.current = [];
    stsRef.current = [];
    logsRef.current = [];
    msRef.current = [];
    runRef.current = null;
    if (lkcTextRef.current) lkcTextRef.current.textContent = "";

    // Clear link hot styling
    const map = svgMapRef.current;
    if (map) {
      map.querySelectorAll(".vz25-lk").forEach((el) => el.classList.remove("hot"));
      // Reset host node statuses
      ["snd", "swA", "swB", "rt", ...HOSTS].forEach((id) => {
        const sEl = map.querySelector(`#s_${id}`);
        if (sEl) {
          const b = HOSTS.includes(id) ? getBaseStatus(id) : ["", "vz25-ns"];
          sEl.textContent = b[0];
          sEl.setAttribute("class", b[1]);
        }
      });
    }

    resetMeters();
    sendSimulation(false);
  }, [getBaseStatus, resetMeters, sendSimulation]);

  /* Finish Run & Update Milestones */
  const finishRun = useCallback(() => {
    const rRun = runRef.current;
    if (!rRun || rRun.nosend) return;

    updateMeters(tEndRef.current);

    if (rRun.task === "stream") {
      setResults((prev) => ({
        ...prev,
        [rRun.m]: {
          c: legsRef.current.filter((l) => l.copy).length,
          k: rRun.checked.size,
          r: rRun.reached.size,
          n: rRun.want.length,
        },
      }));

      if (rRun.m === "uni" && rRun.want.length >= 2) markMilestone(0);
      if (rRun.m === "multi") markMilestone(1);
      if (rRun.m === "bcast") markMilestone(2);
    } else {
      markMilestone(3);
    }
  }, [markMilestone, updateMeters]);

  /* Render Frame with Enhanced Packet Sizing */
  const renderFrame = useCallback(
    (now: number) => {
      const g = pksGroupRef.current;
      const map = svgMapRef.current;
      if (!g || !map) return;

      const pPos = isTall ? LAY.tall.pos : LAY.wide.pos;

      // Packets rendering - enlarged and crisp
      legsRef.current.forEach((l) => {
        const x = (now - l.t0) / l.d;
        const hold = l.drop ? 1.4 : 0;
        const show = now >= l.t0 && x < 1 + hold / l.d;

        if (!l.el && show) {
          const pkG = document.createElementNS("http://www.w3.org/2000/svg", "g");
          pkG.setAttribute("class", `vz25-pk ${l.kind}`);

          const rect = document.createElementNS("http://www.w3.org/2000/svg", "rect");
          rect.setAttribute("x", "-11");
          rect.setAttribute("y", "-8");
          rect.setAttribute("width", "22");
          rect.setAttribute("height", "16");
          rect.setAttribute("rx", "3");
          pkG.appendChild(rect);

          const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
          path.setAttribute("d", "M-10 -7L0 2L10 -7");
          pkG.appendChild(path);

          const xmark = document.createElementNS("http://www.w3.org/2000/svg", "text");
          xmark.setAttribute("class", "xmark");
          xmark.setAttribute("y", "-18");
          xmark.textContent = "✕";
          pkG.appendChild(xmark);

          g.appendChild(pkG);
          l.el = pkG;
        }

        if (!l.el) return;
        if (!show) {
          l.el.style.display = "none";
          return;
        }
        l.el.style.display = "";

        const a = pPos[l.a];
        const b = pPos[l.b];
        if (!a || !b) return;

        const dx = b[0] - a[0];
        const dy = b[1] - a[1];
        const len = Math.hypot(dx, dy);
        const ra = R(l.a) / len;
        const rb = R(l.b) / len;
        const f = Math.min(x, 1);
        const u = ra + (1 - ra - rb) * f;

        l.el.setAttribute(
          "transform",
          `translate(${(a[0] + dx * u).toFixed(1)}, ${(a[1] + dy * u).toFixed(1)})`
        );
        if (l.drop) {
          l.el.classList.toggle("drop", x >= 1);
        }
      });

      // Copies counter on sender's link
      const c = legsRef.current.filter((l) => l.copy && now >= l.t0).length;
      if (lkcTextRef.current) {
        lkcTextRef.current.textContent = c > 1 ? `×${c}` : "";
      }

      // Link hot animation
      const busy = new Set(
        legsRef.current
          .filter((l) => now >= l.t0 && now < l.t0 + l.d)
          .map((l) =>
            pPos[l.a] && map.querySelector(`#l_${l.a}_${l.b}`)
              ? `l_${l.a}_${l.b}`
              : `l_${l.b}_${l.a}`
          )
      );
      map.querySelectorAll(".vz25-lk").forEach((el) => {
        el.classList.toggle("hot", busy.has(el.id));
      });

      // Device statuses
      const last: Record<string, NodeStatusEvent> = {};
      stsRef.current.forEach((s) => {
        if (s.t <= now && (!last[s.node] || s.t >= last[s.node].t)) {
          last[s.node] = s;
        }
      });

      ["snd", "swA", "swB", "rt", ...HOSTS].forEach((id) => {
        const e = map.querySelector(`#s_${id}`);
        if (!e) return;
        const s = last[id];
        const b = HOSTS.includes(id) ? getBaseStatus(id) : ["", "vz25-ns"];
        e.textContent = s ? s.text : b[0];
        e.setAttribute("class", s ? s.cls : b[1]);
      });

      // Trigger node pulses and record checks
      stsRef.current.forEach((s) => {
        if (!s.fired && s.t <= now) {
          s.fired = 1;
          const n = map.querySelector(`#n_${s.node}`);
          if (n) {
            n.classList.remove("pulse");
            // Trigger reflow for re-animation
            void (n as SVGGElement).getBBox();
            n.classList.add("pulse");
          }
          if (runRef.current) {
            if (s.check) runRef.current.checked.add(s.node);
            if (s.reach) runRef.current.reached.add(s.node);
          }
        }
      });

      // Flush timed logs
      while (liRef.current < logsRef.current.length && logsRef.current[liRef.current].t <= now) {
        const l = logsRef.current[liRef.current++];
        appendLog(l.text, l.cls);
      }

      // Update meters
      if (!runRef.current?.auto) {
        updateMeters(now);
      }

      // Flush status milestones
      while (msiRef.current < msRef.current.length && msRef.current[msiRef.current].t <= now) {
        const m = msRef.current[msiRef.current++];
        setBanner({ title: m.ti, text: m.x, kind: m.k });
      }

      // Handle completion
      if (now >= tEndRef.current && !runRef.current?.closed) {
        if (runRef.current) runRef.current.closed = 1;
        finishRun();
      }
    },
    [appendLog, finishRun, getBaseStatus, isTall, updateMeters]
  );

  /* Animation Frame Loop */
  useEffect(() => {
    let active = true;
    const tick = (t: number) => {
      if (!active) return;
      const dt = Math.min((t - lastTRef.current) / 1000, 0.05 * clock.rate);
      lastTRef.current = t;

      if (!pausedRef.current) {
        clkRef.current += dt;
        if (runRef.current) {
          renderFrame(clkRef.current - runStartRef.current);
          if (
            runRef.current.closed &&
            !runRef.current.nosend &&
            nextAtRef.current === null
          ) {
            nextAtRef.current = clkRef.current + GAP;
          }
          if (nextAtRef.current !== null && clkRef.current >= nextAtRef.current) {
            sendSimulation(true);
          }
        }
      }

      animFrameId.current = clock.frame(tick);
    };

    lastTRef.current = clock.now();
    animFrameId.current = clock.frame(tick);

    return () => {
      active = false;
      if (animFrameId.current) cancelAnimationFrame(animFrameId.current);
    };
  }, [renderFrame, sendSimulation]);

  /* Start initial run on mount */
  useEffect(() => {
    appendLog("Capture started on network A", "hd");
    restartSimulation();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* Toggle Viewer Host */
  const toggleHost = useCallback(
    (h: string) => {
      if (taskRef.current !== "stream") {
        setBanner({
          title: "Not in this task",
          text: "Switch to Stream to pick viewers.",
          kind: "warn",
        });
        return;
      }
      setWant((prev) => {
        const next = new Set(prev);
        const on = !next.has(h);
        if (on) next.add(h);
        else next.delete(h);

        if (methodRef.current === "multi") {
          appendLog(
            `${IP[h]} → ${GROUP}  IGMP  ${on ? "Join" : "Leave"} group ${GROUP}`,
            "g"
          );
          setBanner({
            title: on ? `${short(h)} joined the group` : `${short(h)} left the group`,
            text: "",
            kind: "",
          });
        }
        return next;
      });
      restartSimulation();
    },
    [appendLog, restartSimulation]
  );

  /* Active layout configuration */
  const currentLay = isTall ? LAY.tall : LAY.wide;
  const pPos = currentLay.pos;
  const allMilestonesDone = milestones.every(Boolean);

  return (
    <div className="vz25">
      {/* 1. LMS Standard Step Tracker */}
      <StepTracker
        current="visualize"
        label={tracker.label}
        xp={tracker.xp}
        progressPct={40}
        exitHref={tracker.exitHref}
      />

      {/* 2. Operations Console Layout (Matches 1.1 / 2.1) */}
      <div className="vz25-main">
        {/* Left Stage Column */}
        <section className="vz25-stage">
          <div className="vz25-top">
            <div className="vz25-kicker">
              <i />
              Visualization · Topic 2.5
            </div>
            <div className="vz25-title">
              <h1>Who gets a copy?</h1>
              <p>Pick a method and watch who gets a copy.</p>
            </div>
          </div>

          {/* Main Interactive Canvas */}
          <div className="vz25-canvas">
            {/* Canvas Header Bar */}
            <div className="vz25-canvas-bar">
              <span className="network-ready">
                <i />
                {paused ? "Paused" : "Ready"}
              </span>

              <div className="vz25-tools">
                <button className="network-viz-secondary"
                  type="button"
                 
                  onClick={restartSimulation}
                  aria-label="Reset simulation"
                  title="Reset simulation"
                >Reset</button>
                <button className="network-viz-primary" type="button" onClick={() => sendSimulation(false)}>Send</button>
              </div>

              <span className="vz25-count mono">
                {task === "stream" ? "STREAM" : "FIND .20"} ·{" "}
                {method === "uni"
                  ? "UNICAST"
                  : method === "multi"
                    ? "MULTICAST"
                    : "BROADCAST"}
              </span>
            </div>

            {/* Interactive Controlbar */}
            <div className="vz25-controlbar">
              {/* Task Chips */}
              <div className="vz25-controlgroup">
                <span className="vz25-lb">TASK</span>
                <div className="vz25-chips">
                  <button
                    type="button"
                    className={`vz25-chip${task === "stream" ? " on" : ""}`}
                    style={{ ["--c" as string]: "#38bdf8" }}
                    onClick={() => {
                      if (task === "stream") return;
                      setTask("stream");
                      setTimeout(restartSimulation, 0);
                    }}
                  >
                    <i />
                    Stream to viewers
                  </button>
                  <button
                    type="button"
                    className={`vz25-chip${task === "find" ? " on" : ""}`}
                    style={{ ["--c" as string]: "#f59e0b" }}
                    onClick={() => {
                      if (task === "find") return;
                      setTask("find");
                      setTimeout(restartSimulation, 0);
                    }}
                  >
                    <i />
                    Find 192.168.1.20
                  </button>
                </div>
              </div>

              {/* Method Chips */}
              <div className="vz25-controlgroup">
                <span className="vz25-lb">METHOD</span>
                <div className="vz25-chips">
                  <button
                    type="button"
                    className={`vz25-chip${method === "uni" ? " on" : ""}`}
                    style={{ ["--c" as string]: "#2563eb" }}
                    onClick={() => {
                      if (method === "uni") return;
                      setMethod("uni");
                      setTimeout(restartSimulation, 0);
                    }}
                  >
                    <i />
                    Unicast
                  </button>
                  <button
                    type="button"
                    className={`vz25-chip${method === "multi" ? " on" : ""}`}
                    style={{ ["--c" as string]: "#059669" }}
                    onClick={() => {
                      if (method === "multi") return;
                      setMethod("multi");
                      setTimeout(restartSimulation, 0);
                    }}
                  >
                    <i />
                    Multicast
                  </button>
                  <button
                    type="button"
                    className={`vz25-chip${method === "bcast" ? " on" : ""}`}
                    style={{ ["--c" as string]: "#d97706" }}
                    onClick={() => {
                      if (method === "bcast") return;
                      setMethod("bcast");
                      setTimeout(restartSimulation, 0);
                    }}
                  >
                    <i />
                    Broadcast
                  </button>
                </div>
              </div>

              {/* Stranger's Laptop Toggle */}
              <div className="vz25-controlgroup">
                <span className="vz25-lb">STRANGER’S LAPTOP</span>
                <div className="vz25-chips">
                  <button
                    type="button"
                    className={`vz25-chip${!strangerAtk ? " on" : ""}`}
                    style={{ ["--c" as string]: "#94a3b8" }}
                    onClick={() => {
                      if (!strangerAtk) return;
                      setStrangerAtk(false);
                      setTimeout(restartSimulation, 0);
                    }}
                  >
                    <i />
                    Off
                  </button>
                  <button
                    type="button"
                    className={`vz25-chip${strangerAtk ? " on" : ""}`}
                    style={{ ["--c" as string]: "#dc2626" }}
                    onClick={() => {
                      if (strangerAtk) return;
                      setStrangerAtk(true);
                      setTimeout(restartSimulation, 0);
                    }}
                  >
                    <i />
                    On
                  </button>
                </div>
              </div>

              {/* Action Hint */}
              <span className="vz25-hint">
                {task === "stream" ? "TAP A DEVICE TO ADD A VIEWER" : "LOOKING FOR .20"}
              </span>
              <SpeedControl clock={clock} />
            </div>

            {/* SVG Network Map - Prominent and Enlarged */}
            <div className="vz25-netwrap">
              <svg
                id="map25"
                ref={svgMapRef}
                viewBox={currentLay.vb}
                className={isTall ? "tall" : ""}
                role="img"
                aria-label="Local network A with the sender, switch, and six devices, connected through a router to network B."
              >
                {/* Background Subnet Groups */}
                <g id="bg">
                  <rect
                    className="vz25-lan"
                    x={currentLay.lanA[0]}
                    y={currentLay.lanA[1]}
                    width={currentLay.lanA[2]}
                    height={currentLay.lanA[3]}
                    rx={20}
                  />
                  <rect
                    className="vz25-lan"
                    x={currentLay.lanB[0]}
                    y={currentLay.lanB[1]}
                    width={currentLay.lanB[2]}
                    height={currentLay.lanB[3]}
                    rx={20}
                  />
                  <text className="vz25-lant" x={currentLay.tA[0]} y={currentLay.tA[1]}>
                    Local network A
                  </text>
                  <text className="vz25-lant" x={currentLay.tB[0]} y={currentLay.tB[1]}>
                    Local network B
                  </text>
                </g>

                {/* Links */}
                <g id="lks">
                  {/* Sender to Switch A */}
                  <line
                    className="vz25-lk"
                    id="l_snd_swA"
                    x1={pPos.snd[0]}
                    y1={pPos.snd[1]}
                    x2={pPos.swA[0]}
                    y2={pPos.swA[1]}
                  />
                  {/* Switch A to Hosts A */}
                  {A.map((h) => (
                    <line
                      key={h}
                      className="vz25-lk"
                      id={`l_swA_${h}`}
                      x1={pPos.swA[0]}
                      y1={pPos.swA[1]}
                      x2={pPos[h][0]}
                      y2={pPos[h][1]}
                    />
                  ))}
                  {/* Switch A to Router */}
                  <line
                    className="vz25-lk"
                    id="l_swA_rt"
                    x1={pPos.swA[0]}
                    y1={pPos.swA[1]}
                    x2={pPos.rt[0]}
                    y2={pPos.rt[1]}
                  />
                  {/* Router to Switch B */}
                  <line
                    className="vz25-lk"
                    id="l_rt_swB"
                    x1={pPos.rt[0]}
                    y1={pPos.rt[1]}
                    x2={pPos.swB[0]}
                    y2={pPos.swB[1]}
                  />
                  {/* Switch B to Hosts B */}
                  {B.map((h) => (
                    <line
                      key={h}
                      className="vz25-lk"
                      id={`l_swB_${h}`}
                      x1={pPos.swB[0]}
                      y1={pPos.swB[1]}
                      x2={pPos[h][0]}
                      y2={pPos[h][1]}
                    />
                  ))}
                  {/* Multi-copy indicator on sender link */}
                  <text
                    ref={lkcTextRef}
                    className="vz25-lkc"
                    x={(pPos.snd[0] + pPos.swA[0]) / 2}
                    y={(pPos.snd[1] + pPos.swA[1]) / 2 - 12}
                  />
                </g>

                {/* Network Devices (Enlarged and scaled for clarity) */}
                <g id="nds">
                  {/* Sender */}
                  <g
                    id="n_snd"
                    className="vz25-nd snd"
                    transform={`translate(${pPos.snd[0]}, ${pPos.snd[1]})`}
                  >
                    <circle className="bd" r={R("snd")} />
                    <g className="ic" transform="scale(1.25)">
                      <rect x="-11" y="-10" width="22" height="14" rx="2" />
                      <path d="M-15 9h30M-5 4v5M5 4v5" />
                    </g>
                    <text className="vz25-nl" y={48}>
                      Sender .10
                    </text>
                    <text id="s_snd" className="vz25-ns" y={63} />
                  </g>

                  {/* Switch A */}
                  <g
                    id="n_swA"
                    className="vz25-nd sw"
                    transform={`translate(${pPos.swA[0]}, ${pPos.swA[1]})`}
                  >
                    <rect className="bd" x={-28} y={-21} width={56} height={42} rx={11} />
                    <g className="ic" transform="scale(1.25)">
                      <path d="M-12 -5h20l-4 -4M12 5h-20l4 4" />
                    </g>
                    <text className="vz25-nl" y={38}>
                      Switch A
                    </text>
                    <text id="s_swA" className="vz25-ns" y={53} />
                  </g>

                  {/* Router */}
                  <g
                    id="n_rt"
                    className="vz25-nd rt"
                    transform={`translate(${pPos.rt[0]}, ${pPos.rt[1]})`}
                  >
                    <circle className="bd" r={R("rt")} />
                    <g className="ic" transform="scale(1.25)">
                      <circle r="4" />
                      <path d="M0 -7v-9M-3 -13l3 -3 3 3M0 7v9M-3 13l3 3 3 -3M-7 0h-9M-13 -3l-3 3 3 3M7 0h9M13 -3l3 3 -3 3" />
                    </g>
                    <text className="vz25-nl" y={48}>
                      Router
                    </text>
                    <text id="s_rt" className="vz25-ns" y={63} />
                  </g>

                  {/* Switch B */}
                  <g
                    id="n_swB"
                    className="vz25-nd sw"
                    transform={`translate(${pPos.swB[0]}, ${pPos.swB[1]})`}
                  >
                    <rect className="bd" x={-28} y={-21} width={56} height={42} rx={11} />
                    <g className="ic" transform="scale(1.25)">
                      <path d="M-12 -5h20l-4 -4M12 5h-20l4 4" />
                    </g>
                    <text className="vz25-nl" y={38}>
                      Switch B
                    </text>
                    <text id="s_swB" className="vz25-ns" y={53} />
                  </g>

                  {/* Host Nodes */}
                  {HOSTS.map((h) => {
                    const isStranger = h === "a6" && strangerAtk;
                    const isViewer = task === "stream" && want.has(h);
                    let cClass = "vz25-nd host";
                    if (isViewer) cClass += " want";
                    if (isStranger) cClass += " bad";

                    return (
                      <g
                        key={h}
                        id={`n_${h}`}
                        className={cClass}
                        transform={`translate(${pPos[h][0]}, ${pPos[h][1]})`}
                        onClick={() => toggleHost(h)}
                        tabIndex={0}
                        role="button"
                        aria-label={`${IP[h]}${isStranger ? ", unknown laptop" : ""
                          }. Click to ${isViewer ? "remove" : "add"} viewer.`}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            toggleHost(h);
                          }
                        }}
                      >
                        <circle className="bd" r={R(h)} />
                        <g className="ic" transform="scale(1.15)">
                          <rect x="-11" y="-10" width="22" height="14" rx="2" />
                          <path d="M-15 9h30M-5 4v5M5 4v5" />
                        </g>
                        <text className="vz25-nl" y={44}>
                          {isStranger ? "unknown" : short(h)}
                        </text>
                        <text id={`s_${h}`} className="vz25-ns" y={59} />
                      </g>
                    );
                  })}
                </g>

                {/* Packets Container (Managed via direct DOM updates) */}
                <g id="pks" ref={pksGroupRef} />
              </svg>
            </div>

            {/* Legend */}
            <div className="vz25-legend" aria-hidden="true">
              <span>
                <i className="lu" />
                Unicast copy
              </span>
              <span>
                <i className="lm" />
                Multicast copy
              </span>
              <span>
                <i className="lb2" />
                Broadcast
              </span>
              <span>
                <i className="lr" />
                Reply
              </span>
              <span>
                <i className="ls" />
                False answer
              </span>
              <span>
                <i className="lw" />
                Viewer or group member
              </span>
            </div>

            {/* 4-Milestone Stepper under canvas */}
            <ol className="vz25-steps">
              {MILESTONES.map((m, idx) => {
                const isDone = milestones[idx];
                return (
                  <li key={m.id} className={isDone ? "done" : "todo"} title={m.desc}>
                    <span className="vz25-step-ic">
                      <Icon name={isDone ? "ic-check" : "ic-radar"} size={13} />
                    </span>
                    <div>
                      <b>{m.title}</b>
                    </div>
                    <div className="vz25-step-bar">
                      <i style={{ width: isDone ? "100%" : "0%" }}></i>
                    </div>
                  </li>
                );
              })}
            </ol>
          </div>
        </section>

        {/* Right Sidebar: Compare Table, Packet Terminal & Note */}
        <aside className="vz25-side">
          {/* Card 1: Results Comparison Table */}
          <div className="vz25-panel">
            <div className="vz25-ph">COMPARE METHODS</div>
            <table className="vz25-rt">
              <thead>
                <tr>
                  <th>Method</th>
                  <th>Copies</th>
                  <th>Checked</th>
                  <th>Reached</th>
                </tr>
              </thead>
              <tbody>
                {(
                  [
                    ["uni", "Unicast"],
                    ["multi", "Multicast"],
                    ["bcast", "Broadcast"],
                  ] as const
                ).map(([mKey, mLabel]) => {
                  const r = results[mKey];
                  if (!r) {
                    return (
                      <tr key={mKey}>
                        <td>{mLabel}</td>
                        <td className="na" colSpan={3}>
                          not sent yet
                        </td>
                      </tr>
                    );
                  }
                  return (
                    <tr key={mKey}>
                      <td>{mLabel}</td>
                      <td>{r.c}</td>
                      <td>{r.k}</td>
                      <td className={r.r === r.n ? "best" : "worst"}>
                        {r.r} of {r.n}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Card 3: Packet Log Terminal */}
          <div className={`vz25-panel vz25-term${paused ? " paused" : ""}`}>
            <div className="vz25-ph">
              Packet Inspection Log
              <span className="vz25-live">
                <i />
                {paused ? "paused" : "live"}
              </span>
            </div>
            <div className="vz25-log mono" ref={logContainerRef} aria-live="off">
              {logLines.map((l) => (
                <div key={l.id} className={`vz25-log-line ${l.cls}`}>
                  {l.cls !== "hd" && (
                    <span style={{ color: "#55618f", marginRight: 8 }}>{l.time}</span>
                  )}
                  {l.text}
                </div>
              ))}
            </div>
            <div className="vz25-stats">
              <span>
                Task: <b>{task === "stream" ? "Stream" : "ARP WhoHas"}</b>
              </span>
              <span>
                Method: <b>{method.toUpperCase()}</b>
              </span>
              <span>
                Stranger: <b>{strangerAtk ? "ACTIVE" : "OFF"}</b>
              </span>
            </div>
          </div>

          {/* Card 4: Educational Callout Note */}
          <div className="vz25-note">
            <Icon name="ic-bulb" size={16} />
            <p>
              Unicast creates separate copies per recipient. Multicast copies only
              where paths fork. Broadcast forces every node on the local subnet to
              inspect the packet.
            </p>
          </div>
        </aside>
      </div>

      {/* 3. Footer with LMS StageContinue (Exact 1.1 / 2.1 Match) */}
      <footer className="vz25-foot">
        <Link
          href={stageHref({ id: topicId }, "concept")}
          className="btn vz25-back"
        >
          <Icon name="ic-arrow-l" size={14} style={{ stroke: "currentColor" }} />
          Back to Concept
        </Link>
        <StageContinue
          topicId={topicId}
          stage="visualize"
          href={continueHref}
          style={{ background: "linear-gradient(120deg,#1d4ed8,#38bdf8)", color: "#fff" }}
          disabled={!allMilestonesDone}
        >
          Continue to Game
          <Icon name="ic-arrow" size={15} style={{ stroke: "#fff" }} />
        </StageContinue>
      </footer>
    </div>
  );
}
