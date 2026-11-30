"use client";

import { SpeedControl, usePlaybackClock } from "../../shared/playbackSpeed";
import React, { useState, useEffect, useRef, useCallback } from "react";
import Link from "next/link";
import { stageHref } from "@/lib/learn";
import type { TopicScreenProps } from "@/components/courses/networking/shared/topicScreen";
import { Icon } from "@/components/Icon";
import { StepTracker } from "@/components/courses/networking/shared/StepTracker";
import { StageContinue } from "@/components/courses/networking/shared/StageContinue";
import "./visualize22.css";
import "../../visualize-actions.css";

const SRV = "203.0.113.25";
const IPS: Record<string, string> = {
  studio: "192.168.1.10",
  stranger: "198.51.100.7",
};

const XS = [110, 480, 850];
const CY = 140;
const LANE = 22;
const DX = 0.3;
const SL = 1;
const D = 2000 * SL;
const THINK = 600 * SL;
const TO = 4900 * SL;
const GAP = 500 * SL;
const RC = 2 * Math.PI * 50;

const TIPS = {
  same: "When client and server speak the exact same protocol rules (Rules A), requests decode cleanly and responses return successfully.",
  diff: "When protocol rules differ (Rules A vs Rules B), the server receives unparseable garbled bytes, cannot form a reply, and the client times out.",
  nf: "HTTP 404 Not Found is a valid protocol reply: the server understood the request perfectly, but the requested resource (/old.html) does not exist.",
  lost: "If an in-flight reply packet is dropped by network congestion, the client's timeout counter expires and automatically retries the request.",
  stranger: "Web servers enforce protocol rules rather than machine identities: any device that speaks the correct protocol receives a valid response.",
};

const MILESTONES = [
  { id: 1, title: "1. Follow the same rules", desc: "Both sides use Rules A: request understood & page delivered" },
  { id: 2, title: "2. Break the rules", desc: "Server uses Rules B: garbled decoding, timeout & failure" },
  { id: 3, title: "3. Ask for a missing page", desc: "Server understands request but replies with 404 Not Found" },
  { id: 4, title: "4. Lose a reply", desc: "First reply drops: client timeout fires and recovers data" },
  { id: 5, title: "5. Try an unknown laptop", desc: "Server serves any client that adheres to the protocol" },
];

interface SimMsg {
  dir: number; // 0 = client -> server, 1 = server -> client
  t0: number;
  d: number;
  label: string;
  tr: number;
  st: "ok" | "lost";
  garble: boolean;
  nf: boolean;
}

interface SimMilestone {
  t: number;
  ti: string;
  x: string;
  dn: number[];
  k: "ok" | "warn" | "bad";
}

interface WaitTimer {
  t0: number;
  t1: number;
  cut?: number;
}

function garbleString(s: string): string {
  const g = "#%&@?*~$";
  let o = "";
  for (let i = 0; i < s.length; i++) {
    o += s[i] === " " ? " " : g[(s.charCodeAt(i) * 7 + i) % g.length];
  }
  return o;
}

