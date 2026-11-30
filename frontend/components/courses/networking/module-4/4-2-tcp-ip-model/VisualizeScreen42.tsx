"use client";

import { SimulationLog } from "../../shared/simulationFeedback";
import React, { useEffect, useRef, useState, useCallback } from "react";
import Link from "next/link";
import { stageHref } from "@/lib/learn";
import type { TopicScreenProps } from "@/components/courses/networking/shared/topicScreen";
import { Icon } from "@/components/Icon";
import { StepTracker } from "@/components/courses/networking/shared/StepTracker";
import { StageContinue } from "@/components/courses/networking/shared/StageContinue";
import "./visualize42.css";
import "../../visualize-actions.css";

/* ---------- TCP/IP Layers ---------- */
const LC: Record<number, string> = {
  4: "#6d5dfc",
  3: "#ef8a2a",
  2: "#c99a05",
  1: "#14a87f",
};

const LN: Record<number, string> = {
  4: "Application",
  3: "Transport",
  2: "Internet",
  1: "Link",
};

const LT: Record<number, string> = {
  4: "App",
  3: "Trans",
  2: "Inet",
  1: "Link",
};

const OSI: Record<number, string> = {
  4: "OSI 5–7",
  3: "OSI 4",
  2: "OSI 3",
  1: "OSI 1–2",
};

const JOB: Record<number, string> = {
  4: "Apps exchange messages, such as HTTP and DNS. Covers OSI layers 5, 6 and 7.",
  3: "Delivers data to the right app with a port number, using TCP or UDP. Same as OSI layer 4.",
  2: "Addresses packets and routes them across networks with IP. Same as OSI layer 3.",
  1: "Sends frames across one local network, such as Ethernet or Wi-Fi. Covers OSI layers 1 and 2.",
};

/* ---------- Links Info ---------- */
interface LinkDef {
  n: string;
  s: string;
  f: string;
  sig: string;
  c: string;
  mac: boolean;
}

const LK: Record<string, LinkDef> = {
  eth: { n: "Ethernet cable", s: "Ethernet", f: "Ethernet frame", sig: "electrical signals", c: "#2a86ec", mac: true },
  wifi: { n: "Wi-Fi", s: "Wi-Fi", f: "Wi-Fi (802.11) frame", sig: "radio waves", c: "#0ea5b7", mac: true },
  fibre: { n: "Fibre", s: "Fibre", f: "Ethernet frame over fibre", sig: "pulses of light", c: "#ef5b3c", mac: true },
  mobile: { n: "Mobile data", s: "Mobile", f: "Mobile (5G) radio frame", sig: "mobile radio", c: "#9b5cf6", mac: false },
};

const ORDER = ["eth", "wifi", "fibre", "mobile"] as const;
const DEFAULT_LINKS = ["wifi", "fibre", "eth"];
const HM = [
  ["3C:52:82:1A:9F:01", "3C:52:82:1A:9F:FE"],
  ["7A:10:44:02:00:01", "7A:10:44:02:00:02"],
  ["5E:00:53:2A:10:01", "5E:00:53:2A:10:19"],
];

/* ---------- Addresses ---------- */
interface AddrSpec {
  lap: string;
  srv: string;
  fake: string;
  ans: string;
  hdr: number;
  ttl: string;
}

const ADDR: Record<string, AddrSpec> = {
  "4": { lap: "198.51.100.10", srv: "203.0.113.25", fake: "192.0.2.66", ans: "203.0.113.80", hdr: 20, ttl: "TTL" },
  "6": { lap: "2001:db8:10::a", srv: "2001:db8:200::25", fake: "2001:db8:66::66", ans: "2001:db8:200::80", hdr: 40, ttl: "Hop limit" },
};

/* ---------- Devices ---------- */
interface BaseDevice {
  k: "s" | "r" | "d" | "g";
  name: string;
  role: string;
  top: number;
}

/* A device placed in the current layout: c / w in the wide layout, y0 in the tall one */
interface Dev extends BaseDevice {
  id: "lap" | "r1" | "r2" | "srv";
  sub: string;
  c?: number;
  w?: number;
  y0?: number;
}

/* One message of the exchange (SYN, GET /, Query, ...) */
interface Msg {
  name: string;
  dir: string;
  ip: { src: string; dst: string };
  l4: { p: string; sp: number; dp: number; fl?: string };
  app?: { p: string; t: string };
}

const BASE: Record<string, BaseDevice> = {
  lap: { k: "s", name: "Laptop", role: "SENDER", top: 4 },
  r1: { k: "r", name: "Router 1", role: "LINK + INTERNET", top: 2 },
  r2: { k: "r", name: "Router 2", role: "LINK + INTERNET", top: 2 },
  srv: { k: "d", name: "Server", role: "RECEIVER", top: 4 },
};

const ORD = ["lap", "r1", "r2", "srv"] as const;

/* ---------- Geometries ---------- */
const WIDE = {
  vb: [1100, 400] as [number, number],
  RH: 40,
  RG: 48,
  TOP: 70,
  WY: 290,
  NR: 22,
  LO: 50,
  tw: 92,
  th: 26,
  c: { lap: 130, r1: 430, r2: 700, srv: 990 } as Record<string, number>,
  w: { lap: 130, r1: 100, r2: 100, srv: 130 } as Record<string, number>,
  ghost: [565, 110] as [number, number],
};

const TALL = {
  vb: 400,
  BH: 150,
  TX: 96,
  TR: 340,
  WX: 42,
  NR: 16,
  tw: 68,
  th: 24,
  CW: (340 - 96) / 4,
};

/* ---------- Waypoint & Snapshot Interfaces ---------- */
interface WaypointState {
  mi: number;
  name: string;
  dir: string;
  app: { p: string; t: string } | null;
  l4: { p: string; sp: number; dp: number; fl?: string } | null;
  ip: { v: string; src: string; dst: string; ttl: number } | null;
  link: { t: string; h: number; src: string | null; dst: string | null } | null;
  vis: Record<string, Record<number, number>>;
}

interface Waypoint {
  x: number;
  y: number;
  st: WaypointState;
  dw: number;
  ta: number;
  tl: number;
  dev?: string;
  L?: number;
  wire?: boolean;
  near?: string;
  tag?: string;
  add?: string;
  jump?: boolean;
  msg?: [string, string, string?];
  k?: string;
  fail?: number;
  cap?: { h: number; mi: number };
  end?: string;
}

const TIPS = [
  "Choose Website and send. Watch SYN, SYN-ACK and ACK before any data moves.",
  "Choose Name lookup and send. UDP skips the handshake.",
  "Tap a link chip under the map to change it, then send again.",
  "After a run, tap a packet in the capture, then move the capture to another hop.",
  "Set Sender address to Faked and send.",
];

