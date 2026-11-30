"use client";

import { SimulationLog } from "../../shared/simulationFeedback";
import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";
import Link from "next/link";
import { stageHref } from "@/lib/learn";
import type { TopicScreenProps } from "@/components/courses/networking/shared/topicScreen";
import { Icon } from "@/components/Icon";
import { StepTracker } from "@/components/courses/networking/shared/StepTracker";
import { StageContinue } from "@/components/courses/networking/shared/StageContinue";
import "./visualize41.css";
import "../../visualize-actions.css";

/* --- Layer Tokens & Constants --- */
const LC: Record<number, string> = {
  7: "#6d5dfc",
  6: "#b14fd4",
  5: "#e0559a",
  4: "#ef8a2a",
  3: "#c99a05",
  2: "#14a87f",
  1: "#2a86ec",
};

const LN: Record<number, string> = {
  7: "Application",
  6: "Presentation",
  5: "Session",
  4: "Transport",
  3: "Network",
  2: "Data link",
  1: "Physical",
};

const LS: Record<number, string> = {
  7: "App",
  6: "Present.",
  5: "Session",
  4: "Transport",
  3: "Network",
  2: "Data link",
  1: "Physical",
};

const LT: Record<number, string> = {
  7: "App",
  6: "Pres",
  5: "Sess",
  4: "Trans",
  3: "Net",
  2: "Link",
  1: "Phys",
};

const JOB: Record<number, string> = {
  7: "Services for apps, such as HTTP for loading web pages.",
  6: "Formats, compresses and encrypts data so the receiver can read it.",
  5: "Starts, manages and ends a conversation between two apps.",
  4: "Delivers data to the right app using a port number.",
  3: "Moves data between networks using IP addresses.",
  2: "Delivers data inside one local network using MAC addresses.",
  1: "Sends bits as signals on a cable or radio.",
};

const HL: Record<string, number> = { eth: 2, ip: 3, tcp: 4, data: 7 };

const IP = { lap: "192.168.1.10", srv: "203.0.113.25" };
const MAC = {
  lap: "3C:52:82:1A:9F:01",
  rtIn: "3C:52:82:1A:9F:FE",
  rtOut: "7A:10:44:02:00:01",
  srv: "7A:10:44:02:00:19",
};

const REQ: Record<string, string> = {
  normal: "GET /login",
  attack: "GET /login?user=' OR '1'='1'",
};

type DevId = "lap" | "sw" | "rt" | "fw" | "srv";

interface DeviceDef {
  id: DevId;
  k: "s" | "r" | "f" | "d";
  name: string;
  sub: string;
  role: string;
  top: number;
  c?: number;
  w?: number;
  y0?: number;
}

const BASE_DEVS: Record<DevId, { k: "s" | "r" | "f" | "d"; name: string; sub: string; role: string; top: number }> = {
  lap: { k: "s", name: "Laptop", sub: IP.lap, role: "SENDER", top: 7 },
  sw: { k: "r", name: "Switch", sub: "MAC table", role: "OPENS L1–2", top: 2 },
  rt: { k: "r", name: "Router", sub: "IP routes", role: "OPENS L1–3", top: 3 },
  fw: { k: "f", name: "Firewall", sub: "allows :443", role: "", top: 4 },
  srv: { k: "d", name: "Web server", sub: IP.srv, role: "RECEIVER", top: 7 },
};

/* --- Geometry Definitions --- */
const WIDE = {
  vb: [1100, 430] as [number, number],
  RH: 32,
  RG: 38,
  TOP: 40,
  WY: 330,
  NR: 22,
  tw: 74,
  th: 26,
  c: { lap: 80, sw: 330, rt: 560, fw: 790, srv: 1020 } as Record<DevId, number>,
  w: { lap: 120, sw: 84, rt: 84, fw: 84, srv: 120 } as Record<DevId, number>,
};

const TALL = {
  vb: 400,
  BH: 124,
  TX: 96,
  TR: 388,
  WX: 42,
  NR: 16,
  tw: 64,
  th: 24,
  CW: (388 - 96) / 7,
};

function cipher(s: string) {
  const o: string[] = [];
  let h = 7;
  for (let i = 0; i < Math.min(s.length, 9); i++) {
    h = (h * 31 + s.charCodeAt(i) * 17 + i) & 255;
    o.push((h < 16 ? "0" : "") + h.toString(16).toUpperCase());
  }
  return o.join(" ") + " …";
}

interface HeaderItem {
  k: "eth" | "ip" | "tcp";
  src?: string;
  dst?: string;
  ttl?: number;
  sp?: number;
  dp?: number;
  was?: { src: string; dst: string };
}

interface StateSnapshot {
  hdr: HeaderItem[];
  data: { txt: string } | null;
  enc: boolean;
  sess: string | null;
  vis: Record<DevId, Record<number, number>>;
}

interface Waypoint {
  x: number;
  y: number;
  st: StateSnapshot;
  dw: number;
  dev?: DevId;
  L?: number;
  wire?: boolean;
  near?: DevId;
  msg?: [string, string, string?];
  tag?: string;
  k?: string;
  add?: string;
  swap?: number;
  fail?: number;
  end?: string;
  ta: number;
  tl: number;
}

const TIPS = [
  "Press Send request and watch the whole trip.",
  "Pause on the router where it writes a new Ethernet header. Use Next stop, the slider, or tap the router’s Data link layer.",
  "Tap a header in the strip, such as IP, to see which devices read it.",
  "Set Request to Normal and Encryption to On, then send. Pause on the cable to see what stays visible.",
  "Choose Hidden attack. Try a Basic firewall, then a WAF.",
];