export function VisualizeScreen22({ topicId, continueHref, tracker }: TopicScreenProps) {
  const clock = usePlaybackClock();
  const [sameRules, setSameRules] = useState(true);
  const [targetPage, setTargetPage] = useState<"studio" | "old">("studio");
  const [lossyReply, setLossyReply] = useState(false);
  const [clientType, setClientType] = useState<"studio" | "stranger">("studio");
  const [selectedMsg, setSelectedMsg] = useState(0);

  const [paused, setPaused] = useState(false);
  const [simStatus, setSimStatus] = useState("Ready");
  const [statusKind, setStatusKind] = useState<"" | "warn" | "bad">("");
  const [doneMilestones, setDoneMilestones] = useState([false, false, false, false, false]);
  const [tipKey, setTipKey] = useState<keyof typeof TIPS>("same");

  const [inspectorInfo, setInspectorInfo] = useState({
    from: "192.168.1.10",
    to: SRV,
    message: "Request: GET /studio.html",
    rule: "Rules A",
    status: "–",
    readable: "Ready to send",
    readableKind: "",
  });

  const [logs, setLogs] = useState<{ id: string; at: string; text: string; color: string }[]>([
    { id: "init-0", at: "+0.00s", text: "Link ready: Studio laptop (192.168.1.10) ↔ Web server (203.0.113.25)", color: "#7ee0a8" },
    { id: "init-1", at: "+0.00s", text: "Ready. Click Send Request to watch the protocol conversation.", color: "#38bdf8" },
  ]);

  const [stats, setStats] = useState({
    sent: 0,
    roundTrip: "–",
    status: "Ready",
  });

  // Mutable animation refs
  const tokRef = useRef(0);
  const t0Ref = useRef(0);
  const animFrameRef = useRef<number | null>(null);
  const pausedRef = useRef(false);
  const pauseTimeRef = useRef(0);

  const msgsRef = useRef<SimMsg[]>([]);
  const bubsRef = useRef<{ t: number; n: number; k: string; x: string }[]>([]);
  const waitsRef = useRef<WaitTimer[]>([]);
  const milestonesRef = useRef<SimMilestone[]>([]);
  const msiRef = useRef(0);
  const tEndRef = useRef(0);

  const doneRef = useRef([false, false, false, false, false]);
  const selectedMsgRef = useRef(0);
  const loggedRef = useRef<Set<string>>(new Set());

  const svgRef = useRef<SVGSVGElement | null>(null);
  const mglRef = useRef<SVGGElement | null>(null);
  const wrRef = useRef<SVGCircleElement | null>(null);
  const b0Ref = useRef<SVGGElement | null>(null);
  const b2Ref = useRef<SVGGElement | null>(null);
  const logScrollRef = useRef<HTMLDivElement | null>(null);

  const appendLog = useCallback((text: string, color: string) => {
    const elapsed = t0Ref.current > 0 ? (clock.now() - t0Ref.current) / 1000 : 0;
    const at = `+${elapsed.toFixed(2)}s`;
    setLogs((prev) => [...prev.slice(-30), { id: `log-${Date.now()}-${Math.random()}`, at, text, color }]);
  }, []);

  // Update Inspector fields
  const updateHeader = useCallback(
    (now: number, msgIndex?: number) => {
      const idx = msgIndex ?? selectedMsgRef.current;
      const msgs = msgsRef.current;
      const m = msgs[idx];
      const page = targetPage === "studio" ? "/studio.html" : "/old.html";

      if (!m) {
        setInspectorInfo({
          from: IPS[clientType],
          to: SRV,
          message: `Request: GET ${page}`,
          rule: sameRules ? "Rules A (Match)" : "Rules B (Mismatch)",
          status: "Pending",
          readable: "Ready to send",
          readableKind: "",
        });
        return;
      }

      const arrived = now >= m.t0 + m.d;
      let rd = "On its way";
      let cl = "";

      if (now < m.t0) {
        rd = "Not sent yet";
      } else if (m.dir === 0 && !sameRules) {
        rd = arrived ? "No: rules differ" : "On its way";
        cl = arrived ? "bad" : "";
      } else if (m.st === "lost") {
        const gone = now >= m.t0 + m.d * DX;
        rd = gone ? "Lost on transit" : "On its way";
        cl = gone ? "bad" : "";
      } else {
        rd = arrived ? "Yes (Decoded)" : "On its way";
        cl = arrived ? "ok" : "";
      }

      const msgTitle = m.dir ? `Reply: ${m.nf ? "404 Not Found" : "200 OK + page"}` : `Request: ${m.label}`;
      const srcIp = m.dir ? SRV : IPS[clientType];
      const dstIp = m.dir ? IPS[clientType] : SRV;

      setInspectorInfo({
        from: srcIp,
        to: dstIp,
        message: msgTitle,
        rule: sameRules ? "Rules A (Valid)" : "Rules B (Mismatch)",
        status: m.dir ? (m.nf ? "404 Not Found" : "200 OK") : "GET Request",
        readable: rd,
        readableKind: cl,
      });
    },
    [clientType, targetPage, sameRules]
  );

  // Plan simulation timeline
  const planSim = useCallback(() => {
    const page = targetPage === "studio" ? "/studio.html" : "/old.html";
    let t = 0;
    const nf = targetPage !== "studio";
    const stranger = clientType === "stranger";

    const msgs: SimMsg[] = [];
    const bubs: { t: number; n: number; k: string; x: string }[] = [];
    const waits: WaitTimer[] = [];
    const ms: SimMilestone[] = [];

    for (let a = 1; a <= 2; a++) {
      msgs.push({ dir: 0, t0: t, d: D, label: `GET ${page}`, tr: a, st: "ok", garble: !sameRules, nf: false });
      bubs.push({ t, n: 0, k: "info", x: a > 1 ? "Asking again…" : `Asking for ${page}` });

      const arr = t + D;
      const tmo = t + TO;

      if (!sameRules) {
        bubs.push({ t: arr, n: 2, k: "bad", x: `Reads: ${garbleString(`GET ${page}`)}` });
        waits.push({ t0: t, t1: tmo });
        if (a === 1) {
          ms.push({ t: arr, ti: "Not understood", x: "The server uses different rules.", dn: [1], k: "warn" });
          bubs.push({ t: tmo, n: 0, k: "warn", x: "No answer · asking again" });
          ms.push({ t: tmo, ti: "No answer", x: "The browser asks again.", dn: [], k: "warn" });
          t = tmo + GAP;
        } else {
          bubs.push({ t: tmo, n: 0, k: "bad", x: "No answer · gave up" });
          ms.push({ t: tmo, ti: "Connection failed", x: "Both sides must use the same rules.", dn: [], k: "bad" });
        }
      } else {
        bubs.push({ t: arr, n: 2, k: "ok", x: `Reads: GET ${page}` });
        if (a === 1) {
          ms.push({
            t: arr,
            ti: "The server understood",
            x: stranger ? "Same rules: answered regardless of identity." : "Both sides use the same rules.",
            dn: stranger ? [0, 4] : [0],
            k: "ok",
          });
        }

        const lost = lossyReply && a === 1;
        msgs.push({
          dir: 1,
          t0: arr + THINK,
          d: D,
          label: nf ? "404 Not Found" : "200 OK + page",
          tr: a,
          st: lost ? "lost" : "ok",
          garble: false,
          nf,
        });

        if (lost) {
          waits.push({ t0: t, t1: tmo });
          bubs.push({ t: tmo, n: 0, k: "warn", x: "No answer · asking again" });
          ms.push({ t: tmo, ti: "Reply lost", x: "The browser asks again.", dn: [], k: "warn" });
          t = tmo + GAP;
        } else {
          const end = arr + THINK + D;
          waits.push({ t0: t, t1: tmo, cut: end });
          bubs.push({ t: end, n: 0, k: nf ? "warn" : "ok", x: nf ? "Got 404 · no such page" : "Got the page" });
          const dn: number[] = [];
          let ti = "Page delivered";
          let x = "Request understood, reply returned.";
          if (nf) {
            ti = "404 Not Found";
            x = "The requested file does not exist on the server.";
            dn.push(2);
          }
          if (a > 1) {
            if (!nf) ti = "Recovered";
            x = "Delivered after timeout retransmission.";
            dn.push(3);
          }
          ms.push({ t: end, ti, x, dn, k: nf ? "warn" : "ok" });
          break;
        }
      }
    }

    ms.sort((p, q) => p.t - q.t);
    msgsRef.current = msgs;
    bubsRef.current = bubs;
    waitsRef.current = waits;
    milestonesRef.current = ms;
    msiRef.current = 0;
    tEndRef.current = ms.length ? ms[ms.length - 1].t : 0;
  }, [sameRules, targetPage, lossyReply, clientType]);

  // Build SVG Packet Graphics
  const buildSvgElements = useCallback(() => {
    if (!mglRef.current) return;
    mglRef.current.innerHTML = "";
    msgsRef.current.forEach((m, k) => {
      const w = Math.max(105, m.label.length * 8 + 30);
      const g = document.createElementNS("http://www.w3.org/2000/svg", "g");
      g.setAttribute("class", "vz22-mg");
      g.setAttribute("data-m", `${k}`);
      g.style.display = "none";

      const rect = document.createElementNS("http://www.w3.org/2000/svg", "rect");
      rect.setAttribute("x", `${-w / 2}`);
      rect.setAttribute("y", "-14");
      rect.setAttribute("width", `${w}`);
      rect.setAttribute("height", "28");
      rect.setAttribute("rx", "8");
      rect.setAttribute("data-m", `${k}`);

      const text = document.createElementNS("http://www.w3.org/2000/svg", "text");
      text.setAttribute("data-m", `${k}`);
      text.textContent = m.label;

      const bdg = document.createElementNS("http://www.w3.org/2000/svg", "g");
      bdg.setAttribute("class", "bdg");
      bdg.setAttribute("transform", `translate(${w / 2 - 6} -13)`);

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
      bText.textContent = "!";

      bdg.appendChild(circle);
      bdg.appendChild(bText);

      g.appendChild(rect);
      g.appendChild(text);
      g.appendChild(bdg);

      g.addEventListener("click", () => {
        setSelectedMsg(k);
        selectedMsgRef.current = k;
        updateHeader(clock.now() - t0Ref.current, k);
      });

      mglRef.current?.appendChild(g);
    });
  }, [updateHeader]);

  // Update speech bubbles
  const updateBubble = useCallback((n: number, now: number) => {
    const el = n === 0 ? b0Ref.current : b2Ref.current;
    if (!el) return;
    let best = null as { t: number; n: number; k: string; x: string } | null;
    bubsRef.current.forEach((b) => {
      if (b.n === n && b.t <= now && (!best || b.t >= best.t)) best = b;
    });

    if (!best) {
      el.style.display = "none";
      return;
    }

    const txt = best.x;
    const w = Math.max(130, txt.length * 7.4 + 32);
    const cx = Math.max(w / 2 + 10, Math.min(960 - w / 2 - 10, XS[n]));

    el.setAttribute("class", `vz22-bub ${best.k}`);
    el.style.display = "block";
    el.setAttribute("transform", `translate(${cx.toFixed(1)} 46)`);

    const rect = el.querySelector("rect");
    const text = el.querySelector("text");
    if (rect) {
      rect.setAttribute("x", `${-w / 2}`);
      rect.setAttribute("width", `${w}`);
      rect.setAttribute("height", "28");
      rect.setAttribute("rx", "14");
    }
    if (text) text.textContent = txt;
  }, []);

  // Frame rendering
  const renderFrame = useCallback(
    (now: number) => {
      const msgs = msgsRef.current;
      const ms = milestonesRef.current;
      const waits = waitsRef.current;
      const hot = [false, false, false];

      if (mglRef.current) {
        const children = mglRef.current.children;
        msgs.forEach((m, k) => {
          const el = children[k] as SVGGElement | undefined;
          if (!el) return;
          let x = (now - m.t0) / m.d;
          let show = now >= m.t0 && x < 1;
          let cl = `vz22-mg ${m.dir ? "rp" + (m.nf ? " nf" : "") : "rq"}`;
          let txt = m.label;
          let mark = "!";

          if (m.st === "lost" && x > DX) {
            if (now < m.t0 + m.d * DX + 1400) {
              x = DX;
              show = true;
              cl += " dead";
              mark = "✕";
            } else {
              show = false;
            }
          }

          if (m.garble && x >= 1 && now < m.t0 + m.d + 1100) {
            x = 0.86;
            show = true;
            cl += " bad";
            txt = garbleString(m.label);
            mark = "?";
          }

          if (k === selectedMsgRef.current) cl += " sel";

          if (show) {
            const u = Math.min(x, 1);
            const px = m.dir ? XS[2] - (XS[2] - XS[0]) * u : XS[0] + (XS[2] - XS[0]) * u;
            const f = m.dir ? 1 - u : u;

            el.setAttribute("transform", `translate(${px.toFixed(1)} ${CY + (m.dir ? LANE : -LANE)})`);
            el.setAttribute("class", cl);
            el.style.display = "block";

            const textEl = el.querySelector("text");
            if (textEl) textEl.textContent = txt;
            const bText = el.querySelector(".bdg text");
            if (bText) bText.textContent = mark;

            [0, 0.5, 1].forEach((p, j) => {
              if (Math.abs(f - p) < 0.06) hot[j] = true;
            });
          } else {
            el.setAttribute("class", "vz22-mg");
            el.style.display = "none";
          }
        });
      }

      // Router hot animation
      const rNode = document.getElementById("vz22-nr");
      if (rNode) {
        if (hot[1]) rNode.classList.add("hot");
        else rNode.classList.remove("hot");
      }

      // Bubbles
      updateBubble(0, now);
      updateBubble(2, now);

      // Timeout ring on client node
      if (wrRef.current) {
        let act = null as WaitTimer | null;
        waits.forEach((w) => {
          if (now >= w.t0 && now < (w.cut || w.t1)) act = w;
        });
        if (act) {
          wrRef.current.style.display = "block";
          wrRef.current.setAttribute("stroke-dasharray", `${RC.toFixed(1)}`);
          wrRef.current.setAttribute("stroke-dashoffset", `${(RC * (now - act.t0) / (act.t1 - act.t0)).toFixed(1)}`);
        } else {
          wrRef.current.style.display = "none";
        }
      }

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
      }

      // Log in-transit events
      msgs.forEach((m, k) => {
        const k0 = `dispatch-${k}-${m.tr}`;
        if (now >= m.t0 && !loggedRef.current.has(k0)) {
          loggedRef.current.add(k0);
          appendLog(m.dir ? `server → router: ${m.label}` : `client → router: ${m.label}`, m.dir ? "#34d399" : "#38bdf8");
        }
        const k1 = `arrival-${k}-${m.tr}`;
        if (now >= m.t0 + m.d && !loggedRef.current.has(k1)) {
          loggedRef.current.add(k1);
          if (m.st === "lost") {
            appendLog(`router: reply packet dropped (timeout countdown started)`, "#f87171");
          } else if (m.garble) {
            appendLog(`server: syntax mismatch (cannot decode Rules A message)`, "#f87171");
          } else {
            appendLog(m.dir ? `client: received reply (${m.label})` : `server: received ${m.label}`, "#7ee0a8");
          }
        }
      });

      // Completion stats
      if (now >= tEndRef.current && msgs.length) {
        setStats({
          sent: msgs.length,
          roundTrip: sameRules && !lossyReply ? "4.6s" : "Timeout",
          status: simStatus,
        });
      }

      updateHeader(now);
    },
    [appendLog, updateBubble, updateHeader, sameRules, lossyReply, simStatus]
  );

  // Reset to idle state
  const resetIdle = useCallback(
    (msg?: string) => {
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
      tokRef.current++;
      msgsRef.current = [];
      bubsRef.current = [];
      waitsRef.current = [];
      milestonesRef.current = [];
      msiRef.current = 0;
      tEndRef.current = 0;
      pausedRef.current = false;
      setPaused(false);

      if (b0Ref.current) b0Ref.current.style.display = "none";
      if (b2Ref.current) b2Ref.current.style.display = "none";
      if (wrRef.current) wrRef.current.style.display = "none";

      buildSvgElements();
      renderFrame(0);
      setSimStatus("Ready");
      setStatusKind("");
      loggedRef.current = new Set();
      setLogs([
        { id: `init-${Date.now()}-0`, at: "+0.00s", text: `Link ready: ${clientType === "stranger" ? "Unknown laptop" : "Studio laptop"} ↔ Web server`, color: "#7ee0a8" },
        { id: `init-${Date.now()}-1`, at: "+0.00s", text: msg || "Ready. Click Send Request to start simulation.", color: "#38bdf8" },
      ]);
    },
    [buildSvgElements, renderFrame, clientType]
  );

  // Start simulation
  const startSimulation = useCallback(() => {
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
    appendLog(`Browser sends HTTP request to ${SRV}`, "#38bdf8");

    const loop = () => {
      if (tokRef.current !== token) return;
      if (!pausedRef.current) {
        const now = clock.now() - t0Ref.current;
        renderFrame(now);
        if (now < tEndRef.current + 1500) {
          animFrameRef.current = clock.frame(loop);
        }
      }
    };
    animFrameRef.current = clock.frame(loop);
  }, [planSim, buildSvgElements, renderFrame, appendLog]);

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
          if (now < tEndRef.current + 1500) {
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

  return (
    <div className="vz22">
      {/* 1. Header with exit, stage breadcrumbs, and XP badge */}
      <StepTracker
        current="visualize"
        label={tracker.label}
        exitHref={tracker.exitHref}
        progressPct={40}
        xp={tracker.xp}
      />

      {/* 2. Main Two-Column Operations Console */}
      <div className="vz22-main">
        {/* Left Column: Stage & Canvas */}
        <section className="vz22-stage">
          <header className="vz22-top">
            <div className="vz22-title">
              <div className="vz22-kicker">
                <i></i>
                VISUALIZATION · TOPIC 2.2
              </div>
              <h1>A protocol conversation</h1>
            </div>
          </header>

          {/* Canvas Card */}
          <div className="vz22-canvas">
            {/* Toolbar Bar */}
            <div className="vz22-canvas-bar">
              <span className={`vz22-live ${statusKind} ${paused ? "paused" : ""}`}>
                <i></i>
                {paused ? "Paused" : simStatus}
              </span>

              <div className="vz22-tools">
                <button className="network-viz-secondary" type="button" onClick={() => resetIdle()} title="Reset">Reset</button>
                <button className="network-viz-primary" type="button" onClick={startSimulation}>Send</button>
              </div>

              <span className="vz22-rule-pill mono">
                {sameRules ? "RULES A + A" : "RULES A + B"} · GET {targetPage === "studio" ? "/studio.html" : "/old.html"}
              </span>
            </div>

            {/* Conversation Parameters Bar inside Main Diagram */}
            <div className="vz22-controlbar">
              <div className="vz22-cgrp">
                <span className="vz22-clbl">Server&rsquo;s Rules</span>
                <div className="vz22-chips">
                  <button
                    type="button"
                    className={`vz22-chip ${sameRules ? "on" : ""}`}
                    style={{ ["--c" as string]: "#34d399" }}
                    onClick={() => {
                      setSameRules(true);
                      setTipKey("same");
                      resetIdle("Both client and server use Rules A.");
                    }}
                  >
                    <i></i>Same rules
                  </button>
                  <button
                    type="button"
                    className={`vz22-chip ${!sameRules ? "on" : ""}`}
                    style={{ ["--c" as string]: "#f87171" }}
                    onClick={() => {
                      setSameRules(false);
                      setTipKey("diff");
                      resetIdle("Server now uses Rules B (protocol mismatch).");
                    }}
                  >
                    <i></i>Different rules
                  </button>
                </div>
              </div>

              <div className="vz22-cgrp">
                <span className="vz22-clbl">Requested Page</span>
                <div className="vz22-chips">
                  <button
                    type="button"
                    className={`vz22-chip ${targetPage === "studio" ? "on" : ""}`}
                    style={{ ["--c" as string]: "#38bdf8" }}
                    onClick={() => {
                      setTargetPage("studio");
                      setTipKey("same");
                      resetIdle("Requesting /studio.html (existing page).");
                    }}
                  >
                    <i></i>/studio.html (exists)
                  </button>
                  <button
                    type="button"
                    className={`vz22-chip ${targetPage === "old" ? "on" : ""}`}
                    style={{ ["--c" as string]: "#fbbf24" }}
                    onClick={() => {
                      setTargetPage("old");
                      setTipKey("nf");
                      resetIdle("Requesting /old.html (missing page).");
                    }}
                  >
                    <i></i>/old.html (missing)
                  </button>
                </div>
              </div>

              <div className="vz22-cgrp">
                <span className="vz22-clbl">First Reply</span>
                <div className="vz22-chips">
                  <button
                    type="button"
                    className={`vz22-chip ${!lossyReply ? "on" : ""}`}
                    style={{ ["--c" as string]: "#34d399" }}
                    onClick={() => {
                      setLossyReply(false);
                      setTipKey("same");
                      resetIdle("Every reply will arrive reliably.");
                    }}
                  >
                    <i></i>Arrives
                  </button>
                  <button
                    type="button"
                    className={`vz22-chip ${lossyReply ? "on" : ""}`}
                    style={{ ["--c" as string]: "#f87171" }}
                    onClick={() => {
                      setLossyReply(true);
                      setTipKey("lost");
                      resetIdle("First reply will be dropped to trigger timeout.");
                    }}
                  >
                    <i></i>Gets lost
                  </button>
                </div>
              </div>

              <div className="vz22-cgrp">
                <span className="vz22-clbl">Client</span>
                <div className="vz22-chips">
                  <button
                    type="button"
                    className={`vz22-chip ${clientType === "studio" ? "on" : ""}`}
                    style={{ ["--c" as string]: "#34d399" }}
                    onClick={() => {
                      setClientType("studio");
                      setTipKey("same");
                      resetIdle("Studio laptop (192.168.1.10) will ask.");
                    }}
                  >
                    <i></i>Studio laptop
                  </button>
                  <button
                    type="button"
                    className={`vz22-chip ${clientType === "stranger" ? "on" : ""}`}
                    style={{ ["--c" as string]: "#f87171" }}
                    onClick={() => {
                      setClientType("stranger");
                      setTipKey("stranger");
                      resetIdle("Unknown laptop (198.51.100.7) will ask.");
                    }}
                  >
                    <i></i>Unknown laptop
                  </button>
                </div>
              </div>
              <SpeedControl clock={clock} />
            </div>

            {/* SVG Network Canvas */}
            <div className="vz22-svg-wrap">
              <svg ref={svgRef} viewBox="0 0 960 270" className="vz22-svg">
                <defs>
                  <radialGradient id="vz22-aura-s" cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.55" />
                    <stop offset="50%" stopColor="#38bdf8" stopOpacity="0.22" />
                    <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
                  </radialGradient>
                  <radialGradient id="vz22-aura-r" cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor="#a78bfa" stopOpacity="0.6" />
                    <stop offset="50%" stopColor="#a78bfa" stopOpacity="0.25" />
                    <stop offset="100%" stopColor="#a78bfa" stopOpacity="0" />
                  </radialGradient>
                  <radialGradient id="vz22-aura-d" cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor="#10b981" stopOpacity="0.55" />
                    <stop offset="50%" stopColor="#10b981" stopOpacity="0.22" />
                    <stop offset="100%" stopColor="#10b981" stopOpacity="0" />
                  </radialGradient>
                  <linearGradient id="vz22-tile" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stopColor="#ffffff" />
                    <stop offset="1" stopColor="#f1f5ff" />
                  </linearGradient>
                  <linearGradient id="vz22-sheen" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stopColor="#ffffff" stopOpacity=".35" />
                    <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
                  </linearGradient>
                  <filter id="vz22-shadow" x="-30%" y="-30%" width="160%" height="160%">
                    <feDropShadow dx="0" dy="8" stdDeviation="8" floodColor="#1e3a8a" floodOpacity=".18" />
                  </filter>
                </defs>

                {/* Lane Labels */}
                <text className="vz22-lane-lbl" x="295" y="88" textAnchor="middle">REQUEST →</text>
                <text className="vz22-lane-lbl" x="665" y="88" textAnchor="middle">REQUEST →</text>
                <text className="vz22-lane-lbl" x="295" y="198" textAnchor="middle">← REPLY</text>
                <text className="vz22-lane-lbl" x="665" y="198" textAnchor="middle">← REPLY</text>

                {/* Forward & Return Paths */}
                <g>
                  <path className="vz22-ln" d="M110 118 H850" />
                  <path className="vz22-ln rev" d="M110 162 H850" />
                  <line className="vz22-ln main" x1="110" y1="140" x2="850" y2="140" />
                </g>

                {/* Dynamic Packets Layer */}
                <g ref={mglRef}></g>

                {/* Client Node (Studio laptop / Unknown laptop) */}
                <g id="vz22-ns" transform="translate(110 140)" className={`vz22-node ${clientType === "stranger" ? "odd" : ""}`}>
                  <circle r="88" fill="url(#vz22-aura-s)" />
                  <circle r="52" fill="none" stroke="rgba(56,189,248,0.3)" strokeDasharray="3 7" className="vz22-spin" />
                  <circle r="42" fill="none" stroke="#38bdf8" strokeWidth="2.4" className="ring">
                    <animate attributeName="r" values="42;74" dur="2.4s" repeatCount="indefinite" />
                    <animate attributeName="opacity" values="0.75;0" dur="2.4s" repeatCount="indefinite" />
                  </circle>
                  <rect x="-38" y="-38" width="76" height="76" rx="22" fill="url(#vz22-tile)" stroke={clientType === "stranger" ? "#ef4444" : "#38bdf8"} strokeWidth="1.8" filter="url(#vz22-shadow)" className="body-tile" />
                  <rect x="-38" y="-38" width="76" height="38" rx="22" fill="url(#vz22-sheen)" />
                  <g transform="translate(-16 -16) scale(1.3)">
                    <path d="M4 4h16v11H4zM2 19h20l-2-4H4z" fill="none" stroke={clientType === "stranger" ? "#dc2626" : "#0284c7"} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                  </g>
                  <g transform="translate(0 56)">
                    <rect x="-54" y="-12" width="108" height="34" rx="10" fill="#fff" stroke="#dbe3f5" />
                    <text y="2" textAnchor="middle" fontSize={13} fontWeight={700} fill="#12224f">
                      {clientType === "stranger" ? "Unknown laptop" : "Studio laptop"}
                    </text>
                    <text y="15" textAnchor="middle" fontSize={10} fill={clientType === "stranger" ? "#dc2626" : "#64748b"} fontFamily="Monaco, monospace">
                      {IPS[clientType]}
                    </text>
                  </g>
                  <g transform="translate(0 92)">
                    <rect x="-34" y="-10" width="68" height="20" rx="10" fill="#e8f5ff" stroke="#36b8f7" strokeWidth="1.5" />
                    <text y="3.5" textAnchor="middle" fontSize={11} fontWeight={400} fill="#0b6fa8" fontFamily="Monaco, monospace">Rules A</text>
                  </g>
                </g>

                {/* Router Node */}
                <g id="vz22-nr" transform="translate(480 140)" className="vz22-node">
                  <circle r="88" fill="url(#vz22-aura-r)" />
                  <circle r="52" fill="none" stroke="rgba(167,139,250,0.35)" strokeDasharray="3 7" className="vz22-spin" />
                  <circle r="42" fill="none" stroke="#a78bfa" strokeWidth="2.4" className="ring">
                    <animate attributeName="r" values="42;74" dur="2.6s" begin="0.4s" repeatCount="indefinite" />
                    <animate attributeName="opacity" values="0.75;0" dur="2.6s" begin="0.4s" repeatCount="indefinite" />
                  </circle>
                  <rect x="-38" y="-38" width="76" height="76" rx="22" fill="url(#vz22-tile)" stroke="#a78bfa" strokeWidth="1.8" filter="url(#vz22-shadow)" />
                  <rect x="-38" y="-38" width="76" height="38" rx="22" fill="url(#vz22-sheen)" />
                  <g transform="translate(-16 -16) scale(1.3)">
                    <circle cx="12" cy="12" r="4" fill="none" stroke="#8b5cf6" strokeWidth="1.8" />
                    <path d="M12 4v-2M10 3l2 -2 2 2M12 20v2M10 21l2 2 2 -2M4 12h-2M3 10l-2 2 2 2M20 12h2M21 10l2 2 -2 2" stroke="#8b5cf6" strokeWidth="1.6" strokeLinecap="round" />
                  </g>
                  <g transform="translate(0 56)">
                    <rect x="-44" y="-12" width="88" height="34" rx="10" fill="#fff" stroke="#dbe3f5" />
                    <text y="2" textAnchor="middle" fontSize={13} fontWeight={700} fill="#12224f">Router</text>
                    <text y="15" textAnchor="middle" fontSize={10} fill="#64748b" fontFamily="Monaco, monospace">only carries it</text>
                  </g>
                </g>

                {/* Server Node */}
                <g id="vz22-nd" transform="translate(850 140)" className="vz22-node">
                  <circle r="88" fill="url(#vz22-aura-d)" />
                  <circle r="52" fill="none" stroke="rgba(16,185,129,0.35)" strokeDasharray="3 7" className="vz22-spin" />
                  <circle r="42" fill="none" stroke="#10b981" strokeWidth="2.4" className="ring">
                    <animate attributeName="r" values="42;74" dur="2.4s" begin="1.2s" repeatCount="indefinite" />
                    <animate attributeName="opacity" values="0.75;0" dur="2.4s" begin="1.2s" repeatCount="indefinite" />
                  </circle>
                  <rect x="-38" y="-38" width="76" height="76" rx="22" fill="url(#vz22-tile)" stroke="#10b981" strokeWidth="1.8" filter="url(#vz22-shadow)" />
                  <rect x="-38" y="-38" width="76" height="38" rx="22" fill="url(#vz22-sheen)" />
                  <g transform="translate(-14 -16) scale(1.2)">
                    <rect x="0" y="0" width="24" height="7" rx="2" fill="none" stroke="#059669" strokeWidth="1.6" />
                    <rect x="0" y="10" width="24" height="7" rx="2" fill="none" stroke="#059669" strokeWidth="1.6" />
                    <rect x="0" y="20" width="24" height="7" rx="2" fill="none" stroke="#059669" strokeWidth="1.6" />
                  </g>
                  <g transform="translate(0 56)">
                    <rect x="-48" y="-12" width="96" height="34" rx="10" fill="#fff" stroke="#dbe3f5" />
                    <text y="2" textAnchor="middle" fontSize={13} fontWeight={700} fill="#12224f">Web server</text>
                    <text y="15" textAnchor="middle" fontSize={10} fill="#64748b" fontFamily="Monaco, monospace">{SRV}</text>
                  </g>
                  <g transform="translate(0 92)">
                    <rect x="-34" y="-10" width="68" height="20" rx="10" fill={sameRules ? "#e5fbf4" : "#fff0f0"} stroke={sameRules ? "#4cdbb0" : "#ed626b"} strokeWidth="1.5" />
                    <text y="3.5" textAnchor="middle" fontSize={11} fontWeight={400} fill={sameRules ? "#07855f" : "#c83d48"} fontFamily="Monaco, monospace">
                      {sameRules ? "Rules A" : "Rules B"}
                    </text>
                  </g>
                </g>

                {/* Circular Timeout Countdown Ring around client node */}
                <circle ref={wrRef} className="vz22-wring" cx="110" cy="140" r="50" transform="rotate(-90 110 140)" />

                {/* Speech bubbles */}
                <g ref={b0Ref} className="vz22-bub info" style={{ display: "none" }}>
                  <rect y="-14" height="28" rx="14" />
                  <text y="1"></text>
                </g>
                <g ref={b2Ref} className="vz22-bub info" style={{ display: "none" }}>
                  <rect y="-14" height="28" rx="14" />
                  <text y="1"></text>
                </g>
              </svg>
            </div>

            {/* 5-Milestone Stepper under canvas */}
            <ol className="vz22-steps">
              {MILESTONES.map((m, i) => {
                const isDone = doneMilestones[i];
                return (
                  <li key={m.id} className={isDone ? "done" : "todo"} title={m.desc}>
                    <span className="vz22-step-ic">
                      <Icon name={isDone ? "ic-check" : "ic-radar"} size={13} />
                    </span>
                    <div>
                      <b>{m.title}</b>
                    </div>
                    <div className="vz22-step-bar">
                      <i style={{ width: isDone ? "100%" : "0%" }}></i>
                    </div>
                  </li>
                );
              })}
            </ol>
          </div>
        </section>

        {/* Right Column: Console Cards (340px) */}
        <aside className="vz22-side">
          {/* Card 1: Message Inspector */}
          <div className="vz22-panel">
            <div className="vz22-ph">
              Message Inspector
              <span className="vz22-tag">MSG #{selectedMsg + 1}</span>
            </div>
            <dl className="vz22-fields">
              <div>
                <dt>From</dt>
                <dd><span className="mono">{inspectorInfo.from}</span></dd>
              </div>
              <div>
                <dt>To</dt>
                <dd><span className="mono">{inspectorInfo.to}</span></dd>
              </div>
              <div>
                <dt>Message</dt>
                <dd><span className="mono">{inspectorInfo.message}</span></dd>
              </div>
              <div>
                <dt>Protocol Rule</dt>
                <dd><span className="mono">{inspectorInfo.rule}</span></dd>
              </div>
              <div>
                <dt>Response Status</dt>
                <dd><span className="mono">{inspectorInfo.status}</span></dd>
              </div>
              <div>
                <dt>Readability</dt>
                <dd><em className={inspectorInfo.readableKind}>{inspectorInfo.readable}</em></dd>
              </div>
            </dl>
          </div>

          {/* Card 3: Live Protocol Log */}
          <div className="vz22-panel vz22-term">
            <div className="vz22-ph">
              Protocol Event Log
              <span className="vz22-live" style={{ width: "auto", minWidth: 0, padding: "2px 8px", fontSize: 11 }}>
                <i></i>live
              </span>
            </div>
            <div className="vz22-log mono" ref={logScrollRef}>
              {logs.map((l) => (
                <div key={l.id}>
                  <span className="at">{l.at}</span>
                  <span style={{ color: l.color }}>{l.text}</span>
                </div>
              ))}
            </div>
            <div className="vz22-stats mono">
              <div>Sent: <b>{stats.sent}</b></div>
              <div>RTT: <b>{stats.roundTrip}</b></div>
              <div>State: <b>{stats.status}</b></div>
            </div>
          </div>

          {/* Card 4: Bulb Note */}
          <div className="vz22-note">
            <Icon name="ic-bulb" size={16} style={{ stroke: "#d97706", flex: "none" }} />
            <p>{TIPS[tipKey]}</p>
          </div>
        </aside>
      </div>

      {/* 3. Footer Bar */}
      <footer className="vz22-foot">
        <Link href={stageHref({ id: topicId }, "concept")} className="btn vz22-back">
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

export default VisualizeScreen22;