export function VisualizeScreen42({
  topicId = "4-2",
  continueHref = "/learn/modules/networking/lesson?topic=4-2&stage=game",
  tracker = {
    label: "NETWORKING · MODULE 04 · TOPIC 4.2",
    exitHref: "/learn/modules/networking#module-4",
    xp: 40,
  },
}: Partial<TopicScreenProps> = {}) {
  /* Simulation State */
  const [app, setApp] = useState<"web" | "dns">("web");
  const [ipv, setIpv] = useState<"4" | "6">("4");
  const [spoof, setSpoof] = useState(false);
  const [osi, setOsi] = useState(false);
  const [speed, setSpeed] = useState(2);
  const [links, setLinks] = useState<string[]>(DEFAULT_LINKS.slice());
  const [capHop, setCapHop] = useState(0);
  const [capSel, setCapSel] = useState<number | null>(null);
  const [pred, setPred] = useState<"yes" | "no" | null>(null);
  const [predAsked, setPredAsked] = useState(false);
  const [showPred, setShowPred] = useState(false);

  /* Playback & Layout State */
  const [layoutMode, setLayoutMode] = useState<"wide" | "tall">("wide");
  const [isPlaying, setIsPlaying] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [banner, setBanner] = useState<{ title: string; desc: string; kind?: "ok" | "warn" | "bad" }>({
    title: "Ready",
    desc: "Press Send request to start. Tap any layer to see its job.",
    kind: "ok",
  });
  const [done, setDone] = useState<boolean[]>([false, false, false, false, false]);
  const [linkRuns, setLinkRuns] = useState<Set<string>>(new Set());
  const [viewed, setViewed] = useState<Record<number, Record<number, WaypointState>>>({});

  /* Refs */
  const waypointsRef = useRef<Waypoint[]>([]);
  const clockRef = useRef(0);
  const lastTimeRef = useRef(0);
  const animTokenRef = useRef(0);
  const activeWaypointRef = useRef<Waypoint | null>(null);
  const tokRef = useRef<SVGGElement | null>(null);
  const bubRef = useRef<SVGGElement | null>(null);
  const bubTextRef = useRef<SVGTextElement | null>(null);
  const bubRectRef = useRef<SVGRectElement | null>(null);
  const flowRefs = useRef<(SVGPathElement | null)[]>([null, null, null]);
  const nodePillRef = useRef<Record<string, SVGTextElement | null>>({});
  const nodeRef = useRef<Record<string, SVGGElement | null>>({});
  const rowRefs = useRef<Record<string, SVGGElement | null>>({});

  /* Responsive layout watcher */
  useEffect(() => {
    const checkLayout = () => {
      setLayoutMode(window.innerWidth <= 600 ? "tall" : "wide");
    };
    checkLayout();
    window.addEventListener("resize", checkLayout);
    return () => window.removeEventListener("resize", checkLayout);
  }, []);

  /* Geometry calculation helpers */
  const getDevs = useCallback((): Dev[] => {
    return ORD.map((id, i): Dev => {
      const d = { id, ...BASE[id] };
      const sub = id === "lap" ? ADDR[ipv].lap : id === "srv" ? ADDR[ipv].srv : "reads IP";
      if (layoutMode === "wide") {
        return { ...d, c: WIDE.c[id], w: WIDE.w[id], sub };
      }
      return { ...d, y0: 10 + i * TALL.BH, sub };
    });
  }, [ipv, layoutMode]);

  const D = useCallback((id: string) => {
    return getDevs().find((d) => d.id === id)!;
  }, [getDevs]);

  const hopOf = (a: string, b: string) => {
    const i = ORD.indexOf(a as typeof ORD[number]);
    const j = ORD.indexOf(b as typeof ORD[number]);
    return j < 0 || i < 0 ? -1 : Math.min(i, j);
  };

  const side = (id: string, other: string) => {
    if (id === "lap") return "R";
    if (id === "srv") return "L";
    if (other === "ghost") return "L";
    return ORD.indexOf(other as typeof ORD[number]) < ORD.indexOf(id as typeof ORD[number]) ? "L" : "R";
  };

  const rowTop = (l: number) => WIDE.TOP + (4 - l) * WIDE.RG;

  const rowBox = useCallback((d: ReturnType<typeof getDevs>[number], l: number) => {
    if (layoutMode === "wide") {
      return { x: d.c! - d.w! / 2, y: rowTop(l), w: d.w!, h: WIDE.RH };
    }
    return { x: TALL.TX + (l - 1) * TALL.CW, y: d.y0! + 48, w: TALL.CW - 4, h: 38 };
  }, [layoutMode]);

  const lanePt = useCallback((d: ReturnType<typeof getDevs>[number], l: number, s: string): [number, number] => {
    if (layoutMode === "wide") {
      return [s === "L" ? d.c! - d.w! / 2 - WIDE.LO : d.c! + d.w! / 2 + WIDE.LO, rowTop(l) + WIDE.RH / 2];
    }
    const b = rowBox(d, l);
    return [b.x + b.w / 2, s === "L" ? d.y0! + 33 : d.y0! + 101];
  }, [layoutMode, rowBox]);

  const wirePt = useCallback((d: ReturnType<typeof getDevs>[number], s: string): [number, number] => {
    return layoutMode === "wide" ? [lanePt(d, 1, s)[0], WIDE.WY] : [TALL.WX, s === "L" ? d.y0! + 33 : d.y0! + 101];
  }, [layoutMode, lanePt]);

  const nodePt = useCallback((d: ReturnType<typeof getDevs>[number]): [number, number] => {
    return layoutMode === "wide" ? [d.c!, WIDE.WY] : [TALL.WX, d.y0! + 65];
  }, [layoutMode]);

  const ghostPt = useCallback((): [number, number] => {
    return layoutMode === "wide" ? WIDE.ghost.slice() as [number, number] : [372, D("r2").y0! + 65];
  }, [layoutMode, D]);

  const hopMid = useCallback((h: number) => {
    const a = D(ORD[h]);
    const b = D(ORD[h + 1]);
    return layoutMode === "wide"
      ? { chip: [(a.c! + b.c!) / 2, WIDE.WY + 32], cap: [(a.c! + b.c!) / 2, WIDE.WY + 58] }
      : { chip: [TALL.TX + 52, a.y0! + 128], cap: [TALL.TX + 170, a.y0! + 128] };
  }, [layoutMode, D]);

  /* Pulse device node on packet event */
  const pulse = useCallback((id: string) => {
    const el = nodeRef.current[id];
    if (!el) return;
    el.classList.remove("hot");
    try {
      void (el as SVGGraphicsElement).getBBox();
    } catch {}
    el.classList.add("hot");
  }, []);

  /* Park token at sender layer when idle */
  const parkToken = useCallback(() => {
    const devs = getDevs();
    const lapDev = devs.find((d) => d.id === "lap");
    if (!lapDev) return;
    const p = lanePt(lapDev, app === "web" ? 3 : 4, "R");
    const tok = tokRef.current;
    if (!tok) return;
    tok.setAttribute("transform", `translate(${p[0]} ${p[1]})`);
    tok.setAttribute("class", "tok");
    const r = tok.querySelector("rect");
    if (r) r.style.fill = LC[app === "web" ? 3 : 4];
    const txt = tok.querySelector("text");
    if (txt) txt.textContent = app === "web" ? "SYN" : "Query";
  }, [getDevs, app, lanePt]);

  /* Keep token parked when idle */
  useEffect(() => {
    if (!isSending) {
      parkToken();
    }
  }, [parkToken, isSending, layoutMode, app]);

  /* Message and Plan Generators */
  const messages = useCallback((): Msg[] => {
    const A = ADDR[ipv];
    const fwd = { src: spoof ? A.fake : A.lap, dst: A.srv };
    const back = { src: A.srv, dst: spoof ? A.fake : A.lap };
    const rd = spoof ? "g" : "r";

    if (app === "web") {
      const m: Msg[] = [
        { name: "SYN", dir: "f", ip: fwd, l4: { p: "TCP", sp: 51514, dp: 443, fl: "SYN" } },
        { name: "SYN-ACK", dir: rd, ip: back, l4: { p: "TCP", sp: 443, dp: 51514, fl: "SYN, ACK" } },
      ];
      if (!spoof) {
        m.push(
          { name: "ACK", dir: "f", ip: fwd, l4: { p: "TCP", sp: 51514, dp: 443, fl: "ACK" } },
          { name: "GET /", dir: "f", ip: fwd, l4: { p: "TCP", sp: 51514, dp: 443, fl: "PSH, ACK" }, app: { p: "HTTP", t: "GET / HTTP/1.1" } },
          { name: "200 OK", dir: "r", ip: back, l4: { p: "TCP", sp: 443, dp: 51514, fl: "PSH, ACK" }, app: { p: "HTTP", t: "200 OK + the page" } }
        );
      }
      return m;
    }

    return [
      { name: "Query", dir: "f", ip: fwd, l4: { p: "UDP", sp: 50111, dp: 53 }, app: { p: "DNS", t: "Where is shop.example?" } },
      { name: "Answer", dir: rd, ip: back, l4: { p: "UDP", sp: 53, dp: 50111 }, app: { p: "DNS", t: "shop.example = " + A.ans } },
    ];
  }, [app, ipv, spoof]);

  const frame = useCallback((h: number, from: string) => {
    const t = links[h];
    const fw = ORD.indexOf(from as typeof ORD[number]) <= h;
    const m = HM[h];
    return {
      t,
      h,
      src: LK[t].mac ? (fw ? m[0] : m[1]) : null,
      dst: LK[t].mac ? (fw ? m[1] : m[0]) : null,
    };
  }, [links]);

  const generatePlan = useCallback(() => {
    const A = ADDR[ipv];
    const ms = messages();
    const S: WaypointState = { mi: 0, name: "", dir: "", app: null, l4: null, ip: null, link: null, vis: {} };
    let end: string | undefined;
    const W: Waypoint[] = [];

    const snap = () => JSON.parse(JSON.stringify(S));
    const wp = (p: [number, number], o: Partial<Waypoint> = {}) => {
      o.x = p[0];
      o.y = p[1];
      o.st = snap();
      o.dw = o.dw || (o.msg ? 900 : S.mi > 0 ? 150 : 260);
      W.push(o as Waypoint);
    };

    const at = (id: string, l: number, s: string, o: Partial<Waypoint> = {}) => {
      S.vis[id] = S.vis[id] || {};
      S.vis[id][l] = 1;
      o.dev = id;
      o.L = l;
      wp(lanePt(D(id), l, s), o);
    };

    const wire = (id: string, s: string, o: Partial<Waypoint> = {}) => {
      o.wire = true;
      o.near = id;
      wp(wirePt(D(id), s), o);
    };

    const fs = (t: string) => LK[t].s + " frame";
    const ipn = "IPv" + ipv;

    ms.forEach((m, k) => {
      const path = m.dir === "f" ? ["lap", "r1", "r2", "srv"] : m.dir === "r" ? ["srv", "r2", "r1", "lap"] : ["srv", "r2", "ghost"];
      const s0 = path[0];
      const out = side(s0, path[1]);
      const first = k === 0;
      const nm = D(s0).name;

      Object.assign(S, { mi: k, name: m.name, dir: m.dir, app: null, l4: null, ip: null, link: null, vis: {} });
      let o: Partial<Waypoint> = {};

      if (m.app) {
        S.app = m.app;
        o = { tag: m.app.p + " " + (m.dir === "f" ? "request" : "reply"), add: "app", jump: k > 0 };
        if (m.name === "Query") o.msg = [nm + " · Application", "The app asks DNS: where is shop.example?"];
        if (m.name === "GET /") o.msg = [nm + " · Application", "The connection is open, so the app can send its HTTP request."];
        if (m.name === "200 OK") o.msg = [nm + " · Application", "The web server answers with the page."];
        if (m.name === "Answer") o.msg = [nm + " · Application", "The DNS server looks up the name and writes the answer."];
        at(s0, 4, out, o);
      }

      S.l4 = { ...m.l4 };
      o = { add: "l4", tag: m.l4.p === "TCP" ? "TCP " + m.l4.fl : "+ UDP :" + m.l4.dp, jump: k > 0 && !m.app };
      if (m.name === "SYN") o.msg = ["Laptop · Transport", "The app wants a page, but TCP must open a connection first. It sends SYN."];
      if (m.name === "SYN-ACK") o.msg = ["Server · Transport", "Port 443 is open. The server replies SYN-ACK."];
      if (m.name === "ACK") o.msg = ["Laptop · Transport", "ACK completes the three-way handshake. The connection is open."];
      if (m.name === "Query") o.msg = ["Laptop · Transport", "UDP adds the ports and sends at once. No handshake."];
      at(s0, 3, out, o);

      S.ip = { v: ipv, src: m.ip.src, dst: m.ip.dst, ttl: 64 };
      o = { add: "ip", tag: "+ " + ipn };
      if (first) {
        o.msg = spoof
          ? ["Laptop · Internet", "The " + ipn + " header claims it comes from " + A.fake + ". Nothing checks this.", "warn"]
          : ["Laptop · Internet", "An " + ipn + " header is added: from " + m.ip.src + " to " + m.ip.dst + "."];
      }
      if (first && spoof) {
        o.k = "warn";
        o.tag = "fake sender";
      }
      at(s0, 2, out, o);

      S.link = frame(hopOf(s0, path[1]), s0);
      o = { add: "link", tag: "+ " + fs(S.link.t) };
      if (first) o.msg = ["Laptop · Link", "The packet is wrapped in a " + LK[S.link.t].f + " and sent as " + LK[S.link.t].sig + "."];
      at(s0, 1, out, o);

      for (let i = 1; i < path.length; i++) {
        const pv = path[i - 1];
        const d = path[i];
        const h = hopOf(pv, d);
        wire(pv, side(pv, d), h >= 0 ? { cap: { h, mi: k }, dw: 120 } : { dw: 120 });

        if (d === "ghost") {
          wp(layoutMode === "wide" ? ghostPt() : [TALL.TR - TALL.tw / 2, ghostPt()[1]], {
            dev: "ghost",
            fail: 1,
            tag: m.name + " to the wrong place",
            k: "bad",
            msg: [
              "Someone else",
              m.dir === "g" && app === "web" ? "It gets a SYN-ACK it never asked for. The laptop never hears back." : "It gets a DNS answer it never asked for.",
              "bad",
            ],
          });
          end = "spoof";
          break;
        }

        const is = side(d, pv);
        wire(d, is, { dw: 100 });

        if (d === "r1" || d === "r2") {
          const rn = D(d).name;
          const lt = S.link!.t;
          at(d, 1, is, { tag: "− " + fs(lt) });
          S.link = null;
          S.ip!.ttl--;
          o = { add: "ip", tag: A.ttl + " " + (S.ip!.ttl + 1) + " → " + S.ip!.ttl };
          if (first && d === "r1") o.msg = [rn + " · Internet", "It reads the destination IP and lowers the " + A.ttl + ". Nothing else in the packet changes."];
          if (m.dir === "g" && d === "r2") {
            o.msg = [rn + " · Internet", "The reply is routed toward " + A.fake + ", not the laptop.", "warn"];
            o.k = "warn";
            o.tag = "→ " + A.fake;
          }
          at(d, 2, is, o);

          const nx = path[i + 1];
          const os = side(d, nx);
          at(d, 2, os, { dw: 100 });
          if (nx === "ghost") S.link = { t: "route", h: -1, src: null, dst: null };
          else S.link = frame(hopOf(d, nx), d);
          o = { add: "link", tag: nx === "ghost" ? "+ new frame" : "+ " + fs(S.link.t) };
          if (first && nx !== "ghost") {
            const ch = S.link.t !== lt;
            o.msg = [rn + " · Link", ch ? "A new " + LK[S.link.t].f + " for the next link. The IP packet inside is the same." : "A new frame for the next link. The link type is the same, but the frame is new."];
          }
          at(d, 1, os, o);
        } else {
          const rn = D(d).name;
          at(d, 1, is, { tag: "bits in" });
          S.link = null;
          at(d, 2, is, { tag: "IP is mine", msg: first ? [rn + " · Internet", "The destination IP matches, so the frame is removed and the packet goes up."] : undefined });
          S.ip = null;

          o = { tag: m.l4.p === "TCP" ? m.l4.fl + " received" : "UDP :" + m.l4.dp };
          if (m.name === "SYN-ACK") o.msg = ["Laptop · Transport", "SYN-ACK arrived. The laptop answers with ACK."];
          if (m.name === "ACK") {
            o.msg = ["Server · Transport", "The handshake is done. Both sides are ready."];
            o.tag = "connection open";
            o.k = "ok";
          }
          if (m.name === "SYN") o.msg = ["Server · Transport", "SYN received at port 443."];
          if (!m.app && k === ms.length - 1) o.dw = 1400;
          at(d, 3, is, o);

          if (m.app) {
            S.l4 = null;
            o = { tag: m.app.p + " read" };
            if (m.name === "GET /") o.msg = ["Server · Application", "The web server reads GET /."];
            if (m.name === "Query") o.msg = ["Server · Application", "The DNS server reads the question."];
            if (m.name === "200 OK") {
              o.msg = ["Laptop · Application", "The page arrived: down four layers, across three links, up four layers."];
              o.tag = "page shown";
              o.k = "ok";
              end = "tcp";
            }
            if (m.name === "Answer") {
              o.msg = ["Laptop · Application", "The answer arrived after one message each way."];
              o.tag = "answer shown";
              o.k = "ok";
              end = "udp";
            }
            at(d, 4, is, o);
          }
        }
      }
    });

    if (W.length > 0) {
      W[W.length - 1].end = end;
      W[W.length - 1].dw = 1400;
    }

    // Compute timestamps
    let t = 0;
    W.forEach((w, idx) => {
      if (idx) {
        const p = W[idx - 1];
        t += w.jump ? 220 : Math.max(150, Math.hypot(w.x - p.x, w.y - p.y) * 2);
      }
      w.ta = t;
      t += w.dw;
      w.tl = t;
    });

    waypointsRef.current = W;
    return W;
  }, [ADDR, D, frame, ghostPt, hopOf, ipv, lanePt, layoutMode, messages, side, spoof, wirePt]);

  /* Task outcome handler */
  const handleOutcome = useCallback((kind: string) => {
    const A = ADDR[ipv];
    let t = "";
    let x = "";
    let k: "ok" | "warn" | "bad" = "ok";

    setDone((prev) => {
      const next = [...prev];
      if (kind === "tcp") {
        t = "Page delivered";
        x = "SYN, SYN-ACK, ACK, then the request and the reply. The IP packet crossed " + links.map((l) => LK[l].s).join(", ") + " unchanged except the " + A.ttl + ".";
        next[0] = true;
      }
      if (kind === "udp") {
        t = "Name looked up";
        x = "One question, one answer, no handshake. Faster, but nothing checks it arrived.";
        next[1] = true;
      }
      if (kind === "spoof") {
        t = app === "web" ? "The connection never opens" : "The reply went to someone else";
        x = app === "web"
          ? "IP never checked the sender address. The SYN-ACK went to " + A.fake + ", so the handshake could not finish."
          : "IP never checked the sender address. The server answered " + A.fake + ". Attackers use this to aim replies at a victim.";
        k = "bad";
        next[4] = true;
      }
      if (pred !== null && kind === "spoof") {
        x = (pred === "no" ? "You called it. " : "Not what you predicted. ") + x;
        setPred(null);
      }
      if (kind !== "spoof") {
        const currentLinksKey = links.join();
        setLinkRuns((prevSet) => {
          const nextSet = new Set(prevSet);
          nextSet.add(currentLinksKey);
          if (nextSet.size > 1 && !next[2]) {
            next[2] = true;
            x += " You sent it over two different link setups.";
          }
          return nextSet;
        });
      }
      return next;
    });

    setBanner({ title: t, desc: x, kind: k });
  }, [ADDR, app, ipv, links, pred]);

  /* Helper to get unit label */
  const unitOf = (st: WaypointState, w: Waypoint) => {
    if (w.wire || st.link) return "Frame";
    if (st.ip) return "Packet";
    if (st.l4) return st.l4.p === "TCP" ? "Segment" : "Datagram";
    return "Message";
  };

  const whereText = (w: Waypoint) => {
    if (w.wire) return "On the " + (w.st.link && LK[w.st.link.t] ? LK[w.st.link.t].s : "link");
    if (w.dev === "ghost") return "Someone else";
    return D(w.dev!).name + " · " + LN[w.L!];
  };

  const colorOf = (w: Waypoint) => {
    if (w.wire || w.dev === "ghost") return w.st.link && LK[w.st.link.t] ? LK[w.st.link.t].c : "#ed626b";
    return LC[w.L!];
  };

  /* Render Animation Frame */
  const renderFrame = useCallback((now: number) => {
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
      if (!n.jump) {
        const f = Math.min(1, (now - w.tl) / (n.ta - w.tl));
        x = w.x + (n.x - w.x) * f;
        y = w.y + (n.y - w.y) * f;
      } else {
        s = Math.max(0, 1 - (now - w.tl) / 200);
      }
    }
    if (i === 0 || w.jump) {
      s = Math.min(s, Math.min(1, 0.5 + 0.5 * (now - w.ta) / 220));
    }

    const dead = !!(w.fail && lastStop);
    const tok = tokRef.current;
    if (tok) {
      tok.setAttribute("transform", `translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${Math.max(0, s).toFixed(3)})`);
      tok.setAttribute("class", "tok" + (dead ? " dead" : ""));
      const r = tok.querySelector("rect");
      if (r) r.style.fill = colorOf(w);
      const txt = tok.querySelector("text");
      if (txt) txt.textContent = w.st.name;
    }

    // Flow line highlighting
    const nx = !lastStop && !dwell ? W[i + 1] : null;
    const liveHop = w.wire && nx && nx.wire ? hopOf(w.near!, nx.near!) : -1;
    for (let h = 0; h < 3; h++) {
      if (flowRefs.current[h]) {
        flowRefs.current[h]!.classList.toggle("live", h === liveHop);
      }
    }

    // Speech bubble
    const bub = bubRef.current;
    if (bub && bubTextRef.current && bubRectRef.current) {
      if (w.tag && (dwell || lastStop) && !w.wire) {
        const tall = layoutMode === "tall";
        const h = tall ? 20 : 24;
        const txt = w.tag;
        const bw = Math.max(tall ? 70 : 96, txt.length * (tall ? 6.4 : 7.2) + 22);
        let bx: number;
        let by: number;

        if (w.dev === "ghost") {
          const g = ghostPt();
          bx = tall ? TALL.TR - bw / 2 + 20 : g[0];
          by = tall ? g[1] + 34 : 22;
        } else {
          const d = D(w.dev!);
          if (tall) {
            bx = TALL.TR - bw / 2;
            by = d.y0! + 9;
          } else {
            bx = Math.max(bw / 2 + 6, Math.min(WIDE.vb[0] - bw / 2 - 6, d.c!));
            by = rowTop(d.top) - 26;
          }
        }

        bubTextRef.current.textContent = txt;
        bubRectRef.current.setAttribute("x", (-bw / 2).toString());
        bubRectRef.current.setAttribute("width", bw.toString());
        bubRectRef.current.setAttribute("y", (-h / 2).toString());
        bubRectRef.current.setAttribute("height", h.toString());
        bub.setAttribute("class", "bub " + (w.k || "info"));
        bub.setAttribute("transform", `translate(${bx.toFixed(1)} ${by})`);
        bub.style.display = "block";
      } else {
        bub.style.display = "none";
      }
    }

    // Direct row class updates matching HTML reference
    const devs = getDevs();
    devs.forEach((d) => {
      for (let l = 1; l <= d.top; l++) {
        const el = rowRefs.current[`${d.id}-${l}`];
        if (el) {
          let c = "row";
          if (w.st.vis[d.id] && w.st.vis[d.id][l]) c += " vis";
          if (w.dev === d.id && w.L === l && (dwell || lastStop)) c += dead ? " fail" : " act";
          el.setAttribute("class", c);
        }
      }
    });

    if (activeWaypointRef.current !== w) {
      activeWaypointRef.current = w;
      setCurrentIndex(i);

      if (w.L === 1 || w.dev === "ghost") {
        pulse(w.dev!);
      } else if (w.wire && w.near) {
        pulse(w.near);
      }

      for (let j = i; j >= 0; j--) {
        if (W[j].msg) {
          setBanner({
            title: W[j].msg![0],
            desc: W[j].msg![1],
            kind: (W[j].msg![2] as "ok" | "warn" | "bad") || "ok",
          });
          break;
        }
      }

      // Update node status pill
      Object.keys(BASE).forEach((id) => {
        const np = nodePillRef.current[id];
        if (np) {
          let tx = "";
          let k = "";
          let reached = false;
          for (let j = 0; j <= i; j++) {
            if (W[j].dev === id) {
              reached = true;
              if (W[j].tag) {
                tx = W[j].tag!;
                k = W[j].k || "info";
              }
            }
          }
          if (!reached) {
            const over = i === W.length - 1;
            tx = over ? "no reply" : "waiting…";
            k = over ? "bad" : "";
          }
          if (id === "lap" && i === W.length - 1 && W[i].end === "spoof") {
            tx = "no reply";
            k = "bad";
          }
          np.textContent = tx;
          np.setAttribute("class", "stt " + k);
        }
      });

      if (w.end) {
        handleOutcome(w.end);
      }
    }
  }, [D, colorOf, getDevs, ghostPt, handleOutcome, hopOf, layoutMode, pulse]);

  /* Animation loop */
  useEffect(() => {
    let animId: number;
    const loop = (ts: number) => {
      if (!isPlaying) return;
      const W = waypointsRef.current;
      if (!W.length) return;

      clockRef.current += (ts - lastTimeRef.current) * speed;
      lastTimeRef.current = ts;
      renderFrame(clockRef.current);

      const endT = W[W.length - 1].tl + 600;
      if (clockRef.current >= endT) {
        setIsPlaying(false);
        return;
      }
      animId = requestAnimationFrame(loop);
    };

    if (isPlaying) {
      lastTimeRef.current = performance.now();
      animId = requestAnimationFrame(loop);
    }
    return () => cancelAnimationFrame(animId);
  }, [isPlaying, speed, renderFrame]);

  /* Start Simulation */
  const handleSend = () => {
    if (spoof && !predAsked && pred === null) {
      setShowPred(true);
      setBanner({
        title: "Make a prediction",
        desc: "The laptop puts a fake sender address in the IP header. Will the reply come back to the laptop?",
        kind: "warn",
      });
      return;
    }
    setShowPred(false);
    if (spoof) setPredAsked(true);

    animTokenRef.current++;
    const W = generatePlan();
    clockRef.current = 0;
    setIsSending(true);
    setIsPlaying(true);
    setCurrentIndex(0);
  };

  /* Step Jumper */
  const handleJump = (k: number) => {
    const W = waypointsRef.current;
    if (!W.length) return;
    const target = Math.max(0, Math.min(W.length - 1, k));
    setIsPlaying(false);
    clockRef.current = W[target].ta;
    renderFrame(clockRef.current);
  };

  /* Reset / Idle State */
  const handleReset = (msg?: string) => {
    setIsPlaying(false);
    setIsSending(false);
    waypointsRef.current = [];
    activeWaypointRef.current = null;
    clockRef.current = 0;
    setCurrentIndex(0);
    setShowPred(false);
    setPred(null);
    for (let h = 0; h < 3; h++) {
      if (flowRefs.current[h]) flowRefs.current[h]!.classList.remove("live");
    }
    const devs = getDevs();
    devs.forEach((d) => {
      for (let l = 1; l <= d.top; l++) {
        const el = rowRefs.current[`${d.id}-${l}`];
        if (el) el.setAttribute("class", "row");
      }
      const np = nodePillRef.current[d.id];
      if (np) {
        np.textContent = "";
        np.setAttribute("class", "stt");
      }
    });
    const bub = bubRef.current;
    if (bub) bub.style.display = "none";
    parkToken();
    setBanner({
      title: "Ready",
      desc: msg || "Press Send request to start. Tap any layer to see its job.",
      kind: "ok",
    });
  };

  /* Interactive Hop Link Toggle */
  const handleCycleLink = (h: number) => {
    const currentLink = links[h];
    const nextIndex = (ORDER.indexOf(currentLink as typeof ORDER[number]) + 1) % ORDER.length;
    const nextLink = ORDER[nextIndex];
    const nextLinks = [...links];
    nextLinks[h] = nextLink;
    setLinks(nextLinks);
    setCapHop(h);
    handleReset("Link " + (h + 1) + " is now " + LK[nextLink].n + ". Send again and compare.");
  };

  /* Layer click */
  const handleRowClick = (id: string, l: number) => {
    const d = D(id);
    const W = waypointsRef.current;
    if (!W.length) {
      setBanner({ title: d.name + " · " + LN[l] + " layer", desc: JOB[l], kind: "ok" });
      return;
    }
    const matching: number[] = [];
    W.forEach((w, idx) => {
      if (w.dev === id && w.L === l) matching.push(idx);
    });
    if (!matching.length) {
      setBanner({
        title: d.name + " · " + LN[l],
        desc: "This run never reaches this layer on the " + d.name.toLowerCase() + ".",
        kind: "warn",
      });
      return;
    }
    const nextIndex = matching.find((i) => i > currentIndex) ?? matching[0];
    handleJump(nextIndex);
  };

  /* Captured packets query */
  const activeWp = activeWaypointRef.current;
  const capturedList = waypointsRef.current.filter((w) => w.cap && w.cap.h === capHop && w.ta <= clockRef.current);
  const selectedCapPacket = capturedList.find((w) => w.cap?.mi === capSel) || (capturedList.length ? capturedList[capturedList.length - 1] : null);

  const handleSelectCap = (mi: number) => {
    setCapSel(mi);
    const w = capturedList.find((x) => x.cap?.mi === mi);
    if (w) {
      setViewed((prev) => {
        const next = { ...prev };
        next[mi] = next[mi] || {};
        next[mi][capHop] = w.st;
        if (Object.keys(next[mi]).length > 1 && !done[3]) {
          setDone((dPrev) => {
            const dNext = [...dPrev];
            dNext[3] = true;
            return dNext;
          });
          setBanner({
            title: "Same packet, two links",
            desc: "The frame changed between hops. The IP packet inside did not, apart from the " + ADDR[ipv].ttl + ".",
            kind: "ok",
          });
        }
        return next;
      });
    }
  };

  /* Task testing click */
  const handleTaskClick = (idx: number) => {
    if (idx === 0) {
      setApp("web");
      setSpoof(false);
      handleReset("Task 1: Shake hands — HTTP over TCP with full 3-way handshake.");
    } else if (idx === 1) {
      setApp("dns");
      setSpoof(false);
      handleReset("Task 2: Skip the handshake — DNS over UDP sends question directly.");
    } else if (idx === 2) {
      handleCycleLink(1);
    } else if (idx === 3) {
      setCapHop((capHop + 1) % 3);
    } else if (idx === 4) {
      setSpoof(true);
      handleReset("Task 5: Fake the sender — Laptop claims to be " + ADDR[ipv].fake + ".");
    }
  };

  const allTasksDone = done.every(Boolean);
  const firstUnfinished = done.findIndex((d) => !d);
  const currentTip = firstUnfinished === -1 ? "All five tasks done. Continue to the game." : TIPS[firstUnfinished];

  const activeDevs = getDevs();
  const A = ADDR[ipv];
  const totalWaypoints = waypointsRef.current.length || 1;

  return (
    <div className="vz42">
      {/* 1. Standard StepTracker Header */}
      <StepTracker
        topicSlug={topicId}
        current="visualize"
        label={tracker.label}
        exitHref={tracker.exitHref}
        progressPct={40}
        xp={done.filter(Boolean).length * 10}
      />

      {/* 2. Main Two-Column Layout */}
      <main className="vz42-app">
        {/* Left Column: Heading, Controls, Diagram, and Tasks */}
        <section className="vz42-left">
          <div className="vz42-heading">
            <div className="vz42-eye">VISUALIZATION · TOPIC 4.2</div>
            <h1>One packet, any link</h1>
            <p className="vz42-sub">
              Send a request across three different links. Tap a link to change it, and capture packets on any hop.
            </p>
          </div>

          <div className="vz42-sim">
            {/* Canvas Bar with Live Indicator & Centered Toolbar */}
            <div className="vz42-canvas-bar">
              <span className="network-ready">
                <i />
                {isPlaying ? "Ready" : isSending ? "PAUSED" : "Ready"}
              </span>

              <div className="vz42-tools">
                <button className="network-viz-secondary"
                  type="button"
                 
                  onClick={handleSend}
                  aria-label="Replay last run"
                  title="Replay last run"
                >Replay</button>
                <button className="network-viz-primary" type="button" onClick={handleSend}>Send</button>
              </div>

              <div className="vz42-pill mono">
                {(app === "web" ? "WEBSITE · TCP" : "DNS · UDP") + " · IPV" + ipv + (spoof ? " · FAKED SENDER" : "")}
              </div>
            </div>

            {/* Simulation Controls */}
            <div className="vz42-controlbar">
              {/* APP */}
              <div className="vz42-controlgroup">
                <span className="vz42-lb">APP</span>
                <div className="vz42-chips">
                  <button
                    type="button"
                    className={`vz42-chip ${app === "web" ? "on" : ""}`}
                    style={{ "--c": "#ef8a2a" } as React.CSSProperties}
                    onClick={() => {
                      setApp("web");
                      handleReset("HTTP over TCP: a handshake comes first.");
                    }}
                  >
                    <i />
                    Website (TCP)
                  </button>
                  <button
                    type="button"
                    className={`vz42-chip ${app === "dns" ? "on" : ""}`}
                    style={{ "--c": "#0ea5b7" } as React.CSSProperties}
                    onClick={() => {
                      setApp("dns");
                      handleReset("DNS over UDP: one question, one answer.");
                    }}
                  >
                    <i />
                    Name lookup (UDP)
                  </button>
                </div>
              </div>

              {/* IP */}
              <div className="vz42-controlgroup">
                <span className="vz42-lb">IP</span>
                <div className="vz42-chips">
                  <button
                    type="button"
                    className={`vz42-chip ${ipv === "4" ? "on" : ""}`}
                    style={{ "--c": "#c99a05" } as React.CSSProperties}
                    onClick={() => {
                      setIpv("4");
                      handleReset("IPv4: 32-bit addresses, 20-byte header.");
                    }}
                  >
                    <i />
                    IPv4
                  </button>
                  <button
                    type="button"
                    className={`vz42-chip ${ipv === "6" ? "on" : ""}`}
                    style={{ "--c": "#6d5dfc" } as React.CSSProperties}
                    onClick={() => {
                      setIpv("6");
                      handleReset("IPv6: 128-bit addresses, 40-byte header.");
                    }}
                  >
                    <i />
                    IPv6
                  </button>
                </div>
              </div>

              {/* SENDER ADDRESS */}
              <div className="vz42-controlgroup">
                <span className="vz42-lb">SENDER ADDRESS</span>
                <div className="vz42-chips">
                  <button
                    type="button"
                    className={`vz42-chip ${!spoof ? "on" : ""}`}
                    style={{ "--c": "#34d399" } as React.CSSProperties}
                    onClick={() => {
                      setSpoof(false);
                      handleReset("The laptop uses its real address.");
                    }}
                  >
                    <i />
                    Real
                  </button>
                  <button
                    type="button"
                    className={`vz42-chip ${spoof ? "on" : ""}`}
                    style={{ "--c": "#f87171" } as React.CSSProperties}
                    onClick={() => {
                      setSpoof(true);
                      handleReset("The laptop will claim to be " + ADDR[ipv].fake + ".");
                    }}
                  >
                    <i />
                    Faked
                  </button>
                </div>
              </div>

              {/* VIEW */}
              <div className="vz42-controlgroup">
                <span className="vz42-lb">VIEW</span>
                <div className="vz42-chips">
                  <button
                    type="button"
                    className={`vz42-chip ${!osi ? "on" : ""}`}
                    style={{ "--c": "#14a87f" } as React.CSSProperties}
                    onClick={() => setOsi(false)}
                  >
                    <i />
                    TCP/IP
                  </button>
                  <button
                    type="button"
                    className={`vz42-chip ${osi ? "on" : ""}`}
                    style={{ "--c": "#6d5dfc" } as React.CSSProperties}
                    onClick={() => setOsi(true)}
                  >
                    <i />
                    TCP/IP + OSI
                  </button>
                </div>
              </div>

              {/* SPEED */}
              <div className="vz42-controlgroup">
                <span className="vz42-lb">SPEED</span>
                <div className="vz42-sliderline">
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

            {/* Network SVG Map */}
            <div className="vz42-netwrap">
              <svg
                id="vz42-map"
                className={layoutMode === "tall" ? "tall" : ""}
                viewBox={
                  layoutMode === "wide"
                    ? `0 0 ${WIDE.vb[0]} ${WIDE.vb[1]}`
                    : `0 0 ${TALL.vb} ${activeDevs.length * TALL.BH + 6}`
                }
                role="group"
                aria-label="A laptop and a server, each with four TCP/IP layers, joined through two routers by three links that can each be changed"
              >
                {/* Wires */}
                <g id="wire">
                  {[0, 1, 2].map((h) => {
                    const p0 = nodePt(activeDevs[h]);
                    const p1 = nodePt(activeDevs[h + 1]);
                    const dd = `M${p0[0]} ${p0[1]}L${p1[0]} ${p1[1]}`;
                    return (
                      <React.Fragment key={h}>
                        <path className={`hopln ${links[h]}`} d={dd} />
                        <path
                          ref={(el) => { flowRefs.current[h] = el; }}
                          className="ln"
                          id={`flow${h}`}
                          d={dd}
                        />
                        <path
                          className="hophit"
                          d={dd}
                          onClick={() => handleCycleLink(h)}
                        />
                      </React.Fragment>
                    );
                  })}
                  {spoof && (
                    <path
                      className="hopln ghost"
                      d={(() => {
                        const g = ghostPt();
                        const from = layoutMode === "wide" ? [lanePt(D("r2"), 1, "L")[0], WIDE.WY] : [TALL.TX + TALL.CW / 2, D("r2").y0! + 33];
                        return `M${from[0]} ${from[1]}L${g[0]} ${g[1]}`;
                      })()}
                    />
                  )}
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
                          const isVis = activeWp?.st.vis[d.id] && activeWp.st.vis[d.id][l];
                          const isAct = activeWp?.dev === d.id && activeWp.L === l;
                          const isFail = isAct && activeWp?.fail;
                          return (
                            <g
                              key={l}
                              ref={(el) => { rowRefs.current[`${d.id}-${l}`] = el; }}
                              className={`row ${isVis ? "vis" : ""} ${isAct ? (isFail ? "fail" : "act") : ""}`}
                              style={{ "--lc": LC[l] } as React.CSSProperties}
                              tabIndex={0}
                              role="button"
                              onClick={() => handleRowClick(d.id, l)}
                              aria-label={`${d.name}, ${LN[l]} layer`}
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
                                  <rect className="bar" x={b.x} y={b.y + 7} width={3} height={b.h - 14} rx={1.5} />
                                  <text className="num" x={b.x + 11} y={b.y + (osi ? 14 : b.h / 2)}>
                                    {l}
                                  </text>
                                  <text x={b.x + 25} y={b.y + (osi ? 14 : b.h / 2)}>
                                    {LN[l]}
                                  </text>
                                  {osi && (
                                    <text className="osi" x={b.x + 25} y={b.y + 29}>
                                      {OSI[l]}
                                    </text>
                                  )}
                                </>
                              ) : (
                                <>
                                  <rect className="bar" x={b.x + 6} y={b.y} width={b.w - 12} height={3} rx={1.5} />
                                  <text className="num" x={b.x + b.w / 2} y={b.y + 12} style={{ textAnchor: "middle" }}>
                                    {l}
                                  </text>
                                  <text x={b.x + b.w / 2} y={b.y + 24}>
                                    {LT[l]}
                                  </text>
                                  {osi && (
                                    <text className="osi" x={b.x + b.w / 2} y={b.y + 33}>
                                      {OSI[l].replace("OSI ", "")}
                                    </text>
                                  )}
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
                      <React.Fragment key={d.id}>
                        <g
                          ref={(el) => { nodeRef.current[d.id] = el; }}
                          className={`nodeg ${d.k}`}
                          transform={`translate(${np[0]} ${np[1]})`}
                        >
                          <circle className="ring" r={R} />
                          <circle className="body" r={R} />
                          <g transform={`scale(${(R / 36).toFixed(3)})`}>
                            {d.k === "s" && (
                              <>
                                <rect className="ic" x={-17} y={-16} width={34} height={22} rx={3} />
                                <path className="ic" d="M-23 14h46M-8 6v8M8 6v8" />
                              </>
                            )}
                            {d.k === "r" && (
                              <>
                                <circle className="ic" cx={0} cy={0} r={5} />
                                <path className="ic" d="M0 -8v-12M-4 -16l4 -4 4 4M0 8v12M-4 16l4 4 4 -4M-8 0h-12M-16 -4l-4 4 4 4M8 0h12M16 -4l4 4 -4 4" />
                              </>
                            )}
                            {d.k === "d" && (
                              <>
                                <rect className="ic" x={-16} y={-20} width={32} height={12} rx={3} />
                                <rect className="ic" x={-16} y={-4} width={32} height={12} rx={3} />
                                <rect className="ic" x={-16} y={12} width={32} height={12} rx={3} />
                                <path className="ic" d="M-9 -14h.1M-9 2h.1M-9 18h.1" />
                              </>
                            )}
                          </g>
                          {layoutMode === "wide" && (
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
                                ref={(el) => { nodePillRef.current[d.id] = el; }}
                                className="stt"
                                x={0}
                                y={R + 67}
                                style={{ textAnchor: "middle" }}
                              />
                            </>
                          )}
                        </g>

                        {/* In tall layout, device name and role/IP label are rendered as siblings directly in the SVG coordinate space */}
                        {layoutMode === "tall" && (
                          <g key={`lab-${d.id}`}>
                            <text className="nname" x={TALL.TX} y={d.y0! + 13}>
                              {d.name}
                            </text>
                            <text className="nip" x={TALL.TR} y={d.y0! + 13} style={{ textAnchor: "end" }}>
                              {d.role} · {d.sub}
                            </text>
                          </g>
                        )}
                      </React.Fragment>
                    );
                  })}

                  {/* Ghost Node for Spoofing */}
                  {spoof && (() => {
                    const gp = ghostPt();
                    const R = layoutMode === "wide" ? 20 : 13;
                    return (
                      <g
                        ref={(el) => { nodeRef.current["ghost"] = el; }}
                        className="nodeg g"
                        transform={`translate(${gp[0]} ${gp[1]})`}
                      >
                        <circle className="ring" r={R} />
                        <circle className="body" r={R} />
                        <g transform={`scale(${(R / 36).toFixed(3)})`}>
                          <rect className="ic" x={-17} y={-16} width={34} height={22} rx={3} />
                          <path className="ic" d="M-23 14h46M-8 6v8M8 6v8" />
                        </g>
                        {layoutMode === "wide" ? (
                          <>
                            <text className="nname" x={0} y={-46} style={{ textAnchor: "middle", fontSize: 14 }}>
                              Someone else
                            </text>
                            <text className="nip" x={0} y={-31} style={{ textAnchor: "middle" }}>
                              {ADDR[ipv].fake}
                            </text>
                          </>
                        ) : (
                          <text className="nip" x={0} y={26} style={{ textAnchor: "middle" }}>
                            faked IP
                          </text>
                        )}
                      </g>
                    );
                  })()}
                </g>

                {/* Interactive Hop Link Chips & Capture Indicators */}
                <g id="hops">
                  {[0, 1, 2].map((h) => {
                    const m = hopMid(h);
                    const lk = LK[links[h]];
                    const cw = layoutMode === "wide" ? 104 : 96;
                    const isCap = capHop === h;
                    return (
                      <React.Fragment key={`hop-${h}`}>
                        {/* Hop Chip */}
                        <g
                          className="hopchip"
                          style={{ "--hc": lk.c } as React.CSSProperties}
                          transform={`translate(${m.chip[0]} ${m.chip[1]})`}
                          tabIndex={0}
                          role="button"
                          onClick={() => handleCycleLink(h)}
                          aria-label={`Link ${h + 1}: ${lk.n}. Click to change.`}
                        >
                          <rect x={-cw / 2} y={-11} width={cw} height={22} rx={11} />
                          <circle className="dot" cx={-cw / 2 + 11} cy={0} r={4} />
                          <text x={6}>{lk.s} ⇄</text>
                        </g>

                        {/* Capture Indicator */}
                        <g
                          className={`capm ${isCap ? "on" : ""}`}
                          transform={`translate(${m.cap[0]} ${m.cap[1]})`}
                          tabIndex={0}
                          role="button"
                          onClick={() => setCapHop(h)}
                          aria-label={`Capture on hop ${h + 1}`}
                        >
                          <rect x={-44} y={-9} width={88} height={18} rx={9} />
                          <text>{isCap ? "◉ CAPTURING" : `○ HOP ${h + 1}`}</text>
                        </g>
                      </React.Fragment>
                    );
                  })}
                </g>

                {/* Travelling Packet Token */}
                <g ref={tokRef} className="tok" id="tok">
                  <rect
                    x={-(layoutMode === "wide" ? WIDE.tw : TALL.tw) / 2}
                    y={-(layoutMode === "wide" ? WIDE.th : TALL.th) / 2}
                    width={layoutMode === "wide" ? WIDE.tw : TALL.tw}
                    height={layoutMode === "wide" ? WIDE.th : TALL.th}
                    rx={8}
                  />
                  <text />
                  <g className="bdg" transform={`translate(${(layoutMode === "wide" ? WIDE.tw : TALL.tw) / 2 - 2} ${-(layoutMode === "wide" ? WIDE.th : TALL.th) / 2 + 1})`}>
                    <circle r={9} />
                    <text>✕</text>
                  </g>
                </g>

                {/* Speech Bubble */}
                <g ref={bubRef} className="bub" id="bub" style={{ display: "none" }}>
                  <rect ref={bubRectRef} rx={12} />
                  <text ref={bubTextRef} y={1} />
                </g>
              </svg>
            </div>

            {/* Legend */}
            <div className="vz42-legend" aria-hidden="true">
              <span><i className="leth" />Ethernet cable</span>
              <span><i className="lwifi" />Wi-Fi</span>
              <span><i className="lfib" />Fibre</span>
              <span><i className="lmob" />Mobile data</span>
              <span><i className="lact" />Layer working now</span>
            </div>

            {/* Outcome Banner */}
            <div className="vz42-ban" role="status" aria-live="polite">
              <i style={{ background: banner.kind === "bad" ? "linear-gradient(135deg,#e5484f,#f58a8f)" : banner.kind === "warn" ? "linear-gradient(135deg,#e0a21f,#f5c96d)" : "" }}>
                {banner.kind === "bad" || banner.kind === "warn" ? "!" : "✓"}
              </i>
              <div>
                <b>{banner.title}</b>
                <span>{banner.desc}</span>
              </div>
            </div>

            {/* Prediction Prompt Card */}
            {showPred && (
              <div className="vz42-pred">
                <b>The laptop puts a fake sender address in the IP header. Will the reply come back to the laptop?</b>
                <div className="vz42-chips">
                  <button
                    type="button"
                    className="vz42-chip"
                    style={{ "--c": "#34d399" } as React.CSSProperties}
                    onClick={() => {
                      setPred("no");
                      handleSend();
                    }}
                  >
                    <i />
                    No, it goes elsewhere
                  </button>
                  <button
                    type="button"
                    className="vz42-chip"
                    style={{ "--c": "#f87171" } as React.CSSProperties}
                    onClick={() => {
                      setPred("yes");
                      handleSend();
                    }}
                  >
                    <i />
                    Yes, it comes back
                  </button>
                </div>
              </div>
            )}

            {/* Milestone Steps Row (Exact Match to 1.1 / 4.1 UI) */}
            <div className="vz42-stepsrow">
              {/* Task 1 */}
              <div
                className={`vz42-st ${done[0] ? "d" : ""}`}
                onClick={() => handleTaskClick(0)}
                title="Click to test Task 1"
              >
                <span className="vz42-step-ic">
                  <Icon name={done[0] ? "ic-check" : "ic-radar"} size={13} />
                </span>
                <div>
                  <b>1. Shake hands</b>
                  <span>TCP opens before HTTP data.</span>
                </div>
              </div>

              {/* Task 2 */}
              <div
                className={`vz42-st ${done[1] ? "d" : ""}`}
                onClick={() => handleTaskClick(1)}
                title="Click to test Task 2"
              >
                <span className="vz42-step-ic">
                  <Icon name={done[1] ? "ic-check" : "ic-radar"} size={13} />
                </span>
                <div>
                  <b>2. Skip the handshake</b>
                  <span>UDP/DNS queries immediately.</span>
                </div>
              </div>

              {/* Task 3 */}
              <div
                className={`vz42-st ${done[2] ? "d" : ""}`}
                onClick={() => handleTaskClick(2)}
                title="Click to test Task 3"
              >
                <span className="vz42-step-ic">
                  <Icon name={done[2] ? "ic-check" : "ic-radar"} size={13} />
                </span>
                <div>
                  <b>3. Swap a link and resend</b>
                  <span>Test multi-media forwarding.</span>
                </div>
              </div>

              {/* Task 4 */}
              <div
                className={`vz42-st ${done[3] ? "d" : ""}`}
                onClick={() => handleTaskClick(3)}
                title="Click to test Task 4"
              >
                <span className="vz42-step-ic">
                  <Icon name={done[3] ? "ic-check" : "ic-radar"} size={13} />
                </span>
                <div>
                  <b>4. Compare two captures</b>
                  <span>Compare same packet on 2 hops.</span>
                </div>
              </div>

              {/* Task 5 */}
              <div
                className={`vz42-st ${done[4] ? "d" : ""}`}
                onClick={() => handleTaskClick(4)}
                title="Click to test Task 5"
              >
                <span className="vz42-step-ic">
                  <Icon name={done[4] ? "ic-check" : "ic-radar"} size={13} />
                </span>
                <div>
                  <b>5. Fake the sender</b>
                  <span>Observe address spoofing.</span>
                </div>
              </div>
            </div>

            {/* Contextual Tip */}
            <div className="vz42-tip">
              <b>TIP</b>
              <span>{currentTip}</span>
            </div>
          </div>
        </section>

        {/* Right Sidebar: Packet Capture Inspector & What is Travelling */}
        <aside className="vz42-right">
          {/* 1. Packet Capture Sidecard */}
          <section className="vz42-sidecard vz42-capcard">
            <div className="vz42-sidehead">
              <b className="vz42-sidehead-b">PACKET CAPTURE</b>
              <span className="vz42-hop">
                HOP {capHop + 1} · {LK[links[capHop]].s.toUpperCase()}
              </span>
            </div>

            {/* Hop selector chips */}
            <div className="vz42-chips" role="group" aria-label="Capture hop">
              {[0, 1, 2].map((h) => (
                <button
                  key={h}
                  type="button"
                  className={`vz42-chip ${capHop === h ? "on" : ""}`}
                  style={{ "--c": "#0c1735" } as React.CSSProperties}
                  onClick={() => setCapHop(h)}
                >
                  <i />
                  Hop {h + 1}
                </button>
              ))}
            </div>

            {/* Packet capture list */}
            <div
              className="vz42-caplist"
              data-empty="Send a request. Packets that cross this hop appear here."
            >
              {capturedList.map((w) => {
                const isSelected = selectedCapPacket === w;
                return (
                  <button
                    key={w.cap!.mi}
                    type="button"
                    className={`vz42-cr ${isSelected ? "on" : ""}`}
                    onClick={() => handleSelectCap(w.cap!.mi)}
                  >
                    <span className="n">#{w.cap!.mi + 1}</span>
                    <span>{w.st.name}</span>
                    <span
                      className="pr"
                      style={{ "--pc": w.st.l4?.p === "TCP" ? LC[3] : "#0ea5b7" } as React.CSSProperties}
                    >
                      {w.st.app ? w.st.app.p : w.st.l4?.p}
                    </span>
                    <span className="ad">
                      {w.st.ip?.src} → {w.st.ip?.dst}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Layer Headers */}
            <div className="vz42-hdr">
              {!selectedCapPacket ? (
                <div className="empty" style={{ fontSize: "0.74rem", color: "#8293b6", padding: "6px 2px" }}>
                  {capturedList.length ? "" : "Nothing has crossed hop " + (capHop + 1) + " yet."}
                </div>
              ) : (() => {
                const st = selectedCapPacket.st;
                const lk = st.link?.t && LK[st.link.t] ? LK[st.link.t] : null;
                if (!lk) return null;
                return (
                  <>
                    <div className="vz42-hc" style={{ "--lc": lk.c } as React.CSSProperties}>
                      <div className="t">
                        <span>LINK · {lk.f.toUpperCase()}</span>
                      </div>
                      <b>
                        {lk.mac ? (
                          <>
                            MAC {st.link!.src}
                            <br />→ {st.link!.dst}
                          </>
                        ) : (
                          "Mobile network link. No MAC addresses."
                        )}
                      </b>
                    </div>

                    <div className="vz42-hc" style={{ "--lc": LC[2] } as React.CSSProperties}>
                      <div className="t">
                        <span>INTERNET · IPV{st.ip!.v} · {A.hdr}-BYTE HEADER</span>
                      </div>
                      <b>
                        IP {st.ip!.src}
                        <br />→ {st.ip!.dst}
                        <br />{A.ttl} {st.ip!.ttl}
                      </b>
                    </div>

                    <div className="vz42-hc" style={{ "--lc": LC[3] } as React.CSSProperties}>
                      <div className="t">
                        <span>TRANSPORT · {st.l4!.p}</span>
                      </div>
                      <b>
                        port {st.l4!.sp} → {st.l4!.dp}
                        {st.l4!.fl ? (
                          <>
                            <br />flags {st.l4!.fl}
                          </>
                        ) : (
                          <>
                            <br />no handshake, no flags
                          </>
                        )}
                      </b>
                    </div>

                    <div className="vz42-hc" style={{ "--lc": LC[4] } as React.CSSProperties}>
                      <div className="t">
                        <span>APPLICATION{st.app ? " · " + st.app.p : ""}</span>
                      </div>
                      <b>{st.app ? st.app.t : "No app data. The handshake is TCP’s own work."}</b>
                    </div>
                  </>
                );
              })()}
            </div>

            {/* Cross-Hop Comparison */}
            {selectedCapPacket && (() => {
              const mi = selectedCapPacket.cap!.mi;
              const v = viewed[mi];
              if (!v) return null;
              const others = Object.keys(v).map(Number).filter((x) => x !== capHop);
              if (!others.length) return null;
              const oHop = others[0];
              const ow = v[oHop];
              const olk = ow.link?.t ? LK[ow.link.t] : null;
              const curLk = selectedCapPacket.st.link?.t ? LK[selectedCapPacket.st.link.t] : null;
              if (!olk || !curLk) return null;
              return (
                <div className="vz42-cmp">
                  <b>Same packet on hop {oHop + 1}:</b>
                  <br />
                  Link: {olk.f} {ow.link!.t === selectedCapPacket.st.link!.t ? "(same type, new frame)" : `→ ${curLk.f}`}
                  <br />
                  Internet: same addresses, {A.ttl} {ow.ip!.ttl} → {selectedCapPacket.st.ip!.ttl}
                  <br />
                  Transport and Application: identical
                </div>
              );
            })()}

            <div className="vz42-insnote">
              Captured on hop {capHop + 1} ({LK[links[capHop]].n}). Tools such as Wireshark show packets layer by layer.
            </div>
          </section>

          {/* 2. What is Travelling / Encapsulation Sidecard */}
          <section className="vz42-sidecard vz42-travelcard">
            <div className="vz42-sidehead">
              <b className="vz42-sidehead-b">WHAT IS TRAVELLING</b>
              <span className="vz42-hop">
                {activeWp?.st.name
                  ? `${activeWp.st.name.toUpperCase()} · ${unitOf(activeWp.st, activeWp).toUpperCase()}`
                  : "NOT SENT"}
              </span>
            </div>

            {/* Unit Badges */}
            <div className="vz42-units">
              {["Message", "Segment", "Datagram", "Packet", "Frame"].map((uName) => {
                const ucMap: Record<string, string> = {
                  Message: LC[4],
                  Segment: LC[3],
                  Datagram: LC[3],
                  Packet: LC[2],
                  Frame: LC[1],
                };
                const isCurrentUnit = activeWp && unitOf(activeWp.st, activeWp) === uName;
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

            {/* Envelope Segments */}
            <div className={`vz42-env ${activeWp?.wire ? "bits" : ""}`}>
              {activeWp?.st.name ? (
                <>
                  {activeWp.st.link && (() => {
                    const lk = LK[activeWp.st.link.t];
                    return (
                      <div
                        className={`seg ${activeWp.add === "link" ? "new" : ""}`}
                        style={{ "--lc": lk ? lk.c : "#ed626b" } as React.CSSProperties}
                      >
                        <b>{(lk ? lk.s : "NEW").toUpperCase()} FRAME · LINK</b>
                        <span>
                          {lk && lk.mac ? "→ " + activeWp.st.link.dst : lk ? "mobile link ID" : "toward " + A.fake}
                        </span>
                      </div>
                    );
                  })()}

                  {activeWp.st.ip && (
                    <div
                      className={`seg ${activeWp.add === "ip" ? "new" : ""}`}
                      style={{ "--lc": LC[2] } as React.CSSProperties}
                    >
                      <b>IPV{activeWp.st.ip.v} · INTERNET</b>
                      <span>→ {activeWp.st.ip.dst}</span>
                    </div>
                  )}

                  {activeWp.st.l4 && (
                    <div
                      className={`seg ${activeWp.add === "l4" ? "new" : ""}`}
                      style={{ "--lc": LC[3] } as React.CSSProperties}
                    >
                      <b>
                        {activeWp.st.l4.p + (activeWp.st.l4.fl ? " " + activeWp.st.l4.fl : "")} · TRANSPORT
                      </b>
                      <span>→ :{activeWp.st.l4.dp}</span>
                    </div>
                  )}

                  {activeWp.st.app ? (
                    <div
                      className={`seg ${activeWp.add === "app" ? "new" : ""}`}
                      style={{ "--lc": LC[4] } as React.CSSProperties}
                    >
                      <b>{activeWp.st.app.p} · APPLICATION</b>
                      <span>{activeWp.st.app.t}</span>
                    </div>
                  ) : activeWp.st.l4?.p === "TCP" ? (
                    <div className="seg" style={{ "--lc": "#cbd5e1" } as React.CSSProperties}>
                      <b>NO APP DATA</b>
                      <span>handshake only</span>
                    </div>
                  ) : null}
                </>
              ) : (
                <div className="empty">
                  Nothing created yet. Press Send request to start.
                </div>
              )}
            </div>

            <div className="vz42-insnote">
              {activeWp?.wire && activeWp.st.link
                ? LK[activeWp.st.link.t]
                  ? `Transmitting across ${LK[activeWp.st.link.t].n} as ${LK[activeWp.st.link.t].sig}.`
                  : `Transmitting toward ${A.fake} across the network.`
                : "Each layer wraps the packet before transmission across the link."}
            </div>
          </section>
          <SimulationLog event={banner.title + " — " + banner.desc} />
        </aside>
      </main>

      {/* 3. Footer Bar with Back and Continue */}
      <footer className="vz42-foot">
        <Link href={stageHref({ id: topicId }, "concept")} className="btn vz42-back">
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

export default VisualizeScreen42;