export function VisualizeScreen41({ topicId, continueHref, tracker }: TopicScreenProps) {
  /* Simulation Configuration State */
  const [rq, setRq] = useState<"normal" | "attack">("normal");
  const [enc, setEnc] = useState<boolean>(false);
  const [fw, setFw] = useState<"none" | "basic" | "waf">("none");
  const [speed, setSpeed] = useState<number>(1.5);
  const [layoutMode, setLayoutMode] = useState<"wide" | "tall">("wide");

  /* Interactive inspection and prediction */
  const [trace, setTrace] = useState<string | null>(null);
  const [pred, setPred] = useState<"stop" | "pass" | null>(null);
  const [showPred, setShowPred] = useState<boolean>(false);
  const [askedFw, setAskedFw] = useState<{ basic: boolean; waf: boolean }>({ basic: false, waf: false });

  /* Milestone Progress */
  const [done, setDone] = useState<boolean[]>([false, false, false, false, false]);

  /* Runtime simulation state */
  const [isSending, setIsSending] = useState<boolean>(false);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [curStop, setCurStop] = useState<number>(0);
  const [totalStops, setTotalStops] = useState<number>(0);
  const [banner, setBanner] = useState<{ title: string; desc: string; kind?: "warn" | "bad" | "ok" | "info" }>({
    title: "Ready",
    desc: "Press Send request to start. You can tap any layer to see its job.",
  });
  const [activeWaypoint, setActiveWaypoint] = useState<Waypoint | null>(null);

  /* Animation loop refs */
  const waypointsRef = useRef<Waypoint[]>([]);
  const animFrameRef = useRef<number>(0);
  const lastTimeRef = useRef<number>(0);
  const clockRef = useRef<number>(0);
  const isPlayingRef = useRef<boolean>(false);
  const tokIdRef = useRef<number>(0);
  const appliedEndRef = useRef<boolean>(false);
  const curStopRef = useRef<number>(0);

  /* Svg & element refs */
  const tokRef = useRef<SVGGElement | null>(null);
  const tokRectRef = useRef<SVGRectElement | null>(null);
  const tokTextRef = useRef<SVGTextElement | null>(null);
  const flowRef = useRef<SVGPathElement | null>(null);
  const bubRef = useRef<SVGGElement | null>(null);
  const bubRectRef = useRef<SVGRectElement | null>(null);
  const bubTextRef = useRef<SVGTextElement | null>(null);
  const devNodesRef = useRef<Record<string, { g: SVGGElement | null; st: SVGTextElement | null }>>({});
  const rowsMapRef = useRef<Record<string, Record<number, SVGGElement | null>>>({});

  /* Detect responsive layout mode */
  useEffect(() => {
    const checkMq = () => {
      setLayoutMode(window.innerWidth <= 600 ? "tall" : "wide");
    };
    checkMq();
    window.addEventListener("resize", checkMq);
    return () => window.removeEventListener("resize", checkMq);
  }, []);

  /* Devices list based on current firewall selection and layout */
  const activeDevs: DeviceDef[] = useMemo(() => {
    const ids: DevId[] = ["lap", "sw", "rt"];
    if (fw !== "none") ids.push("fw");
    ids.push("srv");

    return ids.map((id, i) => {
      const d: DeviceDef = { id, ...BASE_DEVS[id] };
      if (id === "fw") {
        d.top = fw === "basic" ? 4 : 7;
        d.role = fw === "basic" ? "OPENS L1–4" : "OPENS L1–7";
      }
      if (layoutMode === "wide") {
        d.c = WIDE.c[id];
        d.w = WIDE.w[id];
      } else {
        d.y0 = 10 + i * TALL.BH;
      }
      return d;
    });
  }, [fw, layoutMode]);

  const D = useCallback(
    (id: DevId) => {
      return activeDevs.find((d) => d.id === id) || activeDevs[0];
    },
    [activeDevs]
  );

  /* Geometry helpers */
  const rowTop = useCallback((l: number) => WIDE.TOP + (7 - l) * WIDE.RG, []);

  const rowBox = useCallback(
    (d: DeviceDef, l: number) => {
      if (layoutMode === "wide") {
        return { x: (d.c ?? 0) - (d.w ?? 84) / 2, y: rowTop(l), w: d.w ?? 84, h: WIDE.RH };
      }
      return { x: TALL.TX + (l - 1) * TALL.CW, y: (d.y0 ?? 0) + 48, w: TALL.CW - 3, h: 34 };
    },
    [layoutMode, rowTop]
  );

  const lanePt = useCallback(
    (d: DeviceDef, l: number, side: "L" | "R"): [number, number] => {
      if (layoutMode === "wide") {
        const cx = d.c ?? 0;
        const w = d.w ?? 84;
        return [side === "L" ? cx - w / 2 - 36 : cx + w / 2 + 36, rowTop(l) + WIDE.RH / 2];
      }
      const b = rowBox(d, l);
      return [b.x + b.w / 2, side === "L" ? (d.y0 ?? 0) + 33 : (d.y0 ?? 0) + 97];
    },
    [layoutMode, rowBox, rowTop]
  );

  const wirePt = useCallback(
    (d: DeviceDef, side: "L" | "R"): [number, number] => {
      if (layoutMode === "wide") {
        return [lanePt(d, 1, side)[0], WIDE.WY];
      }
      return [TALL.WX, side === "L" ? (d.y0 ?? 0) + 33 : (d.y0 ?? 0) + 97];
    },
    [lanePt, layoutMode]
  );

  const nodePt = useCallback(
    (d: DeviceDef): [number, number] => {
      return layoutMode === "wide" ? [d.c ?? 0, WIDE.WY] : [TALL.WX, (d.y0 ?? 0) + 65];
    },
    [layoutMode]
  );

  /* Generate simulation scenario plan */
  const buildPlan = useCallback(() => {
    const S: StateSnapshot = {
      hdr: [],
      data: null,
      enc: false,
      sess: null,
      vis: { lap: {}, sw: {}, rt: {}, fw: {}, srv: {} },
    };
    activeDevs.forEach((d) => {
      S.vis[d.id] = {};
    });

    const list: Omit<Waypoint, "ta" | "tl">[] = [];
    const snap = () => JSON.parse(JSON.stringify(S));
    const wp = (p: [number, number], o: Partial<Waypoint>) => {
      const entry = {
        x: p[0],
        y: p[1],
        st: snap(),
        dw: o.dw || (o.msg ? 900 : 300),
        ...o,
      };
      list.push(entry as Omit<Waypoint, "ta" | "tl">);
    };

    const at = (id: DevId, l: number, side: "L" | "R", o: Partial<Waypoint> = {}) => {
      S.vis[id][l] = 1;
      o.dev = id;
      o.L = l;
      wp(lanePt(D(id), l, side), o);
    };

    const wire = (id: DevId, side: "L" | "R", o: Partial<Waypoint> = {}) => {
      o.wire = true;
      o.near = id;
      wp(wirePt(D(id), side), o);
    };

    const findHdr = (k: "eth" | "ip" | "tcp") => S.hdr.find((h) => h.k === k);
    const pullHdr = (k: "eth" | "ip" | "tcp") => {
      S.hdr = S.hdr.filter((h) => h.k !== k);
    };
    const finish = (kind: string) => {
      list[list.length - 1].end = kind;
      list[list.length - 1].dw = 1400;
    };

    /* 1. Sender (Laptop): Down the 7 layers */
    S.data = { txt: REQ[rq] };
    at("lap", 7, "R", { msg: ["Laptop · Layer 7", "The browser uses HTTP to create the request."], tag: "HTTP request", add: "data" });
    if (enc) {
      S.enc = true;
      at("lap", 6, "R", { msg: ["Laptop · Layer 6", "The request is encrypted. Only the server can read it."], tag: "encrypted", add: "data", k: "ok" });
    } else {
      at("lap", 6, "R", { msg: ["Laptop · Layer 6", "The text is encoded as UTF-8 bytes. It is not encrypted.", "warn"], tag: "not encrypted", k: "warn" });
    }

    S.sess = "#4821 open";
    at("lap", 5, "R", { msg: ["Laptop · Layer 5", "A session is opened to keep track of this conversation."], tag: "session #4821", add: "sess" });

    S.hdr.unshift({ k: "tcp", sp: 51514, dp: 443 });
    at("lap", 4, "R", { msg: ["Laptop · Layer 4", "A TCP header is added. Port 443 picks the web app on the server."], tag: "+ TCP :443", add: "tcp" });

    S.hdr.unshift({ k: "ip", src: IP.lap, dst: IP.srv, ttl: 64 });
    at("lap", 3, "R", { msg: ["Laptop · Layer 3", "An IP header is added with the final destination."], tag: "+ IP header", add: "ip" });

    S.hdr.unshift({ k: "eth", src: MAC.lap, dst: MAC.rtIn });
    at("lap", 2, "R", { msg: ["Laptop · Layer 2", "An Ethernet header is added. It names only the next device: the router."], tag: "+ ETH → router", add: "eth" });

    at("lap", 1, "R", { msg: ["Laptop · Layer 1", "The whole frame is sent as signals on the cable."], tag: "bits sent", k: "ok" });
    wire("lap", "R", { dw: 150 });

    /* 2. Switch: opens only layer 2 */
    wire("sw", "L", { dw: 100 });
    at("sw", 1, "L", { tag: "bits in" });
    at("sw", 2, "L", { msg: ["Switch · Layer 2", "It reads the destination MAC and forwards the frame to the router. Nothing else is opened."], tag: "reads MAC" });
    at("sw", 2, "R", { dw: 120, tag: "forwarded", k: "ok" });
    at("sw", 1, "R", { dw: 120, tag: "forwarded", k: "ok" });
    wire("sw", "R", { dw: 100 });

    /* 3. Router: opens layers 2 and 3, replaces layer 2 header */
    wire("rt", "L", { dw: 100 });
    at("rt", 1, "L", { tag: "bits in" });
    pullHdr("eth");
    at("rt", 2, "L", { msg: ["Router · Layer 2", "The MAC matches, so the Ethernet header is removed."], tag: "− ETH" });

    const ipHdr = findHdr("ip");
    if (ipHdr) ipHdr.ttl = 63;
    at("rt", 3, "L", { msg: ["Router · Layer 3", "It reads the destination IP, picks the next hop and lowers the TTL."], tag: "TTL 64 → 63", add: "ip" });
    at("rt", 3, "R", { dw: 120, tag: "route chosen" });

    S.hdr.unshift({ k: "eth", src: MAC.rtOut, dst: MAC.srv, was: { src: MAC.lap, dst: MAC.rtIn } });
    at("rt", 2, "R", { msg: ["Router · Layer 2", "A new Ethernet header for the next network. The MACs changed. The IPs did not."], tag: "+ new ETH", add: "eth", swap: 1 });
    at("rt", 1, "R", { tag: "forwarded", k: "ok" });
    wire("rt", "R", { dw: 100 });

    /* 4. Firewall (if enabled) */
    if (fw !== "none") {
      const top = fw === "basic" ? 4 : 7;
      wire("fw", "L", { dw: 100 });
      at("fw", 1, "L", { tag: "bits in" });
      at("fw", 2, "L", { tag: "reads MAC" });
      at("fw", 3, "L", { tag: "IP allowed" });

      if (fw === "basic") {
        at(
          "fw",
          4,
          "L",
          rq === "attack"
            ? { msg: ["Firewall · Layer 4", "IP and port look fine. A basic firewall cannot see inside, so it lets the request through.", "warn"], tag: "port 443 allowed", k: "warn" }
            : { msg: ["Firewall · Layer 4", "The IP and port 443 are allowed."], tag: "port 443 allowed", k: "ok" }
        );
      } else {
        at("fw", 4, "L", { tag: "port 443 allowed" });
        at("fw", 5, "L", { tag: "session seen" });
        at("fw", 6, "L", enc ? { msg: ["Firewall · Layer 6", "It holds the site’s key, so it can decrypt the request to check it."], tag: "decrypts to check" } : { tag: "content readable" });
        if (rq === "attack") {
          at("fw", 7, "L", { fail: 1, msg: ["Firewall · Layer 7", "The request contains an attack pattern. Blocked.", "bad"], tag: "✕ attack blocked", k: "bad" });
          finish("waf");
          return calculateTimes(list);
        }
        at("fw", 7, "L", { msg: ["Firewall · Layer 7", "The request looks normal. Allowed."], tag: "request allowed", k: "ok" });
      }
      at("fw", top, "R", { dw: 120, tag: "passed", k: "ok" });
      at("fw", 1, "R", { dw: 120, tag: "passed", k: "ok" });
      wire("fw", "R", { dw: 100 });
    }

    /* 5. Server: Up the 7 layers */
    wire("srv", "L", { dw: 100 });
    at("srv", 1, "L", { tag: "bits arrive" });
    pullHdr("eth");
    at("srv", 2, "L", { msg: ["Web server · Layer 2", "The MAC matches, so the Ethernet header is removed."], tag: "− ETH" });
    pullHdr("ip");
    at("srv", 3, "L", { msg: ["Web server · Layer 3", "The IP matches this server, so the IP header is removed."], tag: "− IP" });
    pullHdr("tcp");
    at("srv", 4, "L", { msg: ["Web server · Layer 4", "Port 443 belongs to the web app. The TCP header is removed."], tag: "− TCP → :443" });
    at("srv", 5, "L", { msg: ["Web server · Layer 5", "The data belongs to session #4821."], tag: "session #4821" });

    if (enc) {
      S.enc = false;
      at("srv", 6, "L", { msg: ["Web server · Layer 6", "The server decrypts the request with its key."], tag: "decrypted", add: "data" });
    } else {
      at("srv", 6, "L", { msg: ["Web server · Layer 6", "The UTF-8 bytes are read back as text."], tag: "UTF-8 → text" });
    }

    if (rq === "attack") {
      at("srv", 7, "L", { fail: 1, msg: ["Web server · Layer 7", "The attack reached the web app.", "bad"], tag: "✕ attack reached app", k: "bad" });
      finish("breach");
      return calculateTimes(list);
    }

    at("srv", 7, "L", { msg: ["Web server · Layer 7", "The web app reads the request and answers 200 OK."], tag: "200 OK", k: "ok" });
    finish("ok");

    return calculateTimes(list);
  }, [activeDevs, enc, fw, lanePt, rq, wirePt, D]);

  function calculateTimes(list: Omit<Waypoint, "ta" | "tl">[]): Waypoint[] {
    let t = 0;
    return list.map((w, i) => {
      if (i > 0) {
        const p = list[i - 1];
        t += Math.max(160, Math.hypot(w.x - p.x, w.y - p.y) * 2.2);
      }
      const ta = t;
      t += w.dw;
      const tl = t;
      return { ...w, ta, tl };
    });
  }

  const unitOf = useCallback((st: StateSnapshot, w: Waypoint) => {
    if (w.wire || w.L === 1) return "Bits";
    const k = st.hdr.length ? st.hdr[0].k : "";
    return k === "eth" ? "Frame" : k === "ip" ? "Packet" : k === "tcp" ? "Segment" : "Data";
  }, []);

  const where = useCallback(
    (w: Waypoint) => {
      return w.wire ? "On the cable" : D(w.dev ?? "lap").name + " · L" + w.L;
    },
    [D]
  );

  /* Render frame at time `now` */
  const renderFrame = useCallback(
    (now: number) => {
      const W = waypointsRef.current;
      if (!W.length) return;

      let i = 0;
      W.forEach((w, j) => {
        if (w.ta <= now) i = j;
      });

      const w = W[i];
      const lastStop = i === W.length - 1;
      const dwell = now < w.tl;
      let x = w.x;
      let y = w.y;
      let s = 1;

      if (!dwell && !lastStop) {
        const n = W[i + 1];
        const f = Math.min(1, (now - w.tl) / (n.ta - w.tl));
        x = w.x + (n.x - w.x) * f;
        y = w.y + (n.y - w.y) * f;
      }
      if (i === 0) s = Math.min(1, 0.6 + (0.4 * now) / 250);

      const dead = !!w.fail && lastStop;

      // Update Token SVG
      if (tokRef.current) {
        tokRef.current.setAttribute("transform", `translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${s.toFixed(3)})`);
        tokRef.current.setAttribute("class", "tok" + (dead ? " dead" : ""));
      }
      if (tokRectRef.current) {
        tokRectRef.current.style.fill = LC[w.wire ? 1 : w.L ?? 1];
      }
      if (tokTextRef.current) {
        tokTextRef.current.textContent = unitOf(w.st, w);
      }

      // Update Flow wire
      if (flowRef.current) {
        const onWire = w.wire || (!dwell && !lastStop && W[i + 1]?.wire);
        flowRef.current.classList.toggle("live", !!onWire);
      }

      // Update Layer Stack Rows
      Object.keys(rowsMapRef.current).forEach((devId) => {
        const layerMap = rowsMapRef.current[devId];
        if (!layerMap) return;
        Object.keys(layerMap).forEach((lStr) => {
          const l = +lStr;
          const rowEl = layerMap[l];
          if (!rowEl) return;
          let c = "row";
          if (w.st.vis[devId as DevId] && w.st.vis[devId as DevId][l]) c += " vis";
          if (w.dev === devId && w.L === l && (dwell || lastStop)) c += dead ? " fail" : " act";
          if (trace && HL[trace] === l) c += " trace";
          rowEl.setAttribute("class", c);
        });
      });

      // Update Action Bubble
      if (bubRef.current && bubRectRef.current && bubTextRef.current) {
        if (!(w.tag && (dwell || lastStop))) {
          bubRef.current.style.display = "none";
        } else {
          const d = D(w.dev ?? "lap");
          const txt = w.tag;
          const tall = layoutMode === "tall";
          const h = tall ? 20 : 24;
          const bw = Math.max(tall ? 70 : 96, txt.length * (tall ? 6.4 : 7.2) + 22);
          let bx: number;
          let by: number;

          if (tall) {
            bx = TALL.TR - bw / 2;
            by = (d.y0 ?? 0) + 9;
          } else {
            bx = Math.max(bw / 2 + 6, Math.min(WIDE.vb[0] - bw / 2 - 6, d.c ?? 0));
            by = rowTop(d.top) - 26;
          }

          bubTextRef.current.textContent = txt;
          bubRectRef.current.setAttribute("x", (-bw / 2).toString());
          bubRectRef.current.setAttribute("width", bw.toString());
          bubRectRef.current.setAttribute("y", (-h / 2).toString());
          bubRectRef.current.setAttribute("height", h.toString());
          bubRef.current.setAttribute("class", "bub " + (w.k || "info"));
          bubRef.current.setAttribute("transform", `translate(${bx.toFixed(1)} ${by})`);
          bubRef.current.style.display = "block";
        }
      }

      // Update stop indicator & inspector
      if (i !== curStopRef.current) {
        curStopRef.current = i;
        setCurStop(i);
        setActiveWaypoint(w);

        for (let j = i; j >= 0; j--) {
          if (W[j].msg) {
            setBanner({
              title: W[j].msg![0],
              desc: W[j].msg![1],
              kind: W[j].msg![2] as "warn" | "bad" | "ok" | undefined,
            });
            break;
          }
        }

        // Pulse active device
        if (w.L === 1 || (w.wire && w.near)) {
          const targetDev = w.dev || w.near;
          if (targetDev && devNodesRef.current[targetDev]?.g) {
            const g = devNodesRef.current[targetDev].g!;
            g.classList.remove("hot");
            void g.getBBox();
            g.classList.add("hot");
          }
        }

        // Check completion outcomes
        if (w.end && !appliedEndRef.current) {
          appliedEndRef.current = true;
          const endKind = w.end;
          setTimeout(() => {
            handleOutcome(endKind);
          }, 400);
        }
      }
    },
    [D, layoutMode, rowTop, trace, unitOf]
  );

  const handleOutcome = useCallback(
    (kind: string) => {
      let title = "Delivered";
      let desc = "Each layer added a header on the way down and removed it on the way up.";
      let badgeKind: "warn" | "bad" | "ok" | undefined = "ok";

      if (kind === "ok") {
        if (enc) {
          title = "Delivered, encrypted";
          desc = "The content stayed hidden, but MAC, IP and ports were readable at every hop.";
        }
        setDone((prev) => {
          const next = [...prev];
          next[0] = true;
          if (enc) next[3] = true;
          return next;
        });
      } else if (kind === "waf") {
        title = "Attack blocked at layer 7";
        desc = "Only a check that reads layer 7 could see the attack.";
        setDone((prev) => {
          const next = [...prev];
          next[4] = true;
          return next;
        });
      } else if (kind === "breach") {
        title = "Attack got through";
        desc = fw === "basic" ? "The basic firewall only checked IP and port." : "Nothing checked layer 7. Add a firewall.";
        badgeKind = "bad";
      }

      if (pred && (kind === "waf" || kind === "breach")) {
        const right = (pred === "stop") === (kind === "waf");
        desc = (right ? "You called it. " : "Not what you predicted. ") + desc;
        setPred(null);
      }

      setBanner({ title, desc, kind: badgeKind });
    },
    [enc, fw, pred]
  );

  /* Animation Loop */
  const animationLoop = useCallback(
    (ts: number) => {
      if (!isPlayingRef.current) return;
      const dt = (ts - lastTimeRef.current) * speed;
      lastTimeRef.current = ts;
      clockRef.current += dt;

      const W = waypointsRef.current;
      const endT = W.length ? W[W.length - 1].tl + 600 : 0;

      renderFrame(clockRef.current);

      if (clockRef.current >= endT) {
        setIsPlaying(false);
        isPlayingRef.current = false;
        return;
      }
      animFrameRef.current = requestAnimationFrame(animationLoop);
    },
    [renderFrame, speed]
  );

  const setPlay = useCallback(
    (val: boolean) => {
      setIsPlaying(val);
      isPlayingRef.current = val;
      if (val) {
        const W = waypointsRef.current;
        const endT = W.length ? W[W.length - 1].tl + 600 : 0;
        if (clockRef.current >= endT) {
          clockRef.current = 0;
          curStopRef.current = -1;
        }
        lastTimeRef.current = performance.now();
        animFrameRef.current = requestAnimationFrame(animationLoop);
      } else {
        cancelAnimationFrame(animFrameRef.current);
      }
    },
    [animationLoop]
  );

  /* Jump to stop */
  const jumpToStop = useCallback(
    (idx: number, isUserAction: boolean) => {
      const W = waypointsRef.current;
      if (!W.length) return;
      const k = Math.max(0, Math.min(W.length - 1, idx));
      setPlay(false);
      clockRef.current = W[k].ta;
      renderFrame(clockRef.current);

      if (isUserAction && W[k].swap) {
        setDone((prev) => {
          const next = [...prev];
          next[1] = true;
          return next;
        });
        setBanner({
          title: "The MAC addresses changed here",
          desc: "The router wrote a new Ethernet header. The IP header kept the same addresses.",
          kind: "ok",
        });
      }
    },
    [renderFrame, setPlay]
  );

  /* Start / Send Simulation */
  const handleSend = useCallback(() => {
    // Check if prediction is needed before attack meets firewall
    if (rq === "attack" && fw !== "none" && !askedFw[fw === "basic" ? "basic" : "waf"] && !pred) {
      setShowPred(true);
      setBanner({
        title: "Make a prediction",
        desc: "Pick one before sending.",
        kind: "warn",
      });
      return;
    }

    setShowPred(false);
    if (rq === "attack" && fw !== "none") {
      setAskedFw((prev) => ({ ...prev, [fw === "basic" ? "basic" : "waf"]: true }));
    }

    tokIdRef.current++;
    const plan = buildPlan();
    waypointsRef.current = plan;
    setTotalStops(plan.length);
    clockRef.current = 0;
    curStopRef.current = -1;
    appliedEndRef.current = false;
    setIsSending(true);

    setBanner({
      title: "Sending",
      desc: "The request starts at layer 7 on the laptop.",
      kind: "ok",
    });

    setPlay(true);
  }, [askedFw, buildPlan, fw, pred, rq, setPlay]);

  /* Reset to Idle */
  const handleReset = useCallback(
    (msg?: string) => {
      tokIdRef.current++;
      setPlay(false);
      setTrace(null);
      setPred(null);
      setShowPred(false);
      waypointsRef.current = [];
      curStopRef.current = 0;
      setCurStop(0);
      setTotalStops(0);
      setIsSending(false);
      setActiveWaypoint(null);

      if (flowRef.current) flowRef.current.classList.remove("live");
      if (bubRef.current) bubRef.current.style.display = "none";

      setBanner({
        title: "Ready",
        desc: msg || "Press Send request to start. You can tap any layer to see its job.",
        kind: "ok",
      });
    },
    [setPlay]
  );

  /* Row Click Handler */
  const handleRowClick = useCallback(
    (devId: DevId, l: number) => {
      const d = D(devId);
      const W = waypointsRef.current;
      if (!W.length) {
        setBanner({
          title: `${d.name} · Layer ${l} · ${LN[l]}`,
          desc: JOB[l],
          kind: "info",
        });
        return;
      }
      const matches: number[] = [];
      W.forEach((w, i) => {
        if (w.dev === devId && w.L === l) matches.push(i);
      });

      if (!matches.length) {
        setBanner({
          title: `${d.name} · Layer ${l}`,
          desc: `This run never reaches this layer on the ${d.name.toLowerCase()}.`,
          kind: "warn",
        });
        return;
      }

      const nextTarget = matches.find((i) => i > curStopRef.current) ?? matches[0];
      jumpToStop(nextTarget, true);
    },
    [D, jumpToStop]
  );

  /* Header Tracing Handler */
  const handleTraceHeader = useCallback(
    (k: string) => {
      const newTrace = trace === k ? null : k;
      setTrace(newTrace);

      if (!newTrace) {
        setBanner({
          title: "Trace cleared",
          desc: "Tap a header again to see which devices read it.",
          kind: "info",
        });
        return;
      }

      const l = HL[newTrace];
      const who = activeDevs.filter((d) => d.top >= l).map((d) => d.name);
      const skip = activeDevs.filter((d) => d.top < l).map((d) => d.name);
      const nm: Record<string, string> = {
        eth: "Ethernet header (L2)",
        ip: "IP header (L3)",
        tcp: "TCP header (L4)",
        data: "Application data (L7)",
      };

      setBanner({
        title: nm[newTrace] || "Header trace",
        desc: `Read by ${who.join(", ")}.${skip.length ? ` The ${skip.join(" and ").toLowerCase()} never look${skip.length === 1 ? "s" : ""} this deep.` : ""}`,
        kind: "ok",
      });

      setDone((prev) => {
        const next = [...prev];
        next[2] = true;
        return next;
      });
    },
    [activeDevs, trace]
  );

  /* Task Card Click Helper */
  const handleTaskClick = useCallback(
    (taskIdx: number) => {
      if (taskIdx === 0) {
        // Task 1: Wrap and unwrap
        setRq("normal");
        setEnc(false);
        setFw("none");
      } else if (taskIdx === 1) {
        // Task 2: Pause where the MAC changes
        setRq("normal");
        setFw("none");
      } else if (taskIdx === 2) {
        // Task 3: Trace a header
        handleTraceHeader("ip");
        return;
      } else if (taskIdx === 3) {
        // Task 4: Deliver it encrypted
        setRq("normal");
        setEnc(true);
        setFw("none");
      } else if (taskIdx === 4) {
        // Task 5: Stop a hidden attack
        setRq("attack");
        setEnc(true);
        setFw("waf");
      }
      setTimeout(() => {
        handleSend();
      }, 50);
    },
    [handleSend, handleTraceHeader]
  );

  /* Status Pill summary */
  const pillText = useMemo(() => {
    const reqStr = rq === "attack" ? "HIDDEN ATTACK" : "GET /login";
    const encStr = enc ? "ENCRYPTED" : "NOT ENCRYPTED";
    const fwStr = fw === "none" ? "NO FIREWALL" : fw === "basic" ? "BASIC FIREWALL" : "WAF";
    return `${reqStr} · ${encStr} · ${fwStr}`;
  }, [enc, fw, rq]);

  /* Dynamic Contextual Tip */
  const firstUnfinishedTask = done.findIndex((d) => !d);
  const currentTip = firstUnfinishedTask === -1 ? "All five tasks done. Continue to the game." : TIPS[firstUnfinishedTask];
  const allTasksDone = done.every(Boolean);

  /* Helper for Data Encapsulation text */
  const encDataText = activeWaypoint?.st
    ? activeWaypoint.st.enc
      ? "🔒 " + cipher(activeWaypoint.st.data?.txt || "")
      : activeWaypoint.st.data?.txt || ""
    : "";

  return (
    <div className="vz41">
      {/* 1. Header with Course Navigation & Step Tracker */}
      <StepTracker
        current="visualize"
        label={tracker.label}
        exitHref={tracker.exitHref}
        progressPct={40}
        xp={done.filter(Boolean).length * 10}
      />

      {/* 2. Main Two-Column Application Layout */}
      <main className="vz41-app">
        {/* Left Column: Heading & Interactive Simulation Card */}
        <section className="vz41-left">
          <div className="vz41-heading">
            <div className="vz41-eye">VISUALIZATION · TOPIC 4.1</div>
            <h1>Through the seven layers</h1>
            <p className="vz41-sub">
              Send a request, pause anywhere, tap any layer, or tap a header to see who reads it.
            </p>
          </div>

          <div className="vz41-sim">
            {/* Canvas Bar with Live Indicator & Centered Toolbar */}
            <div className="vz41-canvas-bar">
              <span className="network-ready">
                <i />
                {isPlaying ? "Ready" : isSending ? "PAUSED" : "Ready"}
              </span>

              <div className="vz41-tools">
                <button className="network-viz-secondary"
                  type="button"
                 
                  onClick={handleSend}
                  aria-label="Replay last run"
                  title="Replay last run"
                >Replay</button>
                <button className="network-viz-primary"
                  type="button"
                 
                  onClick={handleSend}
                >Send</button>
              </div>

              <div className="vz41-pill mono">{pillText}</div>
            </div>

            {/* Simulation Controls */}
            <div className="vz41-controlbar">
              {/* REQUEST */}
              <div className="vz41-controlgroup">
                <span className="vz41-lb">REQUEST</span>
                <div className="vz41-chips">
                  <button
                    type="button"
                    className={`vz41-chip ${rq === "normal" ? "on" : ""}`}
                    style={{ "--c": "#34d399" } as React.CSSProperties}
                    onClick={() => {
                      setRq("normal");
                      handleReset("A normal login request.");
                    }}
                  >
                    <i />
                    Normal
                  </button>
                  <button
                    type="button"
                    className={`vz41-chip ${rq === "attack" ? "on" : ""}`}
                    style={{ "--c": "#f87171" } as React.CSSProperties}
                    onClick={() => {
                      setRq("attack");
                      handleReset("The request now hides an attack inside the data.");
                    }}
                  >
                    <i />
                    Hidden attack
                  </button>
                </div>
              </div>

              {/* ENCRYPTION */}
              <div className="vz41-controlgroup">
                <span className="vz41-lb">ENCRYPTION</span>
                <div className="vz41-chips">
                  <button
                    type="button"
                    className={`vz41-chip ${!enc ? "on" : ""}`}
                    style={{ "--c": "#f87171" } as React.CSSProperties}
                    onClick={() => {
                      setEnc(false);
                      handleReset("The data will travel as plain text.");
                    }}
                  >
                    <i />
                    Off
                  </button>
                  <button
                    type="button"
                    className={`vz41-chip ${enc ? "on" : ""}`}
                    style={{ "--c": "#34d399" } as React.CSSProperties}
                    onClick={() => {
                      setEnc(true);
                      handleReset("Layer 6 will encrypt the data.");
                    }}
                  >
                    <i />
                    On
                  </button>
                </div>
              </div>

              {/* FIREWALL */}
              <div className="vz41-controlgroup">
                <span className="vz41-lb">FIREWALL</span>
                <div className="vz41-chips">
                  <button
                    type="button"
                    className={`vz41-chip ${fw === "none" ? "on" : ""}`}
                    style={{ "--c": "#cbd5e1" } as React.CSSProperties}
                    onClick={() => {
                      setFw("none");
                      handleReset("No firewall in front of the server.");
                    }}
                  >
                    <i />
                    None
                  </button>
                  <button
                    type="button"
                    className={`vz41-chip ${fw === "basic" ? "on" : ""}`}
                    style={{ "--c": "#fbbf24" } as React.CSSProperties}
                    onClick={() => {
                      setFw("basic");
                      handleReset("A basic firewall checks IP addresses and ports.");
                    }}
                  >
                    <i />
                    Basic (L3–4)
                  </button>
                  <button
                    type="button"
                    className={`vz41-chip ${fw === "waf" ? "on" : ""}`}
                    style={{ "--c": "#a78bfa" } as React.CSSProperties}
                    onClick={() => {
                      setFw("waf");
                      handleReset("A web application firewall reads up to layer 7.");
                    }}
                  >
                    <i />
                    WAF (L7)
                  </button>
                </div>
              </div>

              {/* SPEED */}
              <div className="vz41-controlgroup">
                <span className="vz41-lb">SPEED</span>
                <div className="vz41-sliderline">
                  <input
                    type="range"
                    min="0.5"
                    max="4"
                    step="0.5"
                    value={speed}
                    onChange={(e) => setSpeed(parseFloat(e.target.value))}
                    aria-label="Animation speed"
                  />
                  <output>{speed}×</output>
                </div>
              </div>
            </div>

            {/* Network SVG Map Container */}
            <div className="vz41-netwrap">
              <svg
                id="vz41-map"
                className={layoutMode === "tall" ? "tall" : ""}
                viewBox={
                  layoutMode === "wide"
                    ? `0 0 ${WIDE.vb[0]} ${WIDE.vb[1]}`
                    : `0 0 ${TALL.vb} ${activeDevs.length * TALL.BH + 6}`
                }
                role="group"
                aria-label="A request moves down the seven layers of a laptop, across a switch, a router and an optional firewall, and up the seven layers of a web server"
              >
                {/* Wires */}
                <g id="wire">
                  {(() => {
                    const p0 = nodePt(activeDevs[0]);
                    const p1 = nodePt(activeDevs[activeDevs.length - 1]);
                    const dd = `M${p0[0]} ${p0[1]}L${p1[0]} ${p1[1]}`;
                    return (
                      <>
                        <path className="lk" d={dd} />
                        <path ref={flowRef} className="ln" d={dd} />
                      </>
                    );
                  })()}
                </g>

                {/* Device Layer Stacks */}
                <g id="stk">
                  {activeDevs.map((d) => {
                    const bt = rowBox(d, d.top);
                    const b1 = rowBox(d, 1);
                    return (
                      <g key={d.id} className={`dev ${d.k}`}>
                        {layoutMode === "wide" ? (
                          <>
                            <rect
                              className="shell"
                              x={bt.x - 8}
                              y={bt.y - 8}
                              width={bt.w + 16}
                              height={b1.y + b1.h - bt.y + 16}
                              rx={12}
                            />
                            <line
                              stroke="#dbe7fa"
                              strokeWidth={3}
                              x1={d.c}
                              y1={b1.y + b1.h + 8}
                              x2={d.c}
                              y2={WIDE.WY}
                            />
                          </>
                        ) : (
                          <rect
                            className="shell"
                            x={b1.x - 6}
                            y={b1.y - 6}
                            width={bt.x + bt.w - b1.x + 12}
                            height={b1.h + 12}
                            rx={10}
                          />
                        )}

                        {Array.from({ length: d.top }, (_, idx) => {
                          const l = idx + 1;
                          const b = rowBox(d, l);
                          return (
                            <g
                              key={l}
                              ref={(el) => {
                                if (!rowsMapRef.current[d.id]) rowsMapRef.current[d.id] = {};
                                rowsMapRef.current[d.id][l] = el;
                              }}
                              className="row"
                              style={{ "--lc": LC[l] } as React.CSSProperties}
                              tabIndex={0}
                              role="button"
                              onClick={() => handleRowClick(d.id, l)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter" || e.key === " ") {
                                  e.preventDefault();
                                  handleRowClick(d.id, l);
                                }
                              }}
                              aria-label={`${d.name}, layer ${l}, ${LN[l]}`}
                            >
                              <rect
                                className="bg"
                                x={b.x}
                                y={b.y}
                                width={b.w}
                                height={b.h}
                                rx={layoutMode === "wide" ? 7 : 6}
                              />
                              {layoutMode === "wide" ? (
                                <>
                                  <rect
                                    className="bar"
                                    x={b.x}
                                    y={b.y + 6}
                                    width={3}
                                    height={b.h - 12}
                                    rx={1.5}
                                  />
                                  <text className="num" x={b.x + 10} y={b.y + b.h / 2}>
                                    {l}
                                  </text>
                                  <text x={b.x + 24} y={b.y + b.h / 2}>
                                    {(d.w ?? 0) > 100 ? LN[l] : LS[l]}
                                  </text>
                                </>
                              ) : (
                                <>
                                  <rect
                                    className="bar"
                                    x={b.x + 6}
                                    y={b.y}
                                    width={b.w - 12}
                                    height={3}
                                    rx={1.5}
                                  />
                                  <text
                                    className="num"
                                    x={b.x + b.w / 2}
                                    y={b.y + 13}
                                    style={{ textAnchor: "middle" }}
                                  >
                                    {l}
                                  </text>
                                  <text
                                    x={b.x + b.w / 2}
                                    y={b.y + 26}
                                    style={{ textAnchor: "middle" }}
                                  >
                                    {LT[l]}
                                  </text>
                                </>
                              )}
                            </g>
                          );
                        })}
                      </g>
                    );
                  })}
                </g>

                {/* Device Nodes */}
                <g id="nodes">
                  {activeDevs.map((d) => {
                    const np = nodePt(d);
                    const R = layoutMode === "wide" ? WIDE.NR : TALL.NR;
                    return (
                      <g
                        key={d.id}
                        ref={(el) => {
                          if (!devNodesRef.current[d.id]) {
                            devNodesRef.current[d.id] = { g: el, st: null };
                          } else {
                            devNodesRef.current[d.id].g = el;
                          }
                        }}
                        className={`nodeg ${d.k}`}
                        transform={`translate(${np[0]} ${np[1]})`}
                      >
                        <circle className="ring" r={R} />
                        <circle
                          className="body"
                          r={R}
                          fill={
                            d.id === "lap"
                              ? "#e8f5ff"
                              : d.id === "srv"
                                ? "#e5fbf4"
                                : d.id === "fw"
                                  ? "#fff6e3"
                                  : "#f0eaff"
                          }
                          stroke={
                            d.id === "lap"
                              ? "#36b8f7"
                              : d.id === "srv"
                                ? "#4cdbb0"
                                : d.id === "fw"
                                  ? "#eab54b"
                                  : "#aa8aff"
                          }
                          strokeWidth={2.2}
                        />
                        <g transform={`scale(${(R / 36).toFixed(3)})`}>
                          {d.id === "lap" && (
                            <g fill="none" stroke="#16a9ed" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
                              <rect x={-17} y={-16} width={34} height={22} rx={3} />
                              <path d="M-23 14h46M-8 6v8M8 6v8" />
                            </g>
                          )}
                          {d.id === "sw" && (
                            <g fill="none" stroke="#9671f4" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
                              <rect x={-19} y={-13} width={38} height={26} rx={4} />
                              <path d="M-10 -4h20M5 -8l5 4-5 4M10 5h-20M-5 1l-5 4 5 4" />
                            </g>
                          )}
                          {d.id === "rt" && (
                            <g fill="none" stroke="#9671f4" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
                              <circle cx={0} cy={0} r={5} />
                              <path d="M0 -8v-12M-4 -16l4 -4 4 4M0 8v12M-4 16l4 4 4 -4M-8 0h-12M-16 -4l-4 4 4 4M8 0h12M16 -4l4 4 -4 4" />
                            </g>
                          )}
                          {d.id === "fw" && (
                            <g fill="none" stroke="#d18e0c" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
                              <path d="M0 -19L16 -12V1C16 10 9 16 0 19C-9 16 -16 10 -16 1V-12Z" />
                              <path d="M-7 0l5 5 9 -10" />
                            </g>
                          )}
                          {d.id === "srv" && (
                            <g fill="none" stroke="#19c796" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
                              <rect x={-16} y={-20} width={32} height={12} rx={3} />
                              <rect x={-16} y={-4} width={32} height={12} rx={3} />
                              <rect x={-16} y={12} width={32} height={12} rx={3} />
                              <path d="M-9 -14h.1M-9 2h.1M-9 18h.1" />
                            </g>
                          )}
                        </g>

                        {layoutMode === "wide" ? (
                          <>
                            <text className="nname" x={0} y={R + 22} style={{ textAnchor: "middle" }}>
                              {d.name}
                            </text>
                            <text className="nip" x={0} y={R + 38} style={{ textAnchor: "middle" }}>
                              {d.sub}
                            </text>
                            <text className="rolet" x={0} y={R + 52} style={{ textAnchor: "middle" }}>
                              {d.role}
                            </text>
                            <text
                              ref={(el) => {
                                if (devNodesRef.current[d.id]) {
                                  devNodesRef.current[d.id].st = el;
                                }
                              }}
                              className="stt"
                              x={0}
                              y={R + 67}
                              style={{ textAnchor: "middle" }}
                            />
                          </>
                        ) : (
                          <g>
                            <text className="nname" x={TALL.TX - TALL.WX} y={-R - 10}>
                              {d.name}
                            </text>
                            <text
                              className="nip"
                              x={TALL.TR - TALL.WX}
                              y={-R - 10}
                              style={{ textAnchor: "end" }}
                            >
                              {d.role} · {d.sub}
                            </text>
                          </g>
                        )}
                      </g>
                    );
                  })}
                </g>

                {/* Travelling Packet Token */}
                <g
                  ref={tokRef}
                  className="tok"
                  id="tok"
                  transform={
                    layoutMode === "wide"
                      ? `translate(${lanePt(activeDevs[0], 7, "R")[0]} ${lanePt(activeDevs[0], 7, "R")[1]})`
                      : `translate(${lanePt(activeDevs[0], 7, "R")[0]} ${lanePt(activeDevs[0], 7, "R")[1]})`
                  }
                >
                  <rect
                    ref={tokRectRef}
                    x={-(layoutMode === "wide" ? WIDE.tw : TALL.tw) / 2}
                    y={-(layoutMode === "wide" ? WIDE.th : TALL.th) / 2}
                    width={layoutMode === "wide" ? WIDE.tw : TALL.tw}
                    height={layoutMode === "wide" ? WIDE.th : TALL.th}
                    rx={8}
                    style={{ fill: LC[7] }}
                  />
                  <text ref={tokTextRef}>Data</text>
                  <g
                    className="bdg"
                    transform={`translate(${((layoutMode === "wide" ? WIDE.tw : TALL.tw) / 2 - 2).toFixed(1)} ${(-(layoutMode === "wide" ? WIDE.th : TALL.th) / 2 + 1).toFixed(1)})`}
                  >
                    <circle r={9} />
                    <text>✕</text>
                  </g>
                </g>

                {/* Action Bubble */}
                <g ref={bubRef} className="bub" style={{ display: "none" }}>
                  <rect ref={bubRectRef} rx={12} />
                  <text ref={bubTextRef} y={1} />
                </g>
              </svg>
            </div>

            {/* Legend */}
            <div className="vz41-legend" aria-hidden="true">
              <span>
                <i className="ltok" />
                What is travelling
              </span>
              <span>
                <i className="lact" />
                Layer working now
              </span>
              <span>
                <i className="lvis" />
                Layer already used
              </span>
              <span>
                <i className="ltr" />
                Reads the header you tapped
              </span>
            </div>

            {/* Prediction Prompt Card */}
            {showPred && (
              <div className="vz41-pred">
                <b>
                  Will the {fw === "basic" ? "basic firewall" : "web application firewall (WAF)"} stop this attack?
                </b>
                <div className="vz41-chips">
                  <button
                    type="button"
                    className="vz41-chip"
                    style={{ "--c": "#34d399" } as React.CSSProperties}
                    onClick={() => {
                      setPred("stop");
                      handleSend();
                    }}
                  >
                    <i></i>
                    Yes, it stops it
                  </button>
                  <button
                    type="button"
                    className="vz41-chip"
                    style={{ "--c": "#f87171" } as React.CSSProperties}
                    onClick={() => {
                      setPred("pass");
                      handleSend();
                    }}
                  >
                    <i></i>
                    No, it gets through
                  </button>
                </div>
              </div>
            )}

            {/* Milestone Steps Row matching previous visualization */}
            <div className="vz41-stepsrow">
              {/* Task 1 */}
              <div
                className={`vz41-st ${done[0] ? "d" : ""}`}
                onClick={() => handleTaskClick(0)}
                title="Click to test Task 1"
              >
                <span className="vz41-step-ic">
                  <Icon name={done[0] ? "ic-check" : "ic-radar"} size={13} />
                </span>
                <div>
                  <b>1. Wrap and unwrap</b>
                  <span>Send a normal request.</span>
                </div>
              </div>

              {/* Task 2 */}
              <div
                className={`vz41-st ${done[1] ? "d" : ""}`}
                onClick={() => handleTaskClick(1)}
                title="Click to test Task 2"
              >
                <span className="vz41-step-ic">
                  <Icon name={done[1] ? "ic-check" : "ic-radar"} size={13} />
                </span>
                <div>
                  <b>2. Pause at MAC swap</b>
                  <span>Pause where router rewrites L2.</span>
                </div>
              </div>

              {/* Task 3 */}
              <div
                className={`vz41-st ${done[2] ? "d" : ""}`}
                onClick={() => handleTaskClick(2)}
                title="Click to test Task 3"
              >
                <span className="vz41-step-ic">
                  <Icon name={done[2] ? "ic-check" : "ic-radar"} size={13} />
                </span>
                <div>
                  <b>3. Trace a header</b>
                  <span>Tap a header in the strip.</span>
                </div>
              </div>

              {/* Task 4 */}
              <div
                className={`vz41-st ${done[3] ? "d" : ""}`}
                onClick={() => handleTaskClick(3)}
                title="Click to test Task 4"
              >
                <span className="vz41-step-ic">
                  <Icon name={done[3] ? "ic-check" : "ic-radar"} size={13} />
                </span>
                <div>
                  <b>4. Deliver it encrypted</b>
                  <span>Send with Encryption On.</span>
                </div>
              </div>

              {/* Task 5 */}
              <div
                className={`vz41-st ${done[4] ? "d" : ""}`}
                onClick={() => handleTaskClick(4)}
                title="Click to test Task 5"
              >
                <span className="vz41-step-ic">
                  <Icon name={done[4] ? "ic-check" : "ic-radar"} size={13} />
                </span>
                <div>
                  <b>5. Stop a hidden attack</b>
                  <span>Block attack with WAF.</span>
                </div>
              </div>
            </div>

            {/* Tip Box */}
            <div className="vz41-tip">
              <b>TIP</b>
              <span>{currentTip}</span>
            </div>
          </div>
        </section>

        {/* Right Sidebar: Header Inspector */}
        <aside className="vz41-right">
          <section className="vz41-sidecard">
            <div className="vz41-sidehead">
              <b className="vz41-sidehead-b">HEADER<br /> INSPECTOR</b>
              <span className="vz41-hop">
                {activeWaypoint && isSending
                  ? `${unitOf(activeWaypoint.st, activeWaypoint).toUpperCase()} · ${where(activeWaypoint).toUpperCase()}`
                  : "NOT SENT"}
              </span>
            </div>

            <div className="vz41-hdr">
              {!activeWaypoint?.st.data ? (
                <div className="empty">
                  Press Send request. Each layer’s header appears here as it is added.
                </div>
              ) : (
                <>
                  {activeWaypoint.st.hdr.map((x, idx) => {
                    const onWire = !!activeWaypoint.wire || activeWaypoint.L === 1;
                    if (x.k === "eth") {
                      return (
                        <div
                          key={`hc-eth-${idx}`}
                          className={`vz41-hc ${activeWaypoint.add === "eth" ? "new" : ""}`}
                          style={{ "--lc": LC[2] } as React.CSSProperties}
                        >
                          <div className="t">
                            <span>L2 · ETHERNET</span>
                            {onWire && <span className="tag v">VISIBLE ON WIRE</span>}
                          </div>
                          <b>
                            MAC {x.src}
                            <br />→ {x.dst}
                          </b>
                          {x.was && activeWaypoint.swap && (
                            <s>was {x.was.src} → {x.was.dst}</s>
                          )}
                        </div>
                      );
                    }
                    if (x.k === "ip") {
                      return (
                        <div
                          key={`hc-ip-${idx}`}
                          className={`vz41-hc ${activeWaypoint.add === "ip" ? "new" : ""}`}
                          style={{ "--lc": LC[3] } as React.CSSProperties}
                        >
                          <div className="t">
                            <span>L3 · IP</span>
                            {onWire && <span className="tag v">VISIBLE ON WIRE</span>}
                          </div>
                          <b>
                            IP {x.src}
                            <br />→ {x.dst}
                            <br />TTL {x.ttl}
                          </b>
                        </div>
                      );
                    }
                    if (x.k === "tcp") {
                      return (
                        <div
                          key={`hc-tcp-${idx}`}
                          className={`vz41-hc ${activeWaypoint.add === "tcp" ? "new" : ""}`}
                          style={{ "--lc": LC[4] } as React.CSSProperties}
                        >
                          <div className="t">
                            <span>L4 · TCP</span>
                            {onWire && <span className="tag v">VISIBLE ON WIRE</span>}
                          </div>
                          <b>port {x.sp} → {x.dp}</b>
                        </div>
                      );
                    }
                    return null;
                  })}

                  {activeWaypoint.st.sess && (
                    <div
                      className={`vz41-hc ${activeWaypoint.add === "sess" ? "new" : ""}`}
                      style={{ "--lc": LC[5] } as React.CSSProperties}
                    >
                      <div className="t">
                        <span>L5 · SESSION</span>
                      </div>
                      <b>{activeWaypoint.st.sess}</b>
                    </div>
                  )}

                  <div
                    className={`vz41-hc ${activeWaypoint.add === "data" ? "new" : ""}`}
                    style={{ "--lc": LC[7] } as React.CSSProperties}
                  >
                    <div className="t">
                      <span>L7 · DATA{activeWaypoint.st.enc ? " (L6 ENCRYPTED)" : ""}</span>
                      {(!!activeWaypoint.wire || activeWaypoint.L === 1) && (
                        <span className={`tag ${activeWaypoint.st.enc ? "h" : "v"}`}>
                          {activeWaypoint.st.enc ? "HIDDEN ON WIRE" : "VISIBLE ON WIRE"}
                        </span>
                      )}
                    </div>
                    <b>{encDataText}</b>
                  </div>
                </>
              )}
            </div>

            <div className="vz41-insnote">
              {activeWaypoint?.wire || activeWaypoint?.L === 1
                ? activeWaypoint?.st.enc
                  ? "On the cable, the content is hidden. The addresses and ports are not."
                  : "On the cable, anyone tapping it can read every line above."
                : "Outer header first. Each one belongs to one layer."}
            </div>
          </section>

          {/* Encapsulation Strip & Travelling Card */}
          <section className="vz41-sidecard vz41-travelcard">
            <div className="vz41-sidehead">
              <b className="vz41-sidehead-b">WHAT IS TRAVELLING</b>
              <span className="vz41-hop">
                {activeWaypoint?.st.data
                  ? `${unitOf(activeWaypoint.st, activeWaypoint).toUpperCase()}${unitOf(activeWaypoint.st, activeWaypoint) === "Bits" ? " · SIGNALS" : ""}`
                  : "NOT SENT"}
              </span>
            </div>

            <div className="vz41-units">
              {(["Data", "Segment", "Packet", "Frame", "Bits"] as const).map((uName) => {
                const ucMap = { Data: LC[7], Segment: LC[4], Packet: LC[3], Frame: LC[2], Bits: LC[1] };
                const isCurrentUnit = activeWaypoint?.st.data && unitOf(activeWaypoint.st, activeWaypoint) === uName;
                return (
                  <span
                    key={uName}
                    className={isCurrentUnit ? "on" : ""}
                    style={{ "--uc": ucMap[uName] } as React.CSSProperties}
                  >
                    {uName}
                  </span>
                );
              })}
            </div>

            <div
              className={`vz41-env ${activeWaypoint && unitOf(activeWaypoint.st, activeWaypoint) === "Bits" ? "bits" : ""}`}
            >
              {activeWaypoint?.st.data ? (
                <>
                  {activeWaypoint.st.hdr.map((x, idx) => {
                    if (x.k === "eth") {
                      return (
                        <button
                          key={`eth-${idx}`}
                          type="button"
                          className={`seg ${activeWaypoint.add === "eth" ? "new" : ""} ${trace === "eth" ? "on" : ""}`}
                          onClick={() => handleTraceHeader("eth")}
                          style={{ "--lc": LC[2], "--g": 2 } as React.CSSProperties}
                        >
                          <b>ETH · L2</b>
                          <span>→ {x.dst}</span>
                        </button>
                      );
                    }
                    if (x.k === "ip") {
                      return (
                        <button
                          key={`ip-${idx}`}
                          type="button"
                          className={`seg ${activeWaypoint.add === "ip" ? "new" : ""} ${trace === "ip" ? "on" : ""}`}
                          onClick={() => handleTraceHeader("ip")}
                          style={{ "--lc": LC[3], "--g": 2.2 } as React.CSSProperties}
                        >
                          <b>IP · L3</b>
                          <span>→ {x.dst}</span>
                        </button>
                      );
                    }
                    if (x.k === "tcp") {
                      return (
                        <button
                          key={`tcp-${idx}`}
                          type="button"
                          className={`seg ${activeWaypoint.add === "tcp" ? "new" : ""} ${trace === "tcp" ? "on" : ""}`}
                          onClick={() => handleTraceHeader("tcp")}
                          style={{ "--lc": LC[4], "--g": 1.5 } as React.CSSProperties}
                        >
                          <b>TCP · L4</b>
                          <span>→ :{x.dp}</span>
                        </button>
                      );
                    }
                    return null;
                  })}

                  <button
                    type="button"
                    className={`seg ${activeWaypoint.add === "data" ? "new" : ""} ${trace === "data" ? "on" : ""}`}
                    onClick={() => handleTraceHeader("data")}
                    style={{ "--lc": LC[7], "--g": 3 } as React.CSSProperties}
                  >
                    <b>DATA · L7</b>
                    <span>{encDataText}</span>
                  </button>

                  {activeWaypoint.st.hdr.length > 0 && activeWaypoint.st.hdr[0].k === "eth" && (
                    <button
                      type="button"
                      className="seg"
                      style={{ "--lc": LC[2], "--g": 0.7 } as React.CSSProperties}
                    >
                      <b>ETH · L2</b>
                      <span>check</span>
                    </button>
                  )}
                </>
              ) : (
                <div className="empty">
                  No packet on the wire yet. Press Send to trace.
                </div>
              )}
            </div>

            <div className="vz41-insnote">
              Tap any header to trace who reads it across network devices.
            </div>
          </section>
          <SimulationLog event={banner.title + " — " + banner.desc} />
        </aside>
      </main>

      {/* 3. Footer Navigation Bar matching previous visualizations */}
      <footer className="vz41-foot">
        <Link href={stageHref({ id: topicId }, "concept")} className="btn vz41-back">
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

export default VisualizeScreen41;

