"use client";

import { SpeedControl, usePlaybackClock } from "../../shared/playbackSpeed";
import React, { useState, useEffect, useRef, useCallback } from "react";
import Link from "next/link";
import { stageHref } from "@/lib/learn";
import type { TopicScreenProps } from "@/components/courses/networking/shared/topicScreen";
import { Icon } from "@/components/Icon";
import { StepTracker } from "@/components/courses/networking/shared/StepTracker";
import { StageContinue } from "@/components/courses/networking/shared/StageContinue";
import "./visualize21.css";
import "../../visualize-actions.css";

const FILE_SIZE = 6000;
const HEADER_SIZE = 40;
const REAL_IP = "192.168.1.10";
const FAKE_IP = "10.99.99.99";
const DEST_IP = "203.0.113.25";
const SL = 2;
const XS = [100, 353.3, 606.7, 860];
const CY = 140;
const LN = [-50, -17, 17, 50];
const DX = 0.5;

const TIPS = {
  pay: "Each packet adds 40 bytes of header. Smaller packets mean more overhead, but a lost packet is cheaper to send again. About 1,460 bytes is the usual balance.",
  net: "Packets take different routes and times, so they can arrive out of order. Sequence numbers let the receiver put them back.",
  rec: "The receiver spots a gap in the sequence numbers and asks for just the missing packets, not the whole file.",
  forge: "The sender writes the From field, so it can be forged. An address in a header is a claim, not proof.",
};

const PHASES = [
  { n: 1, title: "Split & Number", desc: "6 KB cut into numbered packets with 40 B headers", icon: "ic-grid" },
  { n: 2, title: "Multi-hop Route", desc: "Traverses routers with multi-path jitter & loss", icon: "ic-radar" },
  { n: 3, title: "Reassemble & Recover", desc: "Receiver verifies sequence & recovers gaps", icon: "ic-check" },
];

interface SimEvent {
  p: number;
  rd: number;
  t0: number;
  d: number;
  t1: number;
  st: "ok" | "lost" | "bad";
}

interface Milestone {
  t: number;
  rd: number;
  miss: number[];
}

interface LogEntry {
  id: string;
  at: string;
  text: string;
  color: string;
}

function rng(seedVal: number) {
  let s = seedVal | 0;
  return function () {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function getPos(x: number, lane: number): [number, number] {
  const q = Math.min(x, 1) * 3;
  const sg = Math.min(Math.floor(q), 2);
  const f = q - sg;
  const px = XS[sg] + (XS[sg + 1] - XS[sg]) * f;
  const py = CY + LN[lane] * 4 * f * (1 - f);
  return [px, py];
}

export function VisualizeScreen21({ topicId, continueHref, tracker }: TopicScreenProps) {
  const clock = usePlaybackClock();
  const [payloadSize, setPayloadSize] = useState<number>(1460);
  const [lossRate, setLossRate] = useState<number>(0.15);
  const [corrRate, setCorrRate] = useState<number>(0.1);
  const [jitterRate, setJitterRate] = useState<number>(0.6);
  const [autoResend, setAutoResend] = useState<boolean>(false);
  const [forgedAddr, setForgedAddr] = useState<boolean>(false);
  const [selectedPkt, setSelectedPkt] = useState<number>(1);
  const [tipKey, setTipKey] = useState<keyof typeof TIPS>("pay");
  const [paused, setPaused] = useState<boolean>(false);
  const [activePhase, setActivePhase] = useState<number>(1);
  const [phaseProgress, setPhaseProgress] = useState<[number, number, number]>([1, 0, 0]);
  const [isComplete, setIsComplete] = useState<boolean>(false);

  const [simStatus, setSimStatus] = useState<string>("Ready");
  const [logs, setLogs] = useState<LogEntry[]>([
    { id: "init-1", at: "+0.00s", text: "Link ready: sender (10.99.99.99) ↔ receiver (203.0.113.25)", color: "#7ee0a8" },
    { id: "init-2", at: "+0.01s", text: "MTU 1500 B · 3 hops · routing table converged", color: "#38bdf8" },
    { id: "init-3", at: "+0.02s", text: "Ready. Select payload and click Send file.", color: "#f2b84b" },
  ]);

  const [stats, setStats] = useState<{ sent: number | string; overhead: string; resent: number | string; file: string }>({
    sent: Math.ceil(FILE_SIZE / 1460),
    overhead: "3.2%",
    resent: "–",
    file: "–",
  });

  const [headerInfo, setHeaderInfo] = useState<{
    from: string;
    isForged: boolean;
    to: string;
    ttl: number;
    protocol: string;
    sequence: string;
    checksum: string;
    isBadChecksum: boolean;
  }>({
    from: REAL_IP,
    isForged: false,
    to: DEST_IP,
    ttl: 64,
    protocol: "6 (TCP)",
    sequence: `1 of ${Math.ceil(FILE_SIZE / 1460)}`,
    checksum: "OK",
    isBadChecksum: false,
  });

  const totalPkts = Math.ceil(FILE_SIZE / payloadSize);
  const selectedPktRef = useRef<number>(1);
  selectedPktRef.current = selectedPkt;
  const forgedAddrRef = useRef<boolean>(false);
  forgedAddrRef.current = forgedAddr;
  const autoResendRef = useRef<boolean>(false);
  autoResendRef.current = autoResend;

  const eventsRef = useRef<SimEvent[]>([]);
  const milestonesRef = useRef<Milestone[]>([]);
  const msiRef = useRef<number>(0);
  const tEndRef = useRef<number>(0);
  const t0Ref = useRef<number>(0);
  const tokRef = useRef<number>(0);
  const seedRef = useRef<number>(1);
  const finRef = useRef<boolean>(false);
  const pausedRef = useRef<boolean>(false);
  const pauseTimeRef = useRef<number>(0);
  const animFrameRef = useRef<number | null>(null);
  const logScrollRef = useRef<HTMLDivElement>(null);
  const loggedEventsRef = useRef<Set<string>>(new Set());

  // SVG node refs
  const pklRef = useRef<SVGGElement | null>(null);
  const nacksRef = useRef<SVGGElement | null>(null);
  const bubRef = useRef<SVGGElement | null>(null);
  const bubTextRef = useRef<SVGTextElement | null>(null);
  const bubRectRef = useRef<SVGRectElement | null>(null);
  const nodeSRef = useRef<SVGGElement | null>(null);
  const node1Ref = useRef<SVGGElement | null>(null);
  const node2Ref = useRef<SVGGElement | null>(null);
  const nodeDRef = useRef<SVGGElement | null>(null);

  const [slotStatus, setSlotStatus] = useState<Record<number, "idle" | "ok" | "miss">>({});

  const appendLog = useCallback((text: string, color: string) => {
    const elapsed = t0Ref.current > 0 ? (clock.now() - t0Ref.current) / 1000 : 0;
    const at = `+${elapsed.toFixed(2)}s`;
    setLogs((prev) => {
      const next = [...prev, { id: `${Date.now()}-${Math.random()}`, at, text, color }];
      return next.slice(-25);
    });
  }, []);

  const plan = useCallback(
    (seed: number) => {
      const r = rng(seed);
      const n = Math.ceil(FILE_SIZE / payloadSize);
      const have: Record<number, number> = {};
      let t = 0;
      let rd = 0;
      let todo: number[] = [];
      const ev: SimEvent[] = [];
      const ms: Milestone[] = [];

      for (let i = 1; i <= n; i++) todo.push(i);

      while (todo.length && rd < 6) {
        const batch: SimEvent[] = todo.map((p, k) => ({
          p,
          rd,
          t0: t + k * 130 * SL,
          d: (700 + r() * jitterRate * 2200) * SL,
          t1: 0,
          st: "ok" as const,
        }));

        batch.forEach((e) => {
          if (r() < lossRate) e.st = "lost";
          else if (r() < corrRate) e.st = "bad";
        });

        if (rd === 0) {
          const okPkts = batch.filter((e) => e.st === "ok");
          if (lossRate > 0 && !batch.some((e) => e.st === "lost")) {
            if (okPkts.length) okPkts[Math.floor(r() * okPkts.length)].st = "lost";
          }
          if (corrRate > 0 && !batch.some((e) => e.st === "bad")) {
            const okPkts2 = batch.filter((e) => e.st === "ok");
            if (okPkts2.length > 1) okPkts2[Math.floor(r() * okPkts2.length)].st = "bad";
          }
        }

        let end = 0;
        batch.forEach((e) => {
          e.t1 = e.t0 + e.d;
          end = Math.max(end, e.t1);
          ev.push(e);
          if (e.st === "ok") have[e.p] = 1;
        });

        todo = [];
        for (let i = 1; i <= n; i++) {
          if (!have[i]) todo.push(i);
        }

        ms.push({ t: end, rd, miss: todo.slice() });
        if (!autoResend || !todo.length) break;

        t = end + 700 * SL;
        rd++;
      }

      eventsRef.current = ev;
      milestonesRef.current = ms;
      msiRef.current = 0;
      tEndRef.current = ms.length ? ms[ms.length - 1].t : 0;
    },
    [payloadSize, lossRate, corrRate, jitterRate, autoResend]
  );

  const updateHeader = useCallback(
    (now: number, pOverride?: number) => {
      const p = pOverride ?? selectedPktRef.current;
      const n = Math.ceil(FILE_SIZE / payloadSize);
      let targetEv: SimEvent | null = null;
      let ttl = 64;
      let cs = "OK";

      for (let k = 0; k < eventsRef.current.length; k++) {
        const ev = eventsRef.current[k];
        if (ev.p === p && ev.t0 <= now) targetEv = ev;
      }

      if (targetEv) {
        const x = (now - targetEv.t0) / targetEv.d;
        ttl = 64 - (x < 0.33 ? 0 : x < 0.66 ? 1 : 2);
        if (targetEv.st === "lost" && x > DX) ttl = 63;
        if (targetEv.st === "bad" && x >= 1) cs = "MISMATCH";
      }

      setHeaderInfo({
        from: forgedAddrRef.current ? FAKE_IP : REAL_IP,
        isForged: forgedAddrRef.current,
        to: DEST_IP,
        ttl,
        protocol: "6 (TCP)",
        sequence: `${p} of ${n}`,
        checksum: cs,
        isBadChecksum: cs !== "OK",
      });
    },
    [payloadSize]
  );

  const renderFrame = useCallback(
    (now: number) => {
      const n = Math.ceil(FILE_SIZE / payloadSize);
      const ev = eventsRef.current;
      const ms = milestonesRef.current;
      const have: Record<number, boolean> = {};
      const hot = [false, false, false, false];
      const gapT = ms.length ? ms[0].t : 1e12;

      // Animate packet markers in SVG
      if (pklRef.current) {
        const children = pklRef.current.children;
        ev.forEach((e, k) => {
          const el = children[k] as SVGGElement | undefined;
          if (!el) return;
          let x = (now - e.t0) / e.d;
          let show = now >= e.t0 && x < 1;
          let cl = "vz21-pkt-g" + (e.rd ? " rs" : "");
          let mark = "!";

          if (e.st === "lost" && x > DX) {
            if (now < e.t0 + e.d * DX + 700 * SL) {
              x = DX;
              show = true;
              cl += " dead";
              mark = "✕";
            } else {
              show = false;
            }
          }
          if (e.st === "bad" && x >= 1 && now < e.t1 + 450 * SL) {
            x = 1;
            show = true;
            cl += " bad";
          }
          if (e.p === selectedPktRef.current) cl += " sel";

          if (show) {
            const lane = k % 4;
            const q = getPos(x, lane);
            el.setAttribute("transform", `translate(${q[0].toFixed(1)} ${q[1].toFixed(1)})`);
            el.setAttribute("class", cl);
            el.style.display = "block";
            const bt = el.querySelector(".vz21-pkt-mark text");
            if (bt) bt.textContent = mark;

            [0, 1, 2, 3].forEach((j) => {
              if (Math.abs(x - j / 3) < 0.045) hot[j] = true;
            });
          } else {
            el.setAttribute("class", "vz21-pkt-g");
            el.style.display = "none";
          }

          if (e.st === "ok" && now >= e.t1) {
            have[e.p] = true;
          }
        });
      }

      // Hot router nodes
      if (nodeSRef.current) nodeSRef.current.setAttribute("class", `vz21-node s ${hot[0] ? "hot" : ""}`);
      if (node1Ref.current) node1Ref.current.setAttribute("class", `vz21-node r ${hot[1] ? "hot" : ""}`);
      if (node2Ref.current) node2Ref.current.setAttribute("class", `vz21-node r ${hot[2] ? "hot" : ""}`);
      if (nodeDRef.current) nodeDRef.current.setAttribute("class", `vz21-node d ${hot[3] ? "hot" : ""}`);

      // Receiver bubble - only show if there are still packets missing
      let mm: Milestone | null = null;
      const rec = autoResendRef.current;
      let missingCount = 0;
      for (let i = 1; i <= n; i++) {
        if (!have[i]) missingCount++;
      }

      if (missingCount > 0) {
        for (let k2 = 0; k2 < ms.length; k2++) {
          if (
            ms[k2].miss.length &&
            now >= ms[k2].t &&
            (!rec || now < ms[k2].t + 700 * SL || k2 === ms.length - 1)
          ) {
            mm = ms[k2];
          }
        }
      }

      if (mm && missingCount > 0 && bubRef.current && bubTextRef.current && bubRectRef.current) {
        const txt = autoResendRef.current
          ? mm === ms[ms.length - 1]
            ? "Still missing " + mm.miss.join(", ")
            : "Missing " + mm.miss.join(", ") + " · resend?"
          : "Gaps at " + mm.miss.join(", ");
        bubTextRef.current.textContent = txt;
        const w = Math.max(140, txt.length * 7.4 + 26);
        bubRectRef.current.setAttribute("x", `${-w / 2}`);
        bubRectRef.current.setAttribute("width", `${w}`);
        bubRef.current.setAttribute("transform", `translate(${Math.min(860, 960 - w / 2 - 8)} 62)`);
        bubRef.current.style.display = "block";
      } else if (bubRef.current) {
        bubRef.current.style.display = "none";
      }

      // Retransmission NACK markers
      if (nacksRef.current) {
        nacksRef.current.innerHTML = "";
        if (autoResendRef.current) {
          ms.forEach((m, k3) => {
            if (m.miss.length && k3 < ms.length - 1 && now >= m.t && now < m.t + 700 * SL) {
              const u = (now - m.t) / (700 * SL);
              const g = document.createElementNS("http://www.w3.org/2000/svg", "g");
              g.setAttribute("class", "vz21-nack");
              g.setAttribute("transform", `translate(${(860 - 760 * u).toFixed(1)} 34)`);
              g.style.display = "block";
              const rect = document.createElementNS("http://www.w3.org/2000/svg", "rect");
              rect.setAttribute("x", "-44");
              rect.setAttribute("y", "-11");
              rect.setAttribute("width", "88");
              rect.setAttribute("height", "22");
              rect.setAttribute("rx", "11");
              rect.setAttribute("fill", "#0b1430");
              rect.setAttribute("stroke", "#10b981");
              rect.setAttribute("stroke-width", "1.5");
              const text = document.createElementNS("http://www.w3.org/2000/svg", "text");
              text.setAttribute("text-anchor", "middle");
              text.setAttribute("dominant-baseline", "central");
              text.setAttribute("fill", "#7ee0a8");
              text.setAttribute("font-size", "10");
              text.setAttribute("font-family", "Monaco, monospace");
              text.setAttribute("font-weight", "700");
              text.textContent = `RESEND ${m.miss.length}`;
              g.appendChild(rect);
              g.appendChild(text);
              nacksRef.current?.appendChild(g);
            }
          });
        }
      }

      // Update slot state
      const newSlotMap: Record<number, "idle" | "ok" | "miss"> = {};
      for (let i = 1; i <= n; i++) {
        if (have[i]) newSlotMap[i] = "ok";
        else if (now >= gapT) newSlotMap[i] = "miss";
        else newSlotMap[i] = "idle";
      }
      setSlotStatus(newSlotMap);

      // Track individual packet hops in the terminal log
      ev.forEach((e) => {
        const keyDispatch = `dispatch-${e.rd}-${e.p}`;
        if (now >= e.t0 && !loggedEventsRef.current.has(keyDispatch)) {
          loggedEventsRef.current.add(keyDispatch);
          const roundText = e.rd > 0 ? ` (re-send)` : "";
          appendLog(`sender → r1: pkt #${e.p} sent${roundText}`, "#38bdf8");
        }

        const keyHop1 = `hop1-${e.rd}-${e.p}`;
        if (now >= e.t0 + e.d * 0.33 && !loggedEventsRef.current.has(keyHop1)) {
          loggedEventsRef.current.add(keyHop1);
          if (e.st === "lost") {
            appendLog(`r1: pkt #${e.p} dropped ✕ (packet loss)`, "#f87171");
          } else {
            appendLog(`r1 → r2: pkt #${e.p} routed (ttl 63)`, "#a78bfa");
          }
        }

        const keyHop2 = `hop2-${e.rd}-${e.p}`;
        if (now >= e.t1 && !loggedEventsRef.current.has(keyHop2)) {
          loggedEventsRef.current.add(keyHop2);
          if (e.st === "bad") {
            appendLog(`dest: pkt #${e.p} checksum MISMATCH ✗`, "#f87171");
          } else if (e.st === "ok") {
            appendLog(`dest: pkt #${e.p} delivered ✓ [ACK]`, "#7ee0a8");
          }
        }
      });

      // Phase progress calculation
      const totalTime = tEndRef.current || 1;
      const progressRatio = Math.min(1, now / totalTime);
      if (progressRatio < 0.2) {
        setActivePhase(1);
        setPhaseProgress([1, progressRatio * 5, 0]);
      } else if (progressRatio < 0.8) {
        setActivePhase(2);
        setPhaseProgress([1, 1, (progressRatio - 0.2) * 1.66]);
      } else {
        setActivePhase(3);
        setPhaseProgress([1, 1, 1]);
      }

      // Milestone messages & logs
      while (msiRef.current < ms.length && now >= ms[msiRef.current].t) {
        const m = ms[msiRef.current++];
        const last = msiRef.current === ms.length;
        const mi = m.miss.join(", ");

        if (!m.miss.length) {
          if (m.rd === 0) {
            appendLog(`Delivered: all ${n} packets arrived in sequence.`, "#7ee0a8");
            setSimStatus("Delivered");
          } else {
            appendLog(`Recovered: retransmitted packets ${mi || "all"} arrived successfully.`, "#7ee0a8");
            setSimStatus("Recovered");
          }
        } else if (!autoResend) {
          appendLog(`Gaps detected at [${mi}]. File incomplete without resending.`, "#f2c56b");
          setSimStatus("Missing Packets");
        } else if (last) {
          appendLog(`Incomplete: packets [${mi}] failed after retries.`, "#f87171");
          setSimStatus("Incomplete");
        } else {
          appendLog(`Gap at [${mi}]. Receiver dispatched NACK to sender.`, "#a78bfa");
          setSimStatus("Retransmitting");
        }
      }

      // Final stats on completion
      if (now >= tEndRef.current && ev.length && !finRef.current) {
        finRef.current = true;
        setIsComplete(true);
        const last = ms[ms.length - 1];
        const ov = Math.round(((HEADER_SIZE * n) / (FILE_SIZE + HEADER_SIZE * n)) * 1000) / 10;
        setStats({
          sent: ev.length,
          overhead: `${ov}%`,
          resent: ev.length - n,
          file: last.miss.length ? `Missing ${last.miss.length}` : "Complete",
        });
        setSimStatus(last.miss.length ? "File Incomplete" : "Complete");
        appendLog(`Simulation complete: ${ev.length} packets sent, overhead ${ov}%.`, "#38bdf8");
      }

      updateHeader(now);
    },
    [payloadSize, updateHeader, appendLog]
  );

  const buildSvgElements = useCallback(() => {
    if (!pklRef.current) return;
    pklRef.current.innerHTML = "";
    eventsRef.current.forEach((e) => {
      const g = document.createElementNS("http://www.w3.org/2000/svg", "g");
      g.setAttribute("class", "vz21-pkt-g");
      g.setAttribute("data-p", `${e.p}`);
      g.style.display = "none";

      const rect = document.createElementNS("http://www.w3.org/2000/svg", "rect");
      rect.setAttribute("x", "-17");
      rect.setAttribute("y", "-14");
      rect.setAttribute("width", "34");
      rect.setAttribute("height", "28");
      rect.setAttribute("rx", "8");
      rect.setAttribute("fill", "#fff");
      rect.setAttribute("stroke", "#3b82f6");
      rect.setAttribute("stroke-width", "1.8");
      rect.setAttribute("filter", "url(#vz21-shadow)");
      rect.setAttribute("data-p", `${e.p}`);

      const text = document.createElementNS("http://www.w3.org/2000/svg", "text");
      text.setAttribute("text-anchor", "middle");
      text.setAttribute("dominant-baseline", "central");
      text.setAttribute("font-family", "Monaco, monospace");
      text.setAttribute("font-weight", "700");
      text.setAttribute("font-size", "12");
      text.setAttribute("fill", "#1d4ed8");
      text.setAttribute("data-p", `${e.p}`);
      text.textContent = `${e.p}`;

      const bdg = document.createElementNS("http://www.w3.org/2000/svg", "g");
      bdg.setAttribute("class", "vz21-pkt-mark");
      bdg.setAttribute("transform", "translate(15 -13)");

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

      pklRef.current?.appendChild(g);
    });
  }, []);

  const startSimulation = useCallback(
    (freshSeed: boolean) => {
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
      const token = ++tokRef.current;
      if (freshSeed) seedRef.current = Math.floor(Math.random() * 1e6) + 1;
      finRef.current = false;
      pausedRef.current = false;
      setPaused(false);
      plan(seedRef.current);
      buildSvgElements();
      t0Ref.current = clock.now();

      const n = Math.ceil(FILE_SIZE / payloadSize);
      const ov = Math.round(((HEADER_SIZE * n) / (FILE_SIZE + HEADER_SIZE * n)) * 1000) / 10;
      setStats({
        sent: n,
        overhead: `${ov}%`,
        resent: "–",
        file: "–",
      });
      setSimStatus("Sending");
      loggedEventsRef.current = new Set();
      setLogs([
        { id: `start-${Date.now()}`, at: "+0.00s", text: `Sending file (${FILE_SIZE} B) in ${n} packets (${payloadSize} B payload).`, color: "#38bdf8" },
      ]);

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
    },
    [payloadSize, plan, buildSvgElements, renderFrame, appendLog]
  );

  const togglePause = useCallback(() => {
    if (!t0Ref.current) return;
    const next = !paused;
    setPaused(next);
    pausedRef.current = next;
    if (next) {
      pauseTimeRef.current = clock.now();
      setSimStatus("Paused");
    } else {
      const pauseDuration = clock.now() - pauseTimeRef.current;
      t0Ref.current += pauseDuration;
      setSimStatus("Live");
      const token = tokRef.current;
      const loop = () => {
        if (tokRef.current !== token || pausedRef.current) return;
        const now = clock.now() - t0Ref.current;
        renderFrame(now);
        if (now < tEndRef.current + 1500) {
          animFrameRef.current = clock.frame(loop);
        }
      };
      animFrameRef.current = clock.frame(loop);
    }
  }, [paused, renderFrame]);

  const resetIdle = useCallback(
    (msg?: string) => {
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
      tokRef.current++;
      eventsRef.current = [];
      milestonesRef.current = [];
      msiRef.current = 0;
      tEndRef.current = 0;
      finRef.current = false;
      pausedRef.current = false;
      setPaused(false);
      if (bubRef.current) bubRef.current.style.display = "none";
      buildSvgElements();
      renderFrame(0);

      const n = Math.ceil(FILE_SIZE / payloadSize);
      const ov = Math.round(((HEADER_SIZE * n) / (FILE_SIZE + HEADER_SIZE * n)) * 1000) / 10;
      setStats({
        sent: n,
        overhead: `${ov}%`,
        resent: "–",
        file: "–",
      });
      setSimStatus("Ready");
      loggedEventsRef.current = new Set();
      setLogs([
        { id: `init-${Date.now()}`, at: "+0.00s", text: msg || `Ready. Select payload and press Send file.`, color: "#7ee0a8" },
      ]);
    },
    [payloadSize, buildSvgElements, renderFrame, appendLog]
  );

  useEffect(() => {
    resetIdle();
    return () => {
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (logScrollRef.current) {
      logScrollRef.current.scrollTop = logScrollRef.current.scrollHeight;
    }
  }, [logs]);

  const handlePickPacket = (p: number) => {
    setSelectedPkt(p);
    selectedPktRef.current = p;
    const now = eventsRef.current.length && t0Ref.current > 0
      ? Math.min(clock.now() - t0Ref.current, tEndRef.current + 1500)
      : 0;
    updateHeader(now, p);
    if (pklRef.current) {
      const children = pklRef.current.children;
      eventsRef.current.forEach((e, k) => {
        const el = children[k] as SVGGElement | undefined;
        if (!el) return;
        const cl = el.getAttribute("class") || "";
        if (e.p === p) {
          if (!cl.includes("sel")) el.setAttribute("class", cl + " sel");
        } else {
          el.setAttribute("class", cl.replace(/\s*sel\b/g, ""));
        }
      });
    }
  };

  return (
    <div className="vz21">
      {/* 1. Header with exit, stage breadcrumbs, and XP badge */}
      <StepTracker
        current="visualize"
        label={tracker.label}
        exitHref={tracker.exitHref}
        progressPct={40}
        xp={tracker.xp}
      />

      {/* 2. Main Two-Column Layout */}
      <div className="vz21-main">
        {/* Left Column: Stage & Canvas */}
        <section className="vz21-stage">
          <header className="vz21-top">
            <div className="vz21-title">
              <div className="vz21-kicker">
                <i />
                Visualization · Topic 2.1
              </div>
              <h1>Send a file as packets</h1>
              <p>
                A 6 KB file is cut into numbered packets and routed across hops. Adjust parameters and watch how the receiver reconstructs the file.
              </p>
            </div>
          </header>

          {/* Canvas Card */}
          <div className="vz21-canvas">
            {/* Toolbar Bar */}
            <div className="vz21-canvas-bar">
              <span className="network-ready">
                <i />
                {paused ? "Paused" : simStatus}
              </span>

              <span className="vz21-count mono">
                6 KB · {totalPkts} pkts
              </span>
              {/* Simulation Control Buttons */}
              <div className="vz21-ctrl">
                <button className="network-viz-secondary"
                  type="button"
                 
                  onClick={() => (eventsRef.current.length ? startSimulation(false) : startSimulation(true))}
                  aria-label="Replay"
                  title="Replay"
                >Replay</button>
                <button className="network-viz-primary" type="button" onClick={() => startSimulation(true)}>Send</button>
              </div>
            </div>

            <div className="vz21-options">
              {/* Segmented Payload Controls */}
              <div className="vz21-seg" role="radiogroup" aria-label="Payload size">
                {[
                  { size: 500, label: "500 B", color: "#38bdf8" },
                  { size: 1000, label: "1,000 B", color: "#a78bfa" },
                  { size: 1460, label: "1,460 B", color: "#fbbf24" },
                ].map((x) => (
                  <button
                    key={x.size}
                    type="button"
                    className={payloadSize === x.size ? "on" : ""}
                    style={{ ["--c" as string]: x.color }}
                    onClick={() => {
                      setPayloadSize(x.size);
                      setTipKey("pay");
                      resetIdle(`Payload size set to ${x.size} B (${Math.ceil(FILE_SIZE / x.size)} packets).`);
                    }}
                  >
                    <i />
                    {x.label}
                  </button>
                ))}
              </div>
              <SpeedControl clock={clock} />
            </div>

            {/* SVG Network Canvas */}
            <div className="vz21-svg-wrap">
              <svg
                viewBox="0 0 960 250"
                className="vz21-svg"
                role="img"
                aria-label="Packets travelling through network"
                onClick={(e) => {
                  const target = e.target as HTMLElement | SVGElement;
                  const pElem = target.closest("[data-p]");
                  if (pElem) {
                    const p = Number((pElem as HTMLElement).dataset.p);
                    if (p) handlePickPacket(p);
                  }
                }}
              >
                <defs>
                  {/* Glowing node auras matching 1.1 */}
                  <radialGradient id="vz21-aura-s" cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.55" />
                    <stop offset="50%" stopColor="#38bdf8" stopOpacity="0.22" />
                    <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
                  </radialGradient>
                  <radialGradient id="vz21-aura-r" cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor="#a78bfa" stopOpacity="0.6" />
                    <stop offset="50%" stopColor="#a78bfa" stopOpacity="0.25" />
                    <stop offset="100%" stopColor="#a78bfa" stopOpacity="0" />
                  </radialGradient>
                  <radialGradient id="vz21-aura-d" cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor="#10b981" stopOpacity="0.55" />
                    <stop offset="50%" stopColor="#10b981" stopOpacity="0.22" />
                    <stop offset="100%" stopColor="#10b981" stopOpacity="0" />
                  </radialGradient>
                  <linearGradient id="vz21-tile" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stopColor="#ffffff" />
                    <stop offset="1" stopColor="#f1f5ff" />
                  </linearGradient>
                  <linearGradient id="vz21-sheen" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stopColor="#ffffff" stopOpacity=".35" />
                    <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
                  </linearGradient>
                  <radialGradient id="vz21-hubg" cx="35%" cy="30%" r="80%">
                    <stop offset="0" stopColor="#c4b5fd" />
                    <stop offset=".5" stopColor="#8b5cf6" />
                    <stop offset="1" stopColor="#6d28d9" />
                  </radialGradient>
                  <filter id="vz21-shadow" x="-30%" y="-30%" width="160%" height="160%">
                    <feDropShadow dx="0" dy="8" stdDeviation="8" floodColor="#1e3a8a" floodOpacity=".18" />
                  </filter>
                </defs>

                {/* Return NACK resending path (static, clean line) */}
                <path d="M860 100V34H100V100" className="vz21-ret" />
                <text x="480" y="24" className="vz21-rtl">
                  REQUEST TO RESEND TRAVELS BACK
                </text>

                {/* Multi-path routed packet sending lanes (darkened and moving like Networking_2_1_viz.html) */}
                <g>
                  {/* Segment 1: Sender -> Router 1 */}
                  <path d="M100 140 Q226.7 40 353.3 140" className="vz21-track" />
                  <path d="M100 140 Q226.7 40 353.3 140" className="vz21-ln outer" />
                  <path d="M100 140 Q226.7 106 353.3 140" className="vz21-track" />
                  <path d="M100 140 Q226.7 106 353.3 140" className="vz21-ln" />
                  <line x1="100" y1="140" x2="353.3" y2="140" className="vz21-ln main" />
                  <path d="M100 140 Q226.7 174 353.3 140" className="vz21-track" />
                  <path d="M100 140 Q226.7 174 353.3 140" className="vz21-ln" />
                  <path d="M100 140 Q226.7 240 353.3 140" className="vz21-track" />
                  <path d="M100 140 Q226.7 240 353.3 140" className="vz21-ln outer" />

                  {/* Segment 2: Router 1 -> Router 2 */}
                  <path d="M353.3 140 Q480 40 606.7 140" className="vz21-track" />
                  <path d="M353.3 140 Q480 40 606.7 140" className="vz21-ln outer" />
                  <path d="M353.3 140 Q480 106 606.7 140" className="vz21-track" />
                  <path d="M353.3 140 Q480 106 606.7 140" className="vz21-ln" />
                  <line x1="353.3" y1="140" x2="606.7" y2="140" className="vz21-ln main" />
                  <path d="M353.3 140 Q480 174 606.7 140" className="vz21-track" />
                  <path d="M353.3 140 Q480 174 606.7 140" className="vz21-ln" />
                  <path d="M353.3 140 Q480 240 606.7 140" className="vz21-track" />
                  <path d="M353.3 140 Q480 240 606.7 140" className="vz21-ln outer" />

                  {/* Segment 3: Router 2 -> Receiver */}
                  <path d="M606.7 140 Q733.3 40 860 140" className="vz21-track" />
                  <path d="M606.7 140 Q733.3 40 860 140" className="vz21-ln outer" />
                  <path d="M606.7 140 Q733.3 106 860 140" className="vz21-track" />
                  <path d="M606.7 140 Q733.3 106 860 140" className="vz21-ln" />
                  <line x1="606.7" y1="140" x2="860" y2="140" className="vz21-ln main" />
                  <path d="M606.7 140 Q733.3 174 860 140" className="vz21-track" />
                  <path d="M606.7 140 Q733.3 174 860 140" className="vz21-ln" />
                  <path d="M606.7 140 Q733.3 240 860 140" className="vz21-track" />
                  <path d="M606.7 140 Q733.3 240 860 140" className="vz21-ln outer" />
                </g>

                {/* Dynamic animated packets layer */}
                <g id="vz21-pkl" ref={pklRef} />

                {/* Retransmission request layer */}
                <g id="vz21-nacks" ref={nacksRef} />

                {/* Sender Node with glowing aura & pulsing ring like 1.1 */}
                <g id="vz21-ns" ref={nodeSRef} transform="translate(100 140)">
                  {/* Glowing background aura disk */}
                  <circle r="92" fill="url(#vz21-aura-s)" />
                  {/* Orbiting dashed ring */}
                  <circle r="54" fill="none" stroke="rgba(56,189,248,0.3)" strokeDasharray="3 7" className="vz21-spin" />
                  {/* Pulsing expanding aura wave */}
                  <circle r="42" fill="none" stroke="#38bdf8" strokeWidth="2.4">
                    <animate attributeName="r" values="42;78" dur="2.4s" repeatCount="indefinite" />
                    <animate attributeName="opacity" values="0.75;0" dur="2.4s" repeatCount="indefinite" />
                  </circle>
                  <rect x="-38" y="-38" width="76" height="76" rx="22" fill="url(#vz21-tile)" stroke="#38bdf8" strokeOpacity="0.8" strokeWidth="1.8" filter="url(#vz21-shadow)" />
                  <rect x="-38" y="-38" width="76" height="38" rx="22" fill="url(#vz21-sheen)" />
                  <g transform="translate(-16 -16) scale(1.3)">
                    <path d="M4 4h16v11H4zM2 19h20l-2-4H4z" fill="none" stroke="#0284c7" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                  </g>
                  <g transform="translate(0 58)">
                    <rect x="-48" y="-12" width="96" height="34" rx="10" fill="#fff" stroke="#dbe3f5" />
                    <text y="2" textAnchor="middle" fontSize={13} fontWeight={700} fill="#12224f">Sender</text>
                    <text y="15" textAnchor="middle" fontSize={10} fill={forgedAddr ? "#dc2626" : "#64748b"} fontFamily="Monaco, monospace">
                      {forgedAddr ? FAKE_IP : REAL_IP}
                    </text>
                  </g>
                </g>

                {/* Router 1 Node with glowing aura, antenna arcs & pulsing ring like 1.1 */}
                <g id="vz21-n1" ref={node1Ref} transform="translate(353.3 140)">
                  {/* Glowing background aura disk */}
                  <circle r="92" fill="url(#vz21-aura-r)" />
                  {/* Orbiting dashed ring */}
                  <circle r="54" fill="none" stroke="rgba(167,139,250,0.35)" strokeDasharray="3 7" className="vz21-spin" />
                  {/* Pulsing expanding aura wave */}
                  <circle r="42" fill="none" stroke="#a78bfa" strokeWidth="2.4">
                    <animate attributeName="r" values="42;78" dur="2.6s" begin="0.4s" repeatCount="indefinite" />
                    <animate attributeName="opacity" values="0.75;0" dur="2.6s" begin="0.4s" repeatCount="indefinite" />
                  </circle>
                  {/* Twinkling Wi-Fi arcs on top of the router like 1.1 */}
                  {/*  {[16, 26, 36].map((r, i) => (
                    <path
                      key={r}
                      d={`M${-r},${-42 - r * 0.12} A${r},${r} 0 0 1 ${r},${-42 - r * 0.12}`}
                      fill="none"
                      stroke="#8b5cf6"
                      strokeWidth={2}
                      strokeLinecap="round"
                      opacity={0.9 - i * 0.25}
                      className="vz-twinkle"
                      style={{ animationDelay: `${i * 0.25}s` }}
                    />
                  ))} */}
                  <rect x="-38" y="-38" width="76" height="76" rx="22" fill="url(#vz21-tile)" stroke="#a78bfa" strokeOpacity="0.8" strokeWidth="1.8" filter="url(#vz21-shadow)" />
                  <rect x="-38" y="-38" width="76" height="38" rx="22" fill="url(#vz21-sheen)" />
                  <circle cx="0" cy="0" r="16" fill="url(#vz21-hubg)" filter="url(#vz21-shadow)" />
                  <path d="M0 -5v-6M-3 -8l3 -3 3 3M0 5v6M-3 8l3 3 3 -3M-5 0h-6M-8 -3l-3 3 3 3M5 0h6M8 -3l3 3 -3 3" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" />
                  <g transform="translate(0 58)">
                    <rect x="-44" y="-12" width="88" height="34" rx="10" fill="#fff" stroke="#dbe3f5" />
                    <text y="2" textAnchor="middle" fontSize={13} fontWeight={700} fill="#12224f">Router 1</text>{/* 
                    <text y="15" textAnchor="middle" fontSize={10} fill="#64748b" fontFamily="Monaco, monospace">hop 1</text> */}
                  </g>
                </g>

                {/* Router 2 Node with glowing aura, antenna arcs & pulsing ring like 1.1 */}
                <g id="vz21-n2" ref={node2Ref} transform="translate(606.7 140)">
                  {/* Glowing background aura disk */}
                  <circle r="92" fill="url(#vz21-aura-r)" />
                  {/* Orbiting dashed ring */}
                  <circle r="54" fill="none" stroke="rgba(167,139,250,0.35)" strokeDasharray="3 7" className="vz21-spin" />
                  {/* Pulsing expanding aura wave */}
                  <circle r="42" fill="none" stroke="#a78bfa" strokeWidth="2.4">
                    <animate attributeName="r" values="42;78" dur="2.6s" begin="0.8s" repeatCount="indefinite" />
                    <animate attributeName="opacity" values="0.75;0" dur="2.6s" begin="0.8s" repeatCount="indefinite" />
                  </circle>
                  {/* Twinkling Wi-Fi arcs on top of the router like 1.1 */}
                  {/* {[16, 26, 36].map((r, i) => (
                    <path
                      key={r}
                      d={`M${-r},${-42 - r * 0.12} A${r},${r} 0 0 1 ${r},${-42 - r * 0.12}`}
                      fill="none"
                      stroke="#8b5cf6"
                      strokeWidth={2}
                      strokeLinecap="round"
                      opacity={0.9 - i * 0.25}
                      className="vz-twinkle"
                      style={{ animationDelay: `${i * 0.25}s` }}
                    />
                  ))} */}
                  <rect x="-38" y="-38" width="76" height="76" rx="22" fill="url(#vz21-tile)" stroke="#a78bfa" strokeOpacity="0.8" strokeWidth="1.8" filter="url(#vz21-shadow)" />
                  <rect x="-38" y="-38" width="76" height="38" rx="22" fill="url(#vz21-sheen)" />
                  <circle cx="0" cy="0" r="16" fill="url(#vz21-hubg)" filter="url(#vz21-shadow)" />
                  <path d="M0 -5v-6M-3 -8l3 -3 3 3M0 5v6M-3 8l3 3 3 -3M-5 0h-6M-8 -3l-3 3 3 3M5 0h6M8 -3l3 3 -3 3" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" />
                  <g transform="translate(0 58)">
                    <rect x="-44" y="-12" width="88" height="34" rx="10" fill="#fff" stroke="#dbe3f5" />
                    <text y="2" textAnchor="middle" fontSize={13} fontWeight={700} fill="#12224f">Router 2</text>{/* 
                    <text y="15" textAnchor="middle" fontSize={10} fill="#64748b" fontFamily="Monaco, monospace">hop 2</text> */}
                  </g>
                </g>

                {/* Receiver Node with glowing aura & pulsing ring like 1.1 */}
                <g id="vz21-nd" ref={nodeDRef} transform="translate(860 140)">
                  {/* Glowing background aura disk */}
                  <circle r="92" fill="url(#vz21-aura-d)" />
                  {/* Orbiting dashed ring */}
                  <circle r="54" fill="none" stroke="rgba(16,185,129,0.35)" strokeDasharray="3 7" className="vz21-spin" />
                  {/* Pulsing expanding aura wave */}
                  <circle r="42" fill="none" stroke="#10b981" strokeWidth="2.4">
                    <animate attributeName="r" values="42;78" dur="2.4s" begin="1.2s" repeatCount="indefinite" />
                    <animate attributeName="opacity" values="0.75;0" dur="2.4s" begin="1.2s" repeatCount="indefinite" />
                  </circle>
                  <rect x="-38" y="-38" width="76" height="76" rx="22" fill="url(#vz21-tile)" stroke="#10b981" strokeOpacity="0.8" strokeWidth="1.8" filter="url(#vz21-shadow)" />
                  <rect x="-38" y="-38" width="76" height="38" rx="22" fill="url(#vz21-sheen)" />
                  <g transform="translate(-14 -16) scale(1.2)">
                    <rect x="0" y="0" width="24" height="7" rx="2" fill="none" stroke="#059669" strokeWidth="1.6" />
                    <rect x="0" y="10" width="24" height="7" rx="2" fill="none" stroke="#059669" strokeWidth="1.6" />
                    <rect x="0" y="20" width="24" height="7" rx="2" fill="none" stroke="#059669" strokeWidth="1.6" />
                  </g>
                  <g transform="translate(0 58)">
                    <rect x="-48" y="-12" width="96" height="34" rx="10" fill="#fff" stroke="#dbe3f5" />
                    <text y="2" textAnchor="middle" fontSize={13} fontWeight={700} fill="#12224f">Receiver</text>
                    <text y="15" textAnchor="middle" fontSize={10} fill="#64748b" fontFamily="Monaco, monospace">{DEST_IP}</text>
                  </g>
                </g>

                {/* Missing packets bubble */}
                <g ref={bubRef} style={{ display: "none" }}>
                  <rect ref={bubRectRef} x="-70" y="-13" width="140" height="26" rx="13" fill="#fef2f2" stroke="#ef4444" strokeWidth="1.5" filter="url(#vz21-shadow)" />
                  <text ref={bubTextRef} textAnchor="middle" dominantBaseline="central" fill="#b91c1c" fontSize={11.5} fontFamily="Monaco, monospace" fontWeight={400} />
                </g>
              </svg>
            </div>

            {/* Reconstruction Tray at bottom of canvas */}
            <div className="vz21-tray">
              <span className="vz21-tray-label">Receiver · Reconstructed File</span>
              <div className="vz21-slots">
                {Array.from({ length: totalPkts }, (_, i) => i + 1).map((p) => {
                  const status = slotStatus[p] || "idle";
                  const isSelected = p === selectedPkt;
                  return (
                    <button
                      key={p}
                      type="button"
                      className={`vz21-sq ${status === "ok" ? "ok" : status === "miss" ? "miss" : ""} ${isSelected ? "sel" : ""}`}
                      onClick={() => handlePickPacket(p)}
                      title={`Inspect packet #${p}`}
                    >
                      {p}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Stepper under canvas */}
          <ol className="vz21-steps">
            {PHASES.map((h, i) => {
              const state = i + 1 < activePhase ? "done" : i + 1 === activePhase ? "active" : "todo";
              return (
                <li key={h.n} className={state}>
                  <span className="vz21-step-ic">
                    <Icon name={state === "done" ? "ic-check" : h.icon} size={14} />
                  </span>
                  <div>
                    <b>{h.n}. {h.title}</b>
                    <span>{h.desc}</span>
                  </div>
                  <div className="vz21-step-bar">
                    <i style={{ width: `${state === "done" ? 100 : Math.round(phaseProgress[i] * 100)}%` }} />
                  </div>
                </li>
              );
            })}
          </ol>
        </section>

        {/* Right Side Panel (340px) */}
        <aside className="vz21-side">
          {/* Card 1: Network Simulator Controls */}
          <div className="vz21-panel">
            <div className="vz21-ph">
              Simulation controls
              <span className="vz21-tag">params</span>
            </div>

            <div className="vz21-ctrl-row">
              <div className="vz21-ctrl-header">
                <span>Packet Loss</span>
                <span>{Math.round(lossRate * 100)}%</span>
              </div>
              <input
                type="range"
                className="vz21-range"
                min={0}
                max={40}
                step={5}
                value={Math.round(lossRate * 100)}
                onChange={(e) => {
                  setLossRate(Number(e.target.value) / 100);
                  setTipKey("net");
                  resetIdle();
                }}
              />
            </div>

            <div className="vz21-ctrl-row">
              <div className="vz21-ctrl-header">
                <span>Corruption</span>
                <span>{Math.round(corrRate * 100)}%</span>
              </div>
              <input
                type="range"
                className="vz21-range"
                min={0}
                max={30}
                step={5}
                value={Math.round(corrRate * 100)}
                onChange={(e) => {
                  setCorrRate(Number(e.target.value) / 100);
                  setTipKey("net");
                  resetIdle();
                }}
              />
            </div>

            <div className="vz21-ctrl-row">
              <div className="vz21-ctrl-header">
                <span>ROUTE DIFFERENCES</span>
                <span>{Math.round(jitterRate * 100)}%</span>
              </div>
              <input
                type="range"
                className="vz21-range"
                min={0}
                max={100}
                step={10}
                value={Math.round(jitterRate * 100)}
                onChange={(e) => {
                  setJitterRate(Number(e.target.value) / 100);
                  setTipKey("net");
                  resetIdle();
                }}
              />
            </div>

            {/* Toggle Toggles for Resend & From Address */}
            <div className="vz21-toggle-grid">
              <div className="vz21-toggle-box">
                <label>Auto-Resend</label>
                <div className="vz21-mini-seg">
                  <button
                    type="button"
                    className={!autoResend ? "on" : ""}
                    onClick={() => {
                      setAutoResend(false);
                      setTipKey("rec");
                      resetIdle("Auto-resend disabled. Lost packets will remain missing.");
                    }}
                  >
                    Off
                  </button>
                  <button
                    type="button"
                    className={autoResend ? "on" : ""}
                    onClick={() => {
                      setAutoResend(true);
                      setTipKey("rec");
                      resetIdle("Auto-resend enabled. Receiver will request missing packets.");
                    }}
                  >
                    On
                  </button>
                </div>
              </div>

              <div className="vz21-toggle-box">
                <label>From Address</label>
                <div className="vz21-mini-seg">
                  <button
                    type="button"
                    className={!forgedAddr ? "on" : ""}
                    onClick={() => {
                      setForgedAddr(false);
                      setTipKey("forge");
                      resetIdle("Using verified sender IP.");
                    }}
                  >
                    Real
                  </button>
                  <button
                    type="button"
                    className={forgedAddr ? "on" : ""}
                    onClick={() => {
                      setForgedAddr(true);
                      setTipKey("forge");
                      resetIdle(`Header forged with ${FAKE_IP}.`);
                    }}
                  >
                    Forged
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Card 2: Packet Inspector */}
          <div className="vz21-panel">
            <div className="vz21-ph">
              Packet inspector
              <span className="vz21-tag">pkt #{selectedPkt}</span>
            </div>
            <dl className="vz21-fields">
              <div>
                <dt>From</dt>
                <dd>
                  <span className="mono">{headerInfo.from}</span>
                  {headerInfo.isForged && <em className="bad">spoofed IP</em>}
                </dd>
              </div>
              <div>
                <dt>To</dt>
                <dd>
                  <span className="mono">{headerInfo.to}</span>
                  <em>final host</em>
                </dd>
              </div>
              <div>
                <dt>TTL</dt>
                <dd>
                  <span className="mono">{headerInfo.ttl}</span>
                  <em>decrements per hop</em>
                </dd>
              </div>
              <div>
                <dt>Protocol</dt>
                <dd>
                  <span className="mono">{headerInfo.protocol}</span>
                </dd>
              </div>
              <div>
                <dt>Sequence</dt>
                <dd>
                  <span className="mono">{headerInfo.sequence}</span>
                </dd>
              </div>
              <div>
                <dt>Checksum</dt>
                <dd>
                  <span className="mono">{headerInfo.checksum}</span>
                  {headerInfo.isBadChecksum ? <em className="bad">CRC error</em> : <em>valid</em>}
                </dd>
              </div>
            </dl>
          </div>

          {/* Card 3: Live Terminal Packet Log */}
          <div className="vz21-panel vz21-term">
            <div className="vz21-ph">
              Packet log
              <span className="vz21-live sm">
                <i />
                {paused ? "paused" : "live"}
              </span>
            </div>
            <div className="vz21-log mono" ref={logScrollRef} aria-live="off">
              {logs.map((l) => (
                <div key={l.id}>
                  <span className="at">{l.at}</span>
                  <span style={{ color: l.color }}>{l.text}</span>
                </div>
              ))}
            </div>
            <div className="vz21-stats mono">
              <div>Sent: <b>{stats.sent}</b></div>
              <div>Overhead: <b>{stats.overhead}</b></div>
              <div>Resent: <b>{stats.resent}</b></div>
              <div>Status: <b>{stats.file}</b></div>
            </div>
          </div>

          {/* Card 4: Bulb Note */}
          <div className="vz21-note">
            <Icon name="ic-bulb" size={15} />
            <p>{TIPS[tipKey]}</p>
          </div>
        </aside>
      </div>

      {/* 3. Footer with StageContinue */}
      <footer className="vz21-foot">
        <Link href={stageHref({ id: topicId }, "concept")} className="btn vz21-back">
          <Icon name="ic-arrow-l" size={14} style={{ stroke: "currentColor" }} />
          Back to Concept
        </Link>
        <StageContinue
          topicId={topicId}
          stage="visualize"
          href={continueHref}
          style={{ background: "linear-gradient(120deg,#1d4ed8,#38bdf8)", color: "#fff" }}
          disabled={!isComplete}
        >
          Continue to Game
          <Icon name="ic-arrow" size={15} style={{ stroke: "#fff" }} />
        </StageContinue>
      </footer>
    </div>
  );
}
